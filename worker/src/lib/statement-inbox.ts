// The statements inbox (plan §20.1). Each household has its own forwarding address, statements+<token>@pocketfolio.in
// (STATEMENTS_INBOX with a random tag). Anyone in the family forwards the CAMS, KFintech or CDSL email there, from any
// inbox, by hand or with a mail filter, and each PDF attached is added like an upload (lib/statements.ts).
//
// Who it belongs to: the address says which household; it isn't trusted alone. A PDF is added only if a password
// the household already has opens it: a member's PAN or the KFintech request password (knownPasswordOnly). So an
// address alone isn't enough to add a statement; someone with the address *and* a member's PAN could still make one
// (PANs aren't secret in India), which the reply to the owner would show. The token is 60 random bits, looked up by
// its HMAC; "New address" replaces it; the reply goes to the account's own email, never to whoever forwarded it.
//
// Abuse limits (security review, 2026-12-07): emails per address and per household per hour; replies per household
// per hour and in total per day, so the inbox can't use up the Email Service quota that sign-in codes need; no reply
// when an email had no PDF at all (the app's status line still shows it).
//
// Privacy (CLAUDE.md, §0.1): this mail never reaches the support copy or Telegram (lib/inbound-email.ts). PDFs are
// parsed and stored like an upload and never kept as email. Logs carry outcomes and counts only, never an address,
// token, subject or file name.
import PostalMime, { type Email } from 'postal-mime'
import type { AppEnv } from '../types'
import { auditJobStatement } from './audit'
import { NOTICE_VERSION } from './consent'
import { hmacHex, type Vault } from './crypto'
import type { StatementInboxEmailJob, StatementInboxOutcome } from './email'
import { ApiError } from './errors'
import { LIMITS } from './limits'
import { consume } from './rate-limit'
import { uploadStatement } from './statements'
import { Tenant } from './tenant'

/** PDFs read per email; a CAS email has one. */
export const MAX_PDFS = 5
/** Emails per address, and per household, per hour (uploadStatement's own daily and monthly limits apply too). */
export const INBOX_PER_HOUR = 20
/** Reply emails per household per hour, and from every inbox together per day (below the Email Service quota). */
export const REPLIES_PER_HOUR = 6
export const REPLIES_PER_DAY = 500
const TOKEN_LENGTH = 12
const BASE32 = 'abcdefghijklmnopqrstuvwxyz234567'
const TOKEN_FIELD = 'inbox/token'

type InboxEnv = { STATEMENTS_INBOX?: string }
type KeyEnv = Pick<AppEnv, 'PAN_PEPPER'>

/** "statements@pocketfolio.in" → ["statements", "pocketfolio.in"], or null when the inbox is off. */
function base(env: InboxEnv): [string, string] | null {
  const at = (env.STATEMENTS_INBOX ?? '').trim().toLowerCase().split('@')
  return at.length === 2 && at[0] && at[1] ? [at[0], at[1]] : null
}

/** The tag of an address for this Worker's inbox: '' for the bare address, null for any other address. */
export function inboxTag(env: InboxEnv, to: string): string | null {
  const b = base(env)
  const [local, domain, extra] = to.trim().toLowerCase().split('@')
  if (!b || extra !== undefined || domain !== b[1] || !local) return null
  if (local === b[0]) return ''
  return local.startsWith(`${b[0]}+`) ? local.slice(b[0].length + 1) : null
}

export const isStatementsInbox = (env: InboxEnv, to: string) => inboxTag(env, to) !== null

/**
 * An address that looks like a statements inbox (any environment's, or a typo of one: statement+…, statments+…,
 * stmt…): never relayed to support or Telegram, so a mistyped forward bounces instead (security review, 2026-12-07).
 */
export const looksLikeStatementsInbox = (to: string) => /^(statem|statm|stmt|staem|stament)[^@]*@/i.test(to.trim())

/** Who sends CAS emails. Mail from them (say a mail filter's forward) isn't support mail: never relayed. */
const STATEMENT_SENDERS = /@([a-z0-9-]+\.)*(camsonline\.com|kfintech\.com|karvy\.com|cdslindia\.com|cdslstatement\.com|nsdl\.co\.in|nsdl\.com)\s*>?\s*$/i
export const fromStatementSender = (from: string | null) => !!from && STATEMENT_SENDERS.test(from.trim())

export const inboxAddress = (env: InboxEnv, token: string) => {
  const b = base(env)
  return b ? `${b[0]}+${token}@${b[1]}` : null
}

/**
 * The lookup key for a token: an HMAC with PAN_PEPPER (the stable lookup secret), so a copy of the table alone can't be
 * matched against guessed tokens. Stored in the column named token_sha256 (it held a plain SHA-256 at first; rows
 * from then are re-keyed by householdToken on the next GET /api/inbox).
 */
const tokenKey = (env: KeyEnv, token: string) => hmacHex(env.PAN_PEPPER, `inbox:${token}`)

