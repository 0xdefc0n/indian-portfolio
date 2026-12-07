// The statements inbox (§20.1, src/lib/statement-inbox.ts): each household's own address statements+<token>@…; mail
// from any sender is added for that household, but only PDFs a password it already has opens. The reply goes to the
// account's email, and this mail never reaches the support copy or Telegram.
// All values synthetic: fake PANs, sink addresses and fixture PDFs.
import { env } from 'cloudflare:test'
import { afterEach, describe, expect, it, vi } from 'vitest'
import worker from '../src/index'
import { statementInboxEmail, type StatementInboxEmailJob } from '../src/lib/email'
import { handleInboundEmail } from '../src/lib/inbound-email'
import { EARLIEST_DATE } from '../src/lib/kfintech'
import { handleStatementEmail, inboxTag, isStatementsInbox, looksLikeStatementsInbox, REPLIES_PER_HOUR } from '../src/lib/statement-inbox'
import { NEW_ADDRESSES_PER_DAY } from '../src/routes/inbox'
import { call, callWith } from './helpers/auth'
import { FAKE_PAN, FAKE_PAN_2, kfinPages } from './helpers/pdf-fixture'
import { type Household, newHousehold } from './helpers/tenant'
import { fakeEngine, parsed, statementPdf } from './helpers/upload'

vi.setConfig({ testTimeout: 30_000 })
afterEach(() => vi.restoreAllMocks())

const INBOX = env.STATEMENTS_INBOX
const enc = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/.{76}/g, '$&\r\n')

/** A forwarded email from anyone (a parent's inbox, say), with PDFs attached. */
function forwarded(to: string, pdfs: Uint8Array[], from = 'parent@example.com') {
  const b = 'FWDBOUNDARY'
  const parts = [
    `From: A Parent <${from}>`,
    `To: ${to}`,
    'Subject: Fwd: Consolidated Account Statement',
    'MIME-Version: 1.0',
    `Content-Type: multipart/mixed; boundary="${b}"`,
    '',
    `--${b}`,
    'Content-Type: text/plain; charset=utf-8',
    '',
    '---------- Forwarded message ---------',
  ]
  pdfs.forEach((pdf, i) =>
    parts.push(`--${b}`, `Content-Type: application/pdf; name="cas${i}.pdf"`, `Content-Disposition: attachment; filename="cas${i}.pdf"`, 'Content-Transfer-Encoding: base64', '', enc(pdf)),
  )
  parts.push(`--${b}--`, '')
  return parts.join('\r\n')
}

function message(to: string, raw: string) {
  const bytes = new TextEncoder().encode(raw)
  return {
    from: 'parent@example.com',
    to,
    headers: new Headers(),
    raw: new Response(bytes).body!,
    rawSize: bytes.length,
    forward: vi.fn<(to: string) => Promise<void>>(async () => {}),
    setReject: vi.fn<(reason: string) => void>(),
    reply: vi.fn<() => Promise<void>>(),
  }
}
const asMsg = (m: ReturnType<typeof message>) => m as unknown as ForwardableEmailMessage

/** env with the reply queue captured. */
function inboxEnv() {
  const replies: StatementInboxEmailJob[] = []
  const e = { ...env, Q_EMAIL: { send: async (job: StatementInboxEmailJob) => void replies.push(job), sendBatch: async () => {} } } as unknown as typeof env
  return { e, replies }
}

async function address(h: Household, fresh = false) {
  const res = await call(fresh ? '/api/inbox/new' : '/api/inbox', { jar: h.jar, method: fresh ? 'POST' : 'GET' })
  expect(res.status).toBe(200)
  return (await res.json<{ address: string }>()).address
}

/** The household's request password, through the request route (manual mode: KFintech isn't asked). */
async function requestPassword(h: Household) {
  const res = await call('/api/kfintech/request', { jar: h.jar, method: 'POST', body: { email: 'nobody@example.com', from_date: EARLIEST_DATE, to_date: '2026-11-30', manual: true } })
  return (await res.json<{ password: string }>()).password
}

const statementCount = async (h: Household) =>
  (await env.DB.prepare('SELECT COUNT(*) AS n FROM statement WHERE household_id = ?1').bind(h.householdId).first<{ n: number }>())!.n

