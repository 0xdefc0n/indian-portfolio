// KFintech statement request (D9, revised): the Worker fills in KFintech's own mailback form for the user, so they
// don't have to visit the site. KFintech then emails a Detailed CAS (every CAMS and KFintech folio) to the address
// registered on the folios, and nowhere else.
//
// The form has an image CAPTCHA. We never solve it: the user reads it in our form and types it (captcha relay). Flow:
//   1. startSession(): GET the form page (KFintech session cookies), then GET the CAPTCHA image with those cookies.
//      The cookies go back to the browser sealed with the household's key, as an opaque token (no table, no state).
//   2. submitRequest(): POST the same form fields KFintech's page posts, with the cookies and the typed CAPTCHA.
//
// The request body, headers and answers were read from KFintech's page on 2026-12-07 (scripts there: the form is
// serialized and POSTed as x-www-form-urlencoded; reCAPTCHA is commented out). Answers: "-3" or Error_Code "400" =
// wrong CAPTCHA, "-100" = no investment for these details, Error_Code "0" = sent, {status: "error"} = refused.
//
// Privacy (CLAUDE.md, §0.1): the email and dates go to KFintech only, never into logs, and the email isn't stored. We
// don't ask for the PAN (KFintech's field is optional). The PDF password is one per household (REQUEST_PENDING_KEY),
// kept sealed in pending_statement_password for 30 days after the last request, so every statement asked for in that
// time opens on upload or from the statements inbox without typing it.
import { ApiError } from './errors'
import type { Vault } from './crypto'

export const KFIN_ORIGIN = 'https://mfs.kfintech.com'
export const KFIN_FORM_URL = `${KFIN_ORIGIN}/investor/General/ConsolidatedAccountStatement`
export const KFIN_CAPTCHA_URL = `${KFIN_ORIGIN}/investor/Captcha/GetCaptchaImage`
/**
 * CAMS's page for the same statement: the second option in the manual steps only. It can't be relayed: it loads
 * Google reCAPTCHA as the form is filled (a token only a real browser on camsonline.com can get) and encrypts its
 * request in the browser (checked 2026-12-07).
 */
export const CAMS_FORM_URL = 'https://www.camsonline.com/Investors/Statements/Consolidated-Account-Statement'

/** How long a CAPTCHA session token is accepted. KFintech's own ASP.NET session lasts about 20 minutes. */
export const SESSION_TTL_MS = 10 * 60_000
const TIMEOUT_MS = 20_000
const MAX_CAPTCHA_BYTES = 64 * 1024
const SESSION_FIELD = 'kfintech/session'

// KFintech's firewall holds back requests that don't look like a browser (seen 2026-12-07: a bare curl GET of the
// CAPTCHA timed out; with these headers it answered at once).
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
const BASE_HEADERS = { 'User-Agent': UA, 'Accept-Language': 'en-IN,en;q=0.9' }

// ─── Input rules (KFintech's own, from the form's validation attributes) ──────────────────────────────────────────

/**
 * The pending_statement_password key for a household's request password (stored in its pan_hmac column, which holds
 * any opaque key). Unlike a per-PAN row it isn't deleted when one statement opens with it: several family members'
 * statements, requested in the same month, share it. It expires 30 days after the last request.
 */
export const REQUEST_PENDING_KEY = 'kfintech-request'
/** The earliest start date offered: "All time" (KFintech's records start long after it). */
export const EARLIEST_DATE = '1970-01-01'
/** The specials KFintech accepts in a statement password. */
const SPECIALS = `!@#$%^&*()-_+=;:'"/[]{},.<>|\``
/** The specials CAMS's own form asks for (one of them is required there). */
export const CAMS_SPECIALS = '@#$*_'
/**
 * A statement password both KFintech's and CAMS's forms accept, so the manual fallback can use either page:
 * 8 to 12 characters (KFintech's input stops at 12, though its message says 20; CAMS allows 8 to 15), with a-z, A-Z,
 * 0-9 and one of CAMS's specials (@ # $ * _); any other symbol must be one KFintech accepts.
 */
export function validPassword(pw: string): boolean {
  if (pw.length < 8 || pw.length > 12) return false
  if (!/^[\x21-\x7e]+$/.test(pw)) return false // printable ASCII, no spaces
  if (![...pw].every((ch) => /[A-Za-z0-9]/.test(ch) || SPECIALS.includes(ch))) return false
  return /[a-z]/.test(pw) && /[A-Z]/.test(pw) && /[0-9]/.test(pw) && [...pw].some((ch) => CAMS_SPECIALS.includes(ch))
}