function newToken(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(TOKEN_LENGTH)), (b) => BASE32[b & 31]).join('')
}

/** The household's token: the current one, or a new one (first use, or `fresh` for "New address"). */
export async function householdToken(env: Pick<AppEnv, 'DB' | 'PAN_PEPPER'>, vault: Vault, householdId: string, fresh = false, now = Date.now()): Promise<string> {
  const read = () =>
    env.DB.prepare('SELECT token_sha256, token_enc FROM statement_inbox WHERE household_id = ?1').bind(householdId).first<{ token_sha256: string; token_enc: ArrayBuffer }>()
  if (!fresh) {
    const row = await read()
    if (row) {
      const token = await vault.openText(TOKEN_FIELD, row.token_enc)
      const key = await tokenKey(env, token)
      if (row.token_sha256 !== key) await env.DB.prepare('UPDATE statement_inbox SET token_sha256 = ?2 WHERE household_id = ?1').bind(householdId, key).run()
      return token
    }
  }
  const token = newToken()
  const values = [householdId, await tokenKey(env, token), await vault.sealText(TOKEN_FIELD, token), now] as const
  if (fresh) {
    await env.DB.prepare(
      `INSERT INTO statement_inbox (household_id, token_sha256, token_enc, created_at) VALUES (?1, ?2, ?3, ?4)
       ON CONFLICT (household_id) DO UPDATE SET token_sha256 = excluded.token_sha256, token_enc = excluded.token_enc, created_at = excluded.created_at,
         last_at = NULL, last_state = NULL, last_outcomes = NULL`,
    ).bind(...values).run()
    return token
  }
  // First use: two requests at once keep whichever was first, and both show that one.
  await env.DB.prepare('INSERT INTO statement_inbox (household_id, token_sha256, token_enc, created_at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (household_id) DO NOTHING')
    .bind(...values)
    .run()
  const row = await read()
  return row ? vault.openText(TOKEN_FIELD, row.token_enc) : token
}

/** The last email's status, for the app (GET /api/inbox). A 'reading' left by a crash counts as unknown after 5 min. */
export type InboxStatus = { at: number; state: 'reading' | 'done'; outcomes: StatementInboxOutcome[] } | null
export async function inboxStatus(env: Pick<AppEnv, 'DB'>, householdId: string, now = Date.now()): Promise<InboxStatus> {
  const row = await env.DB.prepare('SELECT last_at, last_state, last_outcomes FROM statement_inbox WHERE household_id = ?1')
    .bind(householdId)
    .first<{ last_at: number | null; last_state: string | null; last_outcomes: string | null }>()
  if (!row?.last_at || (row.last_state !== 'reading' && row.last_state !== 'done')) return null
  if (row.last_state === 'reading' && now - row.last_at > 5 * 60_000) return null
  let outcomes: StatementInboxOutcome[] = []
  try {
    outcomes = row.last_outcomes ? (JSON.parse(row.last_outcomes) as StatementInboxOutcome[]) : []
  } catch {
    outcomes = []
  }
  return { at: row.last_at, state: row.last_state, outcomes }
}

/** What one PDF's upload came to, for the reply. */
export function outcomeOf(result: unknown): StatementInboxOutcome {
  if (result && typeof result === 'object' && 'added' in result) return 'added'
  if (result && typeof result === 'object' && 'queued' in result) return 'queued'
  if (!(result instanceof ApiError)) return 'error'
  switch (result.code) {
    case 'password_required':
    case 'not_protected':
      return 'password'
    case 'already_added':
    case 'already_processing':
      return 'duplicate'
    case 'not_pdf':
    case 'unrecognised':
    case 'parse_error':
    case 'precheck_disagree':
    case 'multi_pan':
    case 'pan_mismatch':
    case 'too_large':
    case 'file_too_large':
      return 'unreadable'
    case 'upload_limit':
    case 'too_many_failures':
    case 'jobs_limit':
    case 'member_limit':
      return 'limit'
    default:
      return 'error'
  }
}

/** Within both reply caps (taken together: a refused household doesn't spend the global one). D1 trouble: no reply. */
async function replyAllowed(env: Pick<AppEnv, 'DB' | 'BETTER_AUTH_SECRET'>, householdId: string, now: number): Promise<boolean> {
  try {
    const mine = await consume(env.DB, env.BETTER_AUTH_SECRET, `statement-inbox-reply:h:${householdId}`, { window: 3600, max: REPLIES_PER_HOUR }, now)
    if (!mine.allowed) return false
    return (await consume(env.DB, env.BETTER_AUTH_SECRET, 'statement-inbox-reply:all', { window: 86_400, max: REPLIES_PER_DAY }, now)).allowed
  } catch {
    return false
  }
}

const isPdfAttachment = (a: Email['attachments'][number]) => a.mimeType?.toLowerCase() === 'application/pdf' || /\.pdf$/i.test(a.filename ?? '')