describe('inbox addresses', () => {
  it('parses this inbox’s tags and knows any statements address', () => {
    const e = { STATEMENTS_INBOX: 'statements@pocketfolio.in' }
    expect(inboxTag(e, 'Statements+AbC234defgh2@PocketFolio.in')).toBe('abc234defgh2')
    expect(inboxTag(e, 'statements@pocketfolio.in')).toBe('')
    expect(inboxTag(e, 'statements+x@other.example')).toBeNull()
    expect(inboxTag(e, 'support@pocketfolio.in')).toBeNull()
    expect(isStatementsInbox({ STATEMENTS_INBOX: '' }, 'statements+x@pocketfolio.in')).toBe(false)
    for (const a of ['statements@pocketfolio.in', 'statements-staging+abc@pocketfolio.in', 'statements+x@pocketfolio.in']) expect(looksLikeStatementsInbox(a)).toBe(true)
    for (const a of ['statement+x@pocketfolio.in', 'statments@pocketfolio.in', 'stmt@pocketfolio.in']) expect(looksLikeStatementsInbox(a)).toBe(true)
    for (const a of ['support@pocketfolio.in', 'mystatements@pocketfolio.in', 'state@pocketfolio.in']) expect(looksLikeStatementsInbox(a)).toBe(false)
  })

  it('gives each household its own lasting address, and a new one on request; nothing readable is stored', async () => {
    const a = await newHousehold('inbox')
    const b = await newHousehold('inbox')
    const first = await address(a)
    const [local, domain] = INBOX.split('@')
    expect(first.startsWith(`${local}+`) && first.endsWith(`@${domain}`)).toBe(true)
    expect(first.split('+')[1]!.split('@')[0]).toMatch(/^[a-z2-7]{12}$/)
    expect(await address(a)).toBe(first)
    expect(await address(b)).not.toBe(first)
    const next = await address(a, true)
    expect(next).not.toBe(first)
    expect(await address(a)).toBe(next)
    const token = next.split('+')[1]!.split('@')[0]!
    const leak = await env.DB.prepare('SELECT COUNT(*) AS n FROM statement_inbox WHERE instr(token_sha256, ?1) > 0 OR instr(CAST(token_enc AS TEXT), ?1) > 0')
      .bind(token)
      .first<{ n: number }>()
    expect(leak?.n).toBe(0)
  })

  it('re-keys an address stored with a plain hash, and gives two first opens the same address', async () => {
    const h = await newHousehold('inbox')
    const [one, two] = await Promise.all([address(h), address(h)])
    expect(one).toBe(two)
    const token = one.split('+')[1]!.split('@')[0]!
    const plain = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))), (b) => b.toString(16).padStart(2, '0')).join('')
    await env.DB.prepare('UPDATE statement_inbox SET token_sha256 = ?2 WHERE household_id = ?1').bind(h.householdId, plain).run()
    expect(await address(h)).toBe(one) // the GET re-keys it…
    const { e } = inboxEnv()
    const m = message(one, forwarded(one, []))
    await handleStatementEmail(asMsg(m), e)
    expect(m.setReject).not.toHaveBeenCalled() // …so mail to it still arrives
  })

  it('caps new addresses per day', async () => {
    const h = await newHousehold('inbox')
    for (let i = 0; i < NEW_ADDRESSES_PER_DAY; i++) await address(h, true)
    const res = await call('/api/inbox/new', { jar: h.jar, method: 'POST' })
    expect([res.status, (await res.json<{ code: string }>()).code]).toEqual([429, 'inbox_limit'])
  })

  it('is a 404 where the inbox is off', async () => {
    const h = await newHousehold('inbox')
    const res = await callWith({ ...env, STATEMENTS_INBOX: '' } as typeof env, '/api/inbox', { jar: h.jar })
    expect(res.status).toBe(404)
  })
})

