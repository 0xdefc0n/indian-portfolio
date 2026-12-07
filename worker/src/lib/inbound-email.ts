// Incoming email (owner, 2026-12-02, M16): Cloudflare Email Routing sends every address @pocketfolio.in (a
// catch-all rule) to this Worker's email() handler. Each message:
//   1. is forwarded as is to SUPPORT_FORWARD_TO (the backup copy; an address verified in Email Routing),
//   2. is posted to the owner's Telegram group: who it's from and to, the subject, the date and the text,
//   3. has each attachment uploaded to the group as a file (owner's choice: files too, not only their names).
// If neither the copy nor Telegram worked, the message is rejected, so the sender gets a bounce instead of silence.
// Privacy (§0.1): the logs carry sizes, counts and outcomes only, never an address, subject or body.
// Security audit F-09: anyone can email us, so every Telegram message and caption made from an email starts with
// INBOUND_LABEL. An email's text can't pass itself off as an operator alert.
const LABEL = { label: INBOUND_LABEL }
import PostalMime, { type Address, type Email } from 'postal-mime'
import { consume } from './rate-limit'
import { fromStatementSender, looksLikeStatementsInbox } from './statement-inbox'
import { INBOUND_LABEL, sendTelegram, sendTelegramDocument, splitText, telegramEnabled, TEXT_LIMIT } from './telegram'

type InboundEnv = Pick<Env, 'DB' | 'BETTER_AUTH_SECRET' | 'TELEGRAM_BOT_TOKEN' | 'TELEGRAM_CHAT_ID' | 'SUPPORT_FORWARD_TO'>

/** Spam guard: at most this many emails an hour reach Telegram. The backup copy still gets every one. */
export const INBOUND_PER_HOUR = 60
/** At most this many attachments are uploaded per email (all are listed). */
export const MAX_ATTACHMENTS = 10
/** Text messages per email in Telegram (4,096 characters each); the rest is in the inbox copy. */
const MAX_PARTS = 4
/**
 * Telegram takes about 20 messages a minute in one group. Email may use 12 of them (each text piece, file and note
 * counts one); the rest is left for operator alerts, so an email flood can't get the bot rate-limited and the alerts
 * lost (security audit NV-03). Past it, that email is only in the inbox copy.
 */
export const INBOUND_MESSAGES_PER_MINUTE = 12

const addr = (a: Address | undefined): string => {
  if (!a) return ''
  if ('group' in a && a.group) return a.group.map(addr).join(', ')
  return a.name ? `${a.name} <${a.address}>` : (a.address ?? '')
}
const addrs = (list: Address[] | undefined) => (list ?? []).map(addr).filter(Boolean).join(', ')

