// Incoming email (owner, 2026-12-02, M16): Cloudflare Email Routing sends every address @pocketfolio.in (a
// catch-all rule) to this Worker's email() handler. Each message:
//   1. is forwarded as is to SUPPORT_FORWARD_TO (the backup copy; an address verified in Email Routing),
//   2. is posted to the owner's Telegram group: who it's from and to, the subject, the date and the text,
//   3. has each attachment uploaded to the group as a file (owner's choice: files too, not only their names).
// If neither the copy nor Telegram worked, the message is rejected, so the sender gets a bounce instead of silence.
// Privacy (§0.1): the logs carry sizes, counts and outcomes only, never an address, subject or body.
import PostalMime, { type Address, type Email } from 'postal-mime'
import { consume } from './rate-limit'
import { sendTelegram, sendTelegramDocument, telegramEnabled } from './telegram'

type InboundEnv = Pick<Env, 'DB' | 'BETTER_AUTH_SECRET' | 'TELEGRAM_BOT_TOKEN' | 'TELEGRAM_CHAT_ID' | 'SUPPORT_FORWARD_TO'>

/** Spam guard: at most this many emails an hour reach Telegram. The backup copy still gets every one. */
export const INBOUND_PER_HOUR = 60
/** At most this many attachments are uploaded per email (all are listed). */
export const MAX_ATTACHMENTS = 10
/** Text messages per email in Telegram (4,096 characters each); the rest is in the inbox copy. */
const MAX_PARTS = 4

const addr = (a: Address | undefined): string => {
  if (!a) return ''
  if ('group' in a && a.group) return a.group.map(addr).join(', ')
  return a.name ? `${a.name} <${a.address}>` : (a.address ?? '')
}
const addrs = (list: Address[] | undefined) => (list ?? []).map(addr).filter(Boolean).join(', ')

const kb = (n: number) => (n >= 1024 * 1024 ? `${(n / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)

/** A plain-text version of an HTML body, for emails that have no text part. Rough on purpose: it's for reading. */
export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style|head)[\s\S]*?<\/\1>/gi, '')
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

/** The Telegram message for one email. */
export function inboundText(email: Email, envelope: { from: string; to: string }): string {
  const lines = [
    `📩 Email to ${envelope.to}`,
    `From: ${addr(email.from) || envelope.from}`,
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

export async function handleInboundEmail(message: ForwardableEmailMessage, env: InboundEnv, now = Date.now()): Promise<void> {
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
      try {
        const email = await PostalMime.parse(raw, { attachmentEncoding: 'arraybuffer' })
        telegram = await sendTelegram(env, inboundText(email, { from: message.from, to: message.to }), { maxParts: MAX_PARTS })
        const attachments = email.attachments.filter((a) => a.disposition !== 'inline' || !a.contentId)
        files = attachments.length
        const subject = email.subject?.trim() || '(no subject)'
        for (const a of attachments.slice(0, MAX_ATTACHMENTS)) {
          const blob = new Blob([a.content as ArrayBuffer], { type: a.mimeType || 'application/octet-stream' })
          if (await sendTelegramDocument(env, blob, a.filename || 'attachment', `📎 ${message.from} · ${subject}`)) uploaded++
        }
        if (attachments.length > MAX_ATTACHMENTS) {
          await sendTelegram(env, `📎 ${attachments.length - MAX_ATTACHMENTS} more attachments are only in the inbox copy.`, { maxParts: 1 })
        }
      } catch (err) {
        console.error('inbound_parse_failed', (err as Error).name)
        // Unparseable (or a parser bug): still say that something arrived, so it isn't missed.
        telegram = await sendTelegram(env, `📩 Email to ${message.to} from ${message.from} (${kb(raw.byteLength)}) couldn't be read here. ${forwarded ? 'See the inbox copy.' : ''}`, { maxParts: 1 })
      }
    }
  }

  console.log('inbound_email', { bytes: raw.byteLength, forwarded, telegram, throttled, files, uploaded })
  if (!forwarded && !telegram) message.setReject('This message could not be delivered right now. Please try again later.')
}