describe('statements inbox', () => {
  it('adds a statement forwarded from any inbox, with the household’s password; replies to the account', async () => {
    const h = await newHousehold('inbox')
    const to = await address(h)
    const password = await requestPassword(h)
    const engine = fakeEngine(parsed(FAKE_PAN, { kind: 'KFINTECH' }))
    const { e, replies } = inboxEnv()
    const m = message(to, forwarded(to, [statementPdf(kfinPages(FAKE_PAN), { userPassword: password })]))
    expect(await handleStatementEmail(asMsg(m), e)).toBe('processed')
    expect(m.setReject).not.toHaveBeenCalled()
    expect(m.forward).not.toHaveBeenCalled()
    expect(engine[0]!.password).toBe(password)
    expect(await statementCount(h)).toBe(1)
    expect(replies).toEqual([expect.objectContaining({ kind: 'statement_inbox', to: h.email, outcomes: ['added'] })]) // not the parent

    // The app's status line: the last email and what happened, outcomes only.
    const status = await (await call('/api/inbox', { jar: h.jar })).json<{ last: { state: string; outcomes: string[]; at: number } | null }>()
    expect(status.last).toMatchObject({ state: 'done', outcomes: ['added'] })

    // Another family member's statement, asked for the same month, still opens: the password isn't used up.
    fakeEngine(parsed(FAKE_PAN_2, { kind: 'KFINTECH' }))
    await handleStatementEmail(asMsg(message(to, forwarded(to, [statementPdf(kfinPages(FAKE_PAN_2), { userPassword: password })]))), e)
    expect(replies[1]!.outcomes).toEqual(['added'])
    expect(await statementCount(h)).toBe(2)
  })

  it('adds nothing a household password doesn’t open: an unknown password, or none at all', async () => {
    const h = await newHousehold('inbox')
    const to = await address(h)
    await requestPassword(h)
    fakeEngine(parsed(FAKE_PAN, { kind: 'KFINTECH' }))
    const { e, replies } = inboxEnv()
    await handleStatementEmail(asMsg(message(to, forwarded(to, [statementPdf(kfinPages(FAKE_PAN), { userPassword: 'Unknown#123' })]))), e)
    await handleStatementEmail(asMsg(message(to, forwarded(to, [statementPdf(kfinPages(FAKE_PAN))]))), e) // not protected
    await handleStatementEmail(asMsg(message(to, forwarded(to, []))), e) // no PDF: status only, no reply
    expect(replies.map((r) => r.outcomes)).toEqual([['password'], ['password']])
    expect(await statementCount(h)).toBe(0)
    // Junk sent to the address isn't charged to the owner's own upload-failure budget.
    const charged = await env.DB.prepare("SELECT COUNT(*) AS n FROM quota WHERE subject = ?1 AND metric = 'parse_fail'").bind(`user:${h.userId}`).first<{ n: number }>()
    expect(charged?.n).toBe(0)
    const status = await (await call('/api/inbox', { jar: h.jar })).json<{ last: { outcomes: string[] } }>()
    expect(status.last.outcomes).toEqual(['no_pdf'])
    expect(statementInboxEmail(replies[0]!, 'https://pocketfolio.in').subject).toBe("We couldn't add your statement")
  })

  it('shows "reading" while an email is processed, and a new address starts with no status', async () => {
    const h = await newHousehold('inbox')
    await address(h)
    await env.DB.prepare("UPDATE statement_inbox SET last_at = ?2, last_state = 'reading' WHERE household_id = ?1").bind(h.householdId, Date.now()).run()
    expect((await (await call('/api/inbox', { jar: h.jar })).json<{ last: unknown }>()).last).toMatchObject({ state: 'reading', outcomes: [] })
    // A "reading" left behind by a crash doesn't spin forever.
    await env.DB.prepare('UPDATE statement_inbox SET last_at = ?2 WHERE household_id = ?1').bind(h.householdId, Date.now() - 6 * 60_000).run()
    expect((await (await call('/api/inbox', { jar: h.jar })).json<{ last: unknown }>()).last).toBeNull()
    const fresh = await (await call('/api/inbox/new', { jar: h.jar, method: 'POST' })).json<{ last: unknown }>()
    expect(fresh.last).toBeNull()
  })

  it('caps replies per household, so the inbox can’t use up the sign-in email quota', async () => {
    const h = await newHousehold('inbox')
    const to = await address(h)
    const { e, replies } = inboxEnv()
    for (let i = 0; i < REPLIES_PER_HOUR + 2; i++) await handleStatementEmail(asMsg(message(to, forwarded(to, [statementPdf(kfinPages(FAKE_PAN))]))), e)
    expect(replies).toHaveLength(REPLIES_PER_HOUR)
  })

  it('refuses the bare address, a made-up tag and a replaced address, without replying', async () => {
    const h = await newHousehold('inbox')
    const old = await address(h)
    await address(h, true)
    const [local, domain] = INBOX.split('@')
    for (const to of [INBOX, `${local}+aaaaaaaaaaaa@${domain}`, `${local}+short@${domain}`, old]) {
      const { e, replies } = inboxEnv()
      const m = message(to, forwarded(to, [statementPdf(kfinPages(FAKE_PAN))]))
      await handleStatementEmail(asMsg(m), e)
      expect(m.setReject).toHaveBeenCalledOnce()
      expect(replies).toHaveLength(0)
    }
    expect(await statementCount(h)).toBe(0)
  })

  it('reaches the inbox through the Worker, and the relay refuses any statements address it doesn’t serve', async () => {
    const h = await newHousehold('inbox')
    const to = await address(h)
    const password = await requestPassword(h)
    fakeEngine(parsed(FAKE_PAN, { kind: 'KFINTECH' }))
    const { e, replies } = inboxEnv()
    const m = message(to, forwarded(to, [statementPdf(kfinPages(FAKE_PAN), { userPassword: password })]))
    await worker.email(asMsg(m), e)
    expect(replies[0]!.outcomes).toEqual(['added'])
    expect(m.forward).not.toHaveBeenCalled()

    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const relayEnv = { ...env, SUPPORT_FORWARD_TO: 'copy@example.com', TELEGRAM_BOT_TOKEN: 't', TELEGRAM_CHAT_ID: '1' }
    // Another environment's address, typos of it, and a CAS email itself (a mail filter keeps CAMS as the sender).
    const cases: { to: string; from?: string }[] = [
      { to: 'statements-staging+abcdefghijkl@pocketfolio.in' },
      { to: 'statement+abcdefghijkl@pocketfolio.in' },
      { to: 'statments+abcdefghijkl@pocketfolio.in' },
      { to: 'support@pocketfolio.in', from: 'CAMS Mailback <donotreply@camsonline.com>' },
    ]
    for (const c of cases) {
      const other = message(c.to, forwarded(c.to, [statementPdf(kfinPages(FAKE_PAN))]))
      if (c.from) other.headers.set('from', c.from)
      await handleInboundEmail(asMsg(other), relayEnv)
      expect(other.setReject).toHaveBeenCalledOnce()
      expect(other.forward).not.toHaveBeenCalled()
    }
    expect(fetchSpy).not.toHaveBeenCalled() // no Telegram post
  })
})