/** A password both forms accept: 10 characters, unambiguous letters and digits plus one special CAMS allows. */
export function generatePassword(): string {
  const pick = (set: string, n: number) => Array.from(crypto.getRandomValues(new Uint32Array(n)), (r) => set[r % set.length]!)
  const chars = [...pick('ABCDEFGHJKLMNPQRSTUVWXYZ', 3), ...pick('abcdefghijkmnpqrstuvwxyz', 4), ...pick('23456789', 2), ...pick('@#*', 1)]
  // Fisher–Yates with crypto randomness, so the special isn't always last.
  const r = crypto.getRandomValues(new Uint32Array(chars.length))
  for (let i = chars.length - 1; i > 0; i--) {
    const j = r[i]! % (i + 1)
    ;[chars[i], chars[j]] = [chars[j]!, chars[i]!]
  }
  return chars.join('')
}

/** "2026-12-07" → "07/12/2026" (KFintech's format). */
export const kfinDate = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`

/** Today in India, as "2026-12-07". */
export const todayIst = (now = Date.now()) => new Date(now + 330 * 60_000).toISOString().slice(0, 10)

// ─── Cookies ──────────────────────────────────────────────────────────────────────────────────────────────────────

/** Merge a response's Set-Cookie headers into a name → value jar (an expired or emptied cookie is dropped). */
export function mergeCookies(jar: Record<string, string>, res: Response): Record<string, string> {
  const out = { ...jar }
  for (const line of res.headers.getSetCookie()) {
    const pair = line.split(';', 1)[0]!
    const eq = pair.indexOf('=')
    if (eq <= 0) continue
    const name = pair.slice(0, eq).trim()
    const value = pair.slice(eq + 1).trim()
    if (!value || /max-age=0|expires=thu, 01 jan 1970/i.test(line)) delete out[name]
    else out[name] = value
  }
  return out
}

const cookieHeader = (jar: Record<string, string>) =>
  Object.entries(jar)
    .map(([k, v]) => `${k}=${v}`)
    .join('; ')

// ─── Session token: the cookie jar, sealed to this household ──────────────────────────────────────────────────────

type SessionPayload = { jar: Record<string, string>; exp: number }

const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
function fromB64url(s: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[A-Za-z0-9_-]{16,8192}$/.test(s)) return null
  try {
    const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'))
    return Uint8Array.from(bin, (ch) => ch.charCodeAt(0))
  } catch {
    return null
  }
}

export async function sealSession(vault: Vault, jar: Record<string, string>, now = Date.now()): Promise<string> {
  const payload: SessionPayload = { jar, exp: now + SESSION_TTL_MS }
  return b64url(await vault.sealText(SESSION_FIELD, JSON.stringify(payload)))
}

/** The cookie jar from a token this household was given, or a 400 captcha_expired. */
export async function openSession(vault: Vault, token: unknown, now = Date.now()): Promise<Record<string, string>> {
  const bytes = typeof token === 'string' ? fromB64url(token) : null
  if (!bytes) throw new ApiError(400, 'captcha_expired')
  let payload: SessionPayload
  try {
    payload = JSON.parse(await vault.openText(SESSION_FIELD, bytes)) as SessionPayload
  } catch {
    throw new ApiError(400, 'captcha_expired')
  }
  if (typeof payload?.exp !== 'number' || payload.exp < now || typeof payload.jar !== 'object' || !payload.jar) throw new ApiError(400, 'captcha_expired')
  return payload.jar
}

// ─── KFintech calls ───────────────────────────────────────────────────────────────────────────────────────────────

/** KFintech's answer to the form is a short code or a small JSON; anything bigger isn't one we know. */
const MAX_ANSWER_BYTES = 16 * 1024

/** The body, or null if it's over `max` bytes (stops reading there: a huge or endless answer costs nothing). */
async function readCapped(res: Response, max: number): Promise<Uint8Array | null> {
  if (Number(res.headers.get('content-length') ?? 0) > max) {
    await res.body?.cancel()
    return null
  }
  const reader = res.body?.getReader()
  if (!reader) return new Uint8Array()
  const parts: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > max) {
      await reader.cancel()
      return null
    }
    parts.push(value)
  }
  const out = new Uint8Array(size)
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.byteLength
  }
  return out
}

class KfinUnavailable extends ApiError {
  constructor(readonly reason: string) {
    super(502, 'kfintech_unavailable')
  }
}

async function kfinFetch(url: string, init: RequestInit & { headers: Record<string, string> }): Promise<Response> {
  try {
    return await fetch(url, { ...init, redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS) })
  } catch (err) {
    throw new KfinUnavailable((err as Error).name === 'TimeoutError' ? 'timeout' : 'network')
  }
}

/** A fresh KFintech session and its CAPTCHA image (for the user to read). */
export async function startSession(): Promise<{ jar: Record<string, string>; image: Uint8Array; type: string }> {
  const page = await kfinFetch(KFIN_FORM_URL, {
    headers: { ...BASE_HEADERS, Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' },
  })
  await page.body?.cancel()
  if (page.status !== 200) throw new KfinUnavailable(`page_${page.status}`)
  let jar = mergeCookies({}, page)

  const cap = await kfinFetch(KFIN_CAPTCHA_URL, {
    headers: {
      ...BASE_HEADERS,
      Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
      Referer: KFIN_FORM_URL,
      'Sec-Fetch-Dest': 'image',
      'Sec-Fetch-Mode': 'no-cors',
      'Sec-Fetch-Site': 'same-origin',
      Cookie: cookieHeader(jar),
    },
  })
  const type = (cap.headers.get('content-type') ?? '').split(';', 1)[0]!.trim().toLowerCase()
  if (cap.status !== 200 || !/^image\/(jpeg|png|gif)$/.test(type)) {
    await cap.body?.cancel()
    throw new KfinUnavailable(`captcha_${cap.status}`)
  }
  const image = await readCapped(cap, MAX_CAPTCHA_BYTES)
  if (!image?.length) throw new KfinUnavailable('captcha_size')
  jar = mergeCookies(jar, cap) // the CAPTCHA answer lives in KFintech's server session, keyed by these cookies
  return { jar, image, type }
}

export type KfinRequest = { email: string; from: string; to: string; password: string; captcha: string }
export type KfinOutcome = 'sent' | 'captcha_wrong' | 'no_investments' | 'refused'

/** The form body KFintech's page posts for a Detailed statement over a specific period (field order as the page). */
export function formBody(r: KfinRequest, now = Date.now()): URLSearchParams {
  const today = todayIst(now)
  const [y, m] = [Number(today.slice(0, 4)), Number(today.slice(5, 7))]
  const fyStart = m >= 4 ? y : y - 1
  return new URLSearchParams([
    ['defaultExampleRadios', 'Details'],
    ['defaultExampleRadios1', 'SpecificYear'],
    ['Zerobalfolio', 'N'],
    // The page leaves the financial-year defaults in these hidden fields when "Specific period" is chosen.
    ['hiddenFromDate', `01/04/${fyStart}`],
    ['Fromdate', kfinDate(r.from)],
    ['hiddenToDate', kfinDate(today)],
    ['Todate', kfinDate(r.to)],
    ['EmailId', r.email],
    ['PAN', ''], // optional on KFintech's form ("Enter PAN (optional)"): we don't ask for it
    ['Password', r.password],
    ['confirmPwd', r.password],
    ['Captcha', r.captcha],
    ['hdnSessionEmail', ''],
  ])
}

/** Read KFintech's answer (the page's own success handler, line for line). */
export function readOutcome(text: string): KfinOutcome {
  const t = text.trim()
  if (t === '-3' || t === '"-3"') return 'captcha_wrong'
  if (t === '-100' || t === '"-100"') return 'no_investments'
  let data: unknown
  try {
    data = JSON.parse(t)
    if (typeof data === 'string') data = JSON.parse(data) // the page runs jQuery.parseJSON on a JSON string
  } catch {
    return 'refused'
  }
  const obj = data as { status?: unknown; Dtinformation?: { Error_Code?: unknown }[] }
  if (obj?.status === 'error') return 'refused'
  const code = String(obj?.Dtinformation?.[0]?.Error_Code ?? '')
  if (code === '0') return 'sent'
  if (code === '400') return 'captcha_wrong'
  return 'refused'
}

/** Submit the form in the user's KFintech session. */
export async function submitRequest(jar: Record<string, string>, r: KfinRequest, now = Date.now()): Promise<KfinOutcome> {
  const res = await kfinFetch(KFIN_FORM_URL, {
    method: 'POST',
    headers: {
      ...BASE_HEADERS,
      Accept: '*/*',
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      'X-Requested-With': 'XMLHttpRequest',
      Origin: KFIN_ORIGIN,
      Referer: KFIN_FORM_URL,
      'Sec-Fetch-Dest': 'empty',
      'Sec-Fetch-Mode': 'cors',
      'Sec-Fetch-Site': 'same-origin',
      Cookie: cookieHeader(jar),
    },
    body: formBody(r, now).toString(),
  })
  if (res.status !== 200) {
    await res.body?.cancel()
    throw new KfinUnavailable(`post_${res.status}`)
  }
  const body = await readCapped(res, MAX_ANSWER_BYTES)
  return body ? readOutcome(new TextDecoder().decode(body)) : 'refused'
}

export { KfinUnavailable }
