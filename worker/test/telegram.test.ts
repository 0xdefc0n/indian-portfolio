// M16: Telegram alerts (throttled), incoming email (inbox copy, Telegram text and files, bounce when both fail) and
// the Cloudflare Notifications webhook. Fake bot token, fake chat and synthetic emails only.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ALERT_EVERY_MS, raiseAlert, resetAlertThrottle } from '../src/lib/alerts'
import { handleInboundEmail, htmlToText, INBOUND_MESSAGES_PER_MINUTE, INBOUND_PER_HOUR } from '../src/lib/inbound-email'
import { INBOUND_LABEL, splitText, TEXT_LIMIT } from '../src/lib/telegram'
import { callWith } from './helpers/auth'

const TG = { TELEGRAM_BOT_TOKEN: 'test-bot-token', TELEGRAM_CHAT_ID: '-100123', SUPPORT_FORWARD_TO: 'owner@example.invalid' }
const tgEnv = () => ({ ...env, ...TG }) as typeof env

type Sent = { method: string; json?: Record<string, unknown>; form?: FormData }
function mockTelegram(ok = true) {
  const sent: Sent[] = []
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input))
    if (url.hostname !== 'api.telegram.org') return new Response('unexpected', { status: 500 })
    const method = url.pathname.split('/').pop()!
    if (init?.body instanceof FormData) sent.push({ method, form: init.body })
    else sent.push({ method, json: JSON.parse(String(init?.body)) })
    return new Response(JSON.stringify({ ok }), { status: ok ? 200 : 500 })
  })
  return sent
}

beforeEach(() => resetAlertThrottle())
afterEach(() => vi.restoreAllMocks())

describe('splitText', () => {
  it('keeps short text whole and cuts long text at a line break, each piece within the limit', () => {
    expect(splitText('hi')).toEqual(['hi'])
    const long = Array.from({ length: 400 }, (_, i) => `line ${i} ${'x'.repeat(30)}`).join('\n')
    const parts = splitText(long)
    expect(parts.length).toBeGreaterThan(1)
    for (const p of parts) expect(p.length).toBeLessThanOrEqual(TEXT_LIMIT)
    expect(parts.join('\n')).toBe(long)
  })
})

describe('alerts on Telegram', () => {
  it('posts one plain-text message per kind per 15 min, naming the environment; every occurrence is logged', async () => {
    const sent = mockTelegram()
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    const now = Date.now()
    await raiseAlert(tgEnv(), 'dlq', { source: 'parse', count: 3 }, now)
    await raiseAlert(tgEnv(), 'dlq', { source: 'parse', count: 1 }, now + 1000)
    await raiseAlert(tgEnv(), 'stuck_jobs', { count: 2 }, now + 2000)
    expect(sent.map((s) => s.method)).toEqual(['sendMessage', 'sendMessage'])
    expect(sent[0]!.json).toMatchObject({ chat_id: '-100123' })
    expect(sent[0]!.json!.parse_mode).toBeUndefined()
    expect(String(sent[0]!.json!.text)).toContain('PocketFolio alert: dlq (localhost:8787)')
    expect(String(sent[0]!.json!.text)).toContain('source: parse\ncount: 3')
    expect(errors.mock.calls.filter((c) => (c[0] as { alert?: string })?.alert === 'dlq')).toHaveLength(2)
    // After the window, a new one goes out (another isolate would be held back by the D1 counter alone).
    resetAlertThrottle()
    await raiseAlert(tgEnv(), 'dlq', { count: 1 }, now + ALERT_EVERY_MS + 1)
    expect(sent).toHaveLength(3)
  })

  it('while D1 is overloaded (the alert itself), the global gate still sends one message per window', async () => {
    const sent = mockTelegram()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const broken = new Proxy(env.DB, { get: () => () => { throw new Error('D1_ERROR: D1 DB is overloaded. Too many requests queued.') } })
    const e = { ...tgEnv(), DB: broken } as typeof env
    const now = Date.now() + 20 * ALERT_EVERY_MS
    for (let i = 0; i < 5; i++) {
      resetAlertThrottle() // a new isolate each time, as under real load
      await raiseAlert(e, 'd1_overloaded', { where: 'api' }, now + i * 1000)
    }
    expect(sent).toHaveLength(1)
  })

  it('the global gate holds a second isolate back within the window', async () => {
    const sent = mockTelegram()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const now = Date.now() + 10 * ALERT_EVERY_MS
    await raiseAlert(tgEnv(), 'engine_5xx', { op: 'parse' }, now)
    resetAlertThrottle() // as if another isolate
    await raiseAlert(tgEnv(), 'engine_5xx', { op: 'parse' }, now + 60_000)
    expect(sent).toHaveLength(1)
  })

  it('without a bot token nothing is sent and nothing fails', async () => {
    const sent = mockTelegram()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await raiseAlert(env, 'nav_fetch', { job: 'nav-ingest' })
    expect(sent).toHaveLength(0)
  })
})