const kb = (n: number) => (n >= 1024 * 1024 ? `${(n / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)

/** A plain-text version of an HTML body, for emails that have no text part. Rough on purpose: it's for reading. */
export function htmlToText(html: string): string {
  return dropBlocks(html)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/**
 * Removes <script>, <style> and <head> blocks in one pass. A regex with a lazy [\s\S]*? rescans to the end for every
 * unclosed opener, which is quadratic on a hostile email (security audit hardening #26). An unclosed block drops the rest.
 */
function dropBlocks(html: string): string {
  const lower = html.toLowerCase()
  const open = /<(script|style|head)\b/g
  let out = ''
  let at = 0
  for (;;) {
    open.lastIndex = at
    const m = open.exec(lower)
    if (!m) return out + html.slice(at)
    out += html.slice(at, m.index)
    const close = lower.indexOf(`</${m[1]}`, open.lastIndex)
    if (close < 0) return out
    const end = lower.indexOf('>', close)
    if (end < 0) return out
    at = end + 1
  }
}

/** The Telegram message for one email. */
export function inboundText(email: Email, envelope: { from: string; to: string }): string {
  const lines = [
    `📩 Email to ${envelope.to}`,
    `From: ${addr(email.from) || envelope.from}`,
    // The header From is whatever the sender typed; the envelope sender is what the mail system saw (hardening #24).
    email.from && 'address' in email.from && email.from.address?.toLowerCase() !== envelope.from.toLowerCase() ? `Envelope from: ${envelope.from}` : '',
    email.replyTo?.length ? `Reply-To: ${addrs(email.replyTo)}` : '',
    `To: ${addrs(email.to) || envelope.to}`,
    email.cc?.length ? `Cc: ${addrs(email.cc)}` : '',
    email.date ? `Date: ${email.date}` : '',
    `Subject: ${email.subject?.trim() || '(no subject)'}`,
  ]
  const files = email.attachments.filter((a) => a.disposition !== 'inline' || !a.contentId)
  if (files.length) lines.push(`Attachments (${files.length}): ${files.map((a) => `${a.filename || 'unnamed'} (${kb(byteLength(a.content))})`).join(', ')}`)
  const body = (email.text?.trim() || (email.html ? htmlToText(email.html) : '')).trim()
  return `${lines.filter(Boolean).join('\n')}\n\n${body || '(no text)'}`
}

const byteLength = (c: ArrayBuffer | Uint8Array | string) => (typeof c === 'string' ? c.length : c.byteLength)

/** Takes `messages` from this minute's Telegram budget for email. D1 trouble: deliver anyway. */
async function withinMinuteBudget(env: InboundEnv, messages: number, now: number): Promise<boolean> {
  try {
    return (await consume(env.DB, env.BETTER_AUTH_SECRET, 'inbound-telegram-minute', { window: 60, max: INBOUND_MESSAGES_PER_MINUTE }, now, messages)).allowed
  } catch {
    return true
  }
}

export async function handleInboundEmail(message: ForwardableEmailMessage, env: InboundEnv, now = Date.now()): Promise<void> {
  // A statements inbox this Worker doesn't serve (another environment's, or one not set up yet): its mail holds family
  // statements, so it's refused before any copy or Telegram post (CLAUDE.md: no personal financial data elsewhere).
  // The same for a CAS email itself (a mail filter forwarding to a mistyped address keeps CAMS or KFintech as sender).
  if (looksLikeStatementsInbox(message.to) || fromStatementSender(message.headers.get('from'))) {
    console.log('inbound_email', { refused: looksLikeStatementsInbox(message.to) ? 'statements_inbox' : 'statement_sender' })
    message.setReject("This address doesn't take statements. Check the forwarding address in PocketFolio.")
    return
  }
  const raw = await new Response(message.raw).arrayBuffer()

  let forwarded = false
  if (env.SUPPORT_FORWARD_TO) {
    try {
      await message.forward(env.SUPPORT_FORWARD_TO)
      forwarded = true
    } catch (err) {
      console.error('inbound_forward_failed', (err as Error).name)
    }
  }

  let telegram = false
  let uploaded = 0
  let throttled = false
  let files = 0
  if (telegramEnabled(env)) {
    try {
      throttled = !(await consume(env.DB, env.BETTER_AUTH_SECRET, 'inbound-email', { window: 3600, max: INBOUND_PER_HOUR }, now)).allowed
    } catch {
      throttled = false // D1 trouble: deliver anyway
    }
    if (!throttled) {
      let email: Email | null = null
      try {
        email = await PostalMime.parse(raw, { attachmentEncoding: 'arraybuffer' })
      } catch (err) {
        console.error('inbound_parse_failed', (err as Error).name)
      }
      if (!email) {
        // Unparseable (or a parser bug): still say that something arrived, so it isn't missed.
        if (await withinMinuteBudget(env, 1, now)) {
          telegram = await sendTelegram(env, `📩 Email to ${message.to} from ${message.from} (${kb(raw.byteLength)}) couldn't be read here. ${forwarded ? 'See the inbox copy.' : ''}`, { maxParts: 1, ...LABEL })
        } else throttled = true
      } else {
        const text = inboundText(email, { from: message.from, to: message.to })
        const attachments = email.attachments.filter((a) => a.disposition !== 'inline' || !a.contentId)
        files = attachments.length
        const messages =
          Math.min(MAX_PARTS, splitText(text, TEXT_LIMIT - INBOUND_LABEL.length - 12).length) +
          Math.min(MAX_ATTACHMENTS, attachments.length) +
          (attachments.length > MAX_ATTACHMENTS ? 1 : 0)
        if (!(await withinMinuteBudget(env, messages, now))) throttled = true
        else {
          try {
            telegram = await sendTelegram(env, text, { maxParts: MAX_PARTS, ...LABEL })
            const subject = email.subject?.trim() || '(no subject)'
            for (const a of attachments.slice(0, MAX_ATTACHMENTS)) {
              const blob = new Blob([a.content as ArrayBuffer], { type: a.mimeType || 'application/octet-stream' })
              if (await sendTelegramDocument(env, blob, a.filename || 'attachment', `📎 ${message.from} · ${subject}`, LABEL)) uploaded++
            }
            if (attachments.length > MAX_ATTACHMENTS) {
              await sendTelegram(env, `📎 ${attachments.length - MAX_ATTACHMENTS} more attachments are only in the inbox copy.`, { maxParts: 1, ...LABEL })
            }
          } catch (err) {
            console.error('inbound_telegram_failed', (err as Error).name)
          }
        }
      }
    }
  }

  console.log('inbound_email', { bytes: raw.byteLength, forwarded, telegram, throttled, files, uploaded })
  if (!forwarded && !telegram) message.setReject('This message could not be delivered right now. Please try again later.')
}
