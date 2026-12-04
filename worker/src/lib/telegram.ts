// Telegram Bot API client (M16): operational alerts and incoming email go to the owner's group.
// Needs TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID (secrets). Without them every call is a no-op that returns false.
// Privacy (§0.1): message text is never logged; failures log the HTTP status and the error class only.

type TelegramEnv = { TELEGRAM_BOT_TOKEN?: string; TELEGRAM_CHAT_ID?: string }

/** Telegram's limit for one message's text (and 1,024 for a document caption). */
export const TEXT_LIMIT = 4096
export const CAPTION_LIMIT = 1024
/** sendDocument accepts uploads up to 50 MB. */
export const DOCUMENT_LIMIT = 50 * 1024 * 1024

export const telegramEnabled = (env: TelegramEnv) => !!env.TELEGRAM_BOT_TOKEN && !!env.TELEGRAM_CHAT_ID

const endpoint = (env: TelegramEnv, method: string) => `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`

async function post(env: TelegramEnv, method: string, body: BodyInit, headers?: HeadersInit): Promise<boolean> {
  try {
    const res = await fetch(endpoint(env, method), { method: 'POST', body, headers, signal: AbortSignal.timeout(20_000) })
    if (!res.ok) console.error('telegram_failed', method, res.status)
    await res.body?.cancel()
    return res.ok
  } catch (err) {
    console.error('telegram_failed', method, (err as Error).name)
    return false
  }
}

/** Split text into pieces of at most `limit` characters, at a line break when there is one in the last quarter. */
export function splitText(text: string, limit = TEXT_LIMIT): string[] {
  const out: string[] = []
  let rest = text
  while (rest.length > limit) {
    let cut = rest.lastIndexOf('\n', limit)
    if (cut < limit * 0.75) cut = limit
    out.push(rest.slice(0, cut))
    rest = rest.slice(cut).replace(/^\n/, '')
  }
  if (rest.length || !out.length) out.push(rest)
  return out
}

/**
 * The first line of every Telegram message that carries text from an incoming email (security audit F-09). Every
 * piece of a split email starts with it, so text in an email can never open a message that looks like an operator
 * alert (⚠️ PocketFolio alert …) or a Cloudflare notification (🔔 Cloudflare …).
 */
export const INBOUND_LABEL = '📨 INBOUND EMAIL · from outside, not a PocketFolio alert'

/**
 * Send a plain-text message (no parse mode, so nothing in an email can break or inject markup), split across
 * several messages when it's long. True when every piece was sent. With `label`, every piece starts with that line
 * (and "(2/3)" when split).
 */
export async function sendTelegram(env: TelegramEnv, text: string, opts: { maxParts?: number; label?: string } = {}): Promise<boolean> {
  if (!telegramEnabled(env)) return false
  const head = opts.label ? opts.label.length + 12 : 0 // the label, " (n/m)" and its line break
  const parts = splitText(text, TEXT_LIMIT - head)
  const max = opts.maxParts ?? 5
  const send = parts.slice(0, max)
  if (parts.length > max) send[max - 1] = `${send[max - 1]!.slice(0, TEXT_LIMIT - head - 60)}\n… (cut: the full text is in the inbox copy)`
  let ok = true
  for (const [i, piece] of send.entries()) {
    const part = opts.label ? `${opts.label}${send.length > 1 ? ` (${i + 1}/${send.length})` : ''}\n${piece}` : piece
    const body = JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text: part, link_preview_options: { is_disabled: true } })
    ok = (await post(env, 'sendMessage', body, { 'content-type': 'application/json' })) && ok
  }
  return ok
}

/** Upload one file to the group as a document. With `label`, the caption starts with that line. */
export async function sendTelegramDocument(env: TelegramEnv, file: Blob, filename: string, caption = '', opts: { label?: string } = {}): Promise<boolean> {
  if (!telegramEnabled(env) || file.size > DOCUMENT_LIMIT) return false
  const form = new FormData()
  form.append('chat_id', env.TELEGRAM_CHAT_ID!)
  form.append('document', file, filename)
  const text = opts.label ? `${opts.label}\n${caption}` : caption
  if (text) form.append('caption', text.slice(0, CAPTION_LIMIT))
  return post(env, 'sendDocument', form)
}