type InboxResult = 'no_tag' | 'unknown_address' | 'throttled' | 'unreadable_email' | 'processed'

export async function handleStatementEmail(message: ForwardableEmailMessage, env: AppEnv, now = Date.now()): Promise<InboxResult> {
  const started = Date.now()
  const raw = new Uint8Array(await new Response(message.raw).arrayBuffer())
  const done = (result: InboxResult, extra: Record<string, number | string> = {}) => {
    console.log('statement_inbox', { result, bytes: raw.byteLength, ms: Date.now() - started, ...extra })
    return result
  }

  const tag = inboxTag(env, message.to) ?? ''
  if (!new RegExp(`^[${BASE32}]{${TOKEN_LENGTH}}$`).test(tag)) {
    message.setReject('Use your own forwarding address. It is in PocketFolio under Add asset → Mutual funds.')
    return done(tag ? 'unknown_address' : 'no_tag')
  }

  try {
    const rl = await consume(env.DB, env.BETTER_AUTH_SECRET, `statement-inbox:${tag}`, { window: 3600, max: INBOX_PER_HOUR }, now)
    if (!rl.allowed) {
      message.setReject('Too many emails to this address. Try again in an hour.')
      return done('throttled')
    }
  } catch {
    // D1 trouble: carry on; uploadStatement has its own limits.
  }

  const account = await env.DB.prepare(
    `SELECT i.household_id, u.id AS user_id, u.email FROM statement_inbox i
     JOIN household h ON h.id = i.household_id JOIN user u ON u.id = h.owner_user_id
     WHERE i.token_sha256 = ?1 AND EXISTS (SELECT 1 FROM consent c WHERE c.user_id = u.id AND c.notice_version = ?2 AND c.withdrawn_at IS NULL)`,
  )
    .bind(await tokenKey(env, tag), NOTICE_VERSION)
    .first<{ household_id: string; user_id: string; email: string }>()
  if (!account) {
    message.setReject("This address isn't in use.")
    return done('unknown_address')
  }
  // Per household too: "New address" gives a fresh tag, not a fresh allowance.
  try {
    const rl = await consume(env.DB, env.BETTER_AUTH_SECRET, `statement-inbox:h:${account.household_id}`, { window: 3600, max: INBOX_PER_HOUR }, now)
    if (!rl.allowed) {
      message.setReject('Too many emails to this address. Try again in an hour.')
      return done('throttled')
    }
  } catch {
    // D1 trouble: carry on.
  }

  let email: Email
  try {
    email = await PostalMime.parse(raw, { attachmentEncoding: 'arraybuffer' })
  } catch {
    message.setReject("We couldn't read this email.")
    return done('unreadable_email')
  }

  // The app's status line: "Got your email, reading the statement…" until the outcomes are in.
  const setStatus = (state: 'reading' | 'done', outcomes: StatementInboxOutcome[] | null) =>
    env.DB.prepare('UPDATE statement_inbox SET last_at = ?2, last_state = ?3, last_outcomes = ?4 WHERE household_id = ?1')
      .bind(account.household_id, now, state, outcomes ? JSON.stringify(outcomes) : null)
      .run()
      .catch((err: Error) => console.error('statement_inbox_status_failed', err.name))
  await setStatus('reading', null)

  const t = new Tenant(env, account.household_id, account.user_id)
  const pdfs = email.attachments.filter(isPdfAttachment).slice(0, MAX_PDFS)
  const outcomes: StatementInboxOutcome[] = []
  for (const a of pdfs) {
    const bytes = new Uint8Array(a.content as ArrayBuffer)
    if (bytes.byteLength > LIMITS.uploadBytes) {
      outcomes.push('unreadable')
      continue
    }
    try {
      const audit = auditJobStatement(env.DB, { userId: account.user_id, householdId: account.household_id, event: 'statement_added' })
      outcomes.push(outcomeOf(await uploadStatement(t, { bytes, password: null, knownPasswordOnly: true }, audit)))
    } catch (err) {
      if (!(err instanceof ApiError)) console.error('statement_inbox_error', (err as Error).name)
      outcomes.push(outcomeOf(err))
    }
  }

  const final: StatementInboxOutcome[] = pdfs.length ? outcomes : ['no_pdf']
  await setStatus('done', final)
  // The reply goes to the account's own email, whoever forwarded it; only when there was a PDF, and within the reply
  // caps (the status line in the app shows every email either way).
  if (pdfs.length && (await replyAllowed(env, account.household_id, now))) {
    const job: StatementInboxEmailJob = { kind: 'statement_inbox', to: account.email, outcomes: final, created_at: now }
    try {
      await env.Q_EMAIL.send(job)
    } catch (err) {
      console.error('statement_inbox_reply_failed', (err as Error).name)
    }
  }
  const ok = outcomes.filter((o) => o === 'added' || o === 'queued').length
  return done('processed', { pdfs: pdfs.length, added: ok, failed: outcomes.length - ok })
}