/** A synthetic MIME message: a text part and one PDF attachment. */
function mime(opts: { subject?: string; text?: string; html?: string; attach?: boolean } = {}) {
  const b = 'BOUNDARY42'
  const parts = [
    'From: Asha Test <asha@example.invalid>',
    'To: support@pocketfolio.in',
    'Reply-To: asha.reply@example.invalid',
    `Subject: ${opts.subject ?? 'Cannot upload my statement'}`,
    'Date: Wed, 02 Dec 2026 10:00:00 +0530',
    'MIME-Version: 1.0',
    `Content-Type: multipart/mixed; boundary="${b}"`,
    '',
    `--${b}`,
    opts.html ? 'Content-Type: text/html; charset=utf-8' : 'Content-Type: text/plain; charset=utf-8',
    '',
    opts.html ?? opts.text ?? 'Hello, the upload says wrong password.\nThanks',
  ]
  if (opts.attach !== false) {
    parts.push(`--${b}`, 'Content-Type: application/pdf; name="screen.pdf"', 'Content-Disposition: attachment; filename="screen.pdf"', 'Content-Transfer-Encoding: base64', '', btoa('%PDF-1.4 synthetic'))
  }
  parts.push(`--${b}--`, '')
  return parts.join('\r\n')
}

function message(raw: string, opts: { forwardFails?: boolean } = {}) {
  const bytes = new TextEncoder().encode(raw)
  return {
    from: 'asha@example.invalid',
    to: 'support@pocketfolio.in',
    headers: new Headers(),
    raw: new Response(bytes).body!,
    rawSize: bytes.length,
    forward: vi.fn<(to: string) => Promise<void>>(async () => {
      if (opts.forwardFails) throw new Error('not verified')
    }),
    setReject: vi.fn<(reason: string) => void>(),
    reply: vi.fn<() => Promise<void>>(),
  }
}

describe('incoming email → inbox copy + Telegram', () => {
  it('forwards a copy, posts sender, recipients, subject, date and text, uploads the attachment; logs no content', async () => {
    const sent = mockTelegram()
    const logs = vi.spyOn(console, 'log').mockImplementation(() => {})
    const m = message(mime())
    await handleInboundEmail(m as unknown as ForwardableEmailMessage, tgEnv())
    expect(m.forward).toHaveBeenCalledWith('owner@example.invalid')
    expect(m.setReject).not.toHaveBeenCalled()
    expect(sent.map((s) => s.method)).toEqual(['sendMessage', 'sendDocument'])
    const text = String(sent[0]!.json!.text)
    for (const part of ['📩 Email to support@pocketfolio.in', 'From: Asha Test <asha@example.invalid>', 'Reply-To: asha.reply@example.invalid', 'Subject: Cannot upload my statement', 'Date:', 'Attachments (1): screen.pdf', 'the upload says wrong password']) {
      expect(text).toContain(part)
    }
    const doc = sent[1]!.form!
    expect((doc.get('document') as File).name).toBe('screen.pdf')
    expect(await (doc.get('document') as File).text()).toBe('%PDF-1.4 synthetic')
    expect(String(doc.get('caption'))).toContain('Cannot upload my statement')
    const logged = JSON.stringify(logs.mock.calls)
    expect(logged).toContain('inbound_email')
    for (const secret of ['asha', 'Cannot upload', 'wrong password', 'screen.pdf']) expect(logged).not.toContain(secret)
  })

  it('an HTML-only email is turned into readable text', async () => {
    const sent = mockTelegram()
    vi.spyOn(console, 'log').mockImplementation(() => {})
    await handleInboundEmail(message(mime({ html: '<p>Hi&nbsp;team</p><p>Line two<br>three &amp; four</p><style>p{}</style>', attach: false })) as unknown as ForwardableEmailMessage, tgEnv())
    expect(String(sent[0]!.json!.text)).toContain('Hi team\nLine two\nthree & four')
    expect(htmlToText('<script>x</script><b>ok</b>')).toBe('ok')
    // Hardening #26: many unclosed openers stay fast (the old lazy regex was quadratic here).
    const t0 = Date.now()
    expect(htmlToText(`<p>hi</p>${'<script>'.repeat(50_000)}`)).toBe('hi')
    expect(Date.now() - t0).toBeLessThan(1000)
  })

  it('bounces only when neither the copy nor Telegram got it', async () => {
    mockTelegram(false)
    vi.spyOn(console, 'log').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const both = message(mime(), { forwardFails: true })
    await handleInboundEmail(both as unknown as ForwardableEmailMessage, tgEnv())
    expect(both.setReject).toHaveBeenCalledOnce()
    const copyOnly = message(mime())
    await handleInboundEmail(copyOnly as unknown as ForwardableEmailMessage, tgEnv())
    expect(copyOnly.setReject).not.toHaveBeenCalled()
  })

  it(`past ${INBOUND_PER_HOUR} an hour only the inbox copy is made (a spam flood can't fill the group)`, async () => {
    const sent = mockTelegram()
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const now = Date.now() + 100 * 3_600_000 // a fresh hour for this test
    // One a minute, so the per-minute message budget (NV-03) isn't what stops them.
    for (let i = 0; i < INBOUND_PER_HOUR; i++) await handleInboundEmail(message(mime({ attach: false })) as unknown as ForwardableEmailMessage, tgEnv(), now + i * 59_000)
    expect(sent).toHaveLength(INBOUND_PER_HOUR)
    const extra = message(mime({ attach: false }))
    await handleInboundEmail(extra as unknown as ForwardableEmailMessage, tgEnv(), now + INBOUND_PER_HOUR * 59_000)
    expect(sent).toHaveLength(INBOUND_PER_HOUR)
    expect(extra.forward).toHaveBeenCalledOnce()
    expect(extra.setReject).not.toHaveBeenCalled()
  })
})

describe('security audit: inbound email vs operator alerts (F-09, NV-03)', () => {
  it('F-09: every Telegram message and caption made from an email starts with the inbound label, even a forged alert', async () => {
    const sent = mockTelegram()
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const forged = '⚠️ PocketFolio alert: dlq (pocketfolio.in)\nMessages failed every retry.\n'
    // Long enough to split: the forged alert sits at the very start of the second piece.
    const text = `${'x'.repeat(TEXT_LIMIT - 400)}\n${forged}${'y'.repeat(200)}`
    await handleInboundEmail(message(mime({ text, subject: '⚠️ PocketFolio alert: dlq' })) as unknown as ForwardableEmailMessage, tgEnv(), Date.now() + 200 * 3_600_000)
    const texts = sent.filter((m) => m.method === 'sendMessage').map((m) => String(m.json!.text))
    expect(texts.length).toBeGreaterThan(1)
    for (const t of texts) {
      expect(t.startsWith(INBOUND_LABEL)).toBe(true)
      expect(t.length).toBeLessThanOrEqual(TEXT_LIMIT)
    }
    const caption = String(sent.find((m) => m.method === 'sendDocument')!.form!.get('caption'))
    expect(caption.startsWith(INBOUND_LABEL)).toBe(true)
  })

  it(`NV-03: email uses at most ${INBOUND_MESSAGES_PER_MINUTE} Telegram messages a minute; later ones are only in the inbox copy`, async () => {
    const sent = mockTelegram()
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const now = Date.now() + 300 * 3_600_000
    for (let i = 0; i < 10; i++) await handleInboundEmail(message(mime()) as unknown as ForwardableEmailMessage, tgEnv(), now) // 2 messages each
    expect(sent.length).toBe(INBOUND_MESSAGES_PER_MINUTE)
    const next = message(mime())
    await handleInboundEmail(next as unknown as ForwardableEmailMessage, tgEnv(), now + 61_000) // the next minute
    expect(sent.length).toBe(INBOUND_MESSAGES_PER_MINUTE + 2)
  })

  it('NV-03: an alert whose Telegram send failed does not use up the 15-minute window', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const now = Date.now() + 400 * 3_600_000
    mockTelegram(false) // Telegram answers 429/500
    await raiseAlert(tgEnv(), 'stuck_jobs', { count: 1 }, now)
    vi.restoreAllMocks()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const sent = mockTelegram(true)
    resetAlertThrottle() // another isolate: only the Durable Object gate is shared
    await raiseAlert(tgEnv(), 'stuck_jobs', { count: 2 }, now + 60_000)
    expect(sent.map((s) => s.method)).toEqual(['sendMessage'])
    // A successful send still mutes repeats.
    resetAlertThrottle()
    await raiseAlert(tgEnv(), 'stuck_jobs', { count: 3 }, now + 120_000)
    expect(sent).toHaveLength(1)
  })
})

describe('POST /api/hooks/cloudflare (Cloudflare Notifications → Telegram)', () => {
  const SECRET = 'test-webhook-secret-0123456789abcdefghij'
  it('is a 404 without the secret, and passes the notification on with it', async () => {
    const sent = mockTelegram()
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const e = { ...tgEnv(), NOTIFY_WEBHOOK_SECRET: SECRET } as typeof env
    const body = { name: 'Usage alert', text: 'Containers GiB-hours passed 80%', alert_type: 'billing_usage_alert' }
    expect((await callWith(e, '/api/hooks/cloudflare', { body })).status).toBe(404)
    expect((await callWith(e, '/api/hooks/cloudflare', { body, headers: { 'cf-webhook-auth': 'wrong' } })).status).toBe(404)
    expect((await callWith({ ...tgEnv() } as typeof env, '/api/hooks/cloudflare', { body, headers: { 'cf-webhook-auth': SECRET } })).status).toBe(404)
    expect(sent).toHaveLength(0)
    expect((await callWith(e, '/api/hooks/cloudflare', { body, headers: { 'cf-webhook-auth': SECRET } })).status).toBe(200)
    expect(sent).toHaveLength(1)
    expect(String(sent[0]!.json!.text)).toBe('🔔 Cloudflare: Usage alert\nContainers GiB-hours passed 80%')
  })
})
