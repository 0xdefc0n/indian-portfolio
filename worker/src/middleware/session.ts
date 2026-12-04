// Session middleware (plan §7.1). With the cookie cache warm this makes no D1 query: the user, the session, its
// householdId and its consentVersion all come from the signed session_data cookie. When the cache is stale Better
// Auth reads D1 once and re-issues the cookie, so its Set-Cookie headers are passed on to the response.
//
// Consent gating (plan §12, M14): every signed-in route needs the current notice accepted (403 consent_required)
// unless it passes `consent: false`: /me, /consent, and the two rights that need no consent (export, delete account).
import type { Context } from 'hono'
import { createMiddleware } from 'hono/factory'
import { createAuth } from '../auth'
import { consentFromDb, NOTICE_VERSION } from '../lib/consent'
import { userRateLimit } from './rate-limit'
import type { AppBindings } from '../types'

/**
 * Security audit F-14: signed-in routes answer only the app's own pages. A request another site started (a link, a
 * form, a script) is refused before the session is read, so SameSite=Lax cookies are no longer the only CSRF control.
 * Browsers send Sec-Fetch-Site on every request (same-origin from the app; none when the user types the URL); Origin,
 * when present, must be the app's own. Scripts without either header (the staging smoke tests) are unaffected.
 */
export function crossSiteRequest(c: Context<AppBindings>): boolean {
  const site = c.req.header('sec-fetch-site')
  if (site && site !== 'same-origin' && site !== 'none') return true
  const origin = c.req.header('origin')
  if (!origin) return false
  // The Vite dev server proxies /api to wrangler dev: trusted only when the app itself is local (as in auth.ts).
  const allowed = c.env.APP_URL.startsWith('https://') ? [c.env.APP_URL] : [c.env.APP_URL, 'http://localhost:5173']
  return !allowed.includes(origin)
}

/** The header the SPA sends on every API call. A cross-site navigation can't add a header (security audit F-14). */
export const FETCH_HEADER = 'x-pf-fetch'
export const fromAppFetch = (c: Context<AppBindings>) => c.req.header(FETCH_HEADER) === '1'

/**
 * `navigable: false` for GET routes with side effects (export, QR-code lookup): they also need the SPA's fetch header,
 * so even a browser that sends no Sec-Fetch-Site can't be made to call them by a link from another site.
 */
export const requireSession = (opts: { fresh?: boolean; consent?: boolean; navigable?: boolean } = {}) =>
  createMiddleware<AppBindings>(async (c, next) => {
    if (crossSiteRequest(c) || (opts.navigable === false && !fromAppFetch(c))) return c.json({ ok: false, code: 'cross_site' }, 403)
    const { headers, response } = await createAuth(c.env).api.getSession({
      headers: c.req.raw.headers,
      query: opts.fresh ? { disableCookieCache: true } : undefined, // sensitive routes always check D1
      returnHeaders: true,
    })
    const session = response?.session as { householdId?: string | null; consentVersion?: string | null; createdAt?: Date | string } | undefined
    const householdId = session?.householdId
    const passCookies = () => {
      for (const v of headers.getSetCookie()) c.header('Set-Cookie', v, { append: true })
    }
    if (!response || !householdId) {
      passCookies()
      return c.json({ ok: false, code: 'unauthorized' }, 401)
    }
    await userRateLimit(c.env, response.user.id) // §11: 120 requests per 60 s per user
    c.set('user', response.user)
    c.set('householdId', householdId)
    c.set('sessionId', response.session.id)
    c.set('sessionCreatedAt', new Date(session?.createdAt ?? 0).getTime())
    const consented = session?.consentVersion === NOTICE_VERSION || (opts.consent !== false && (await consentFromDb(c.env.DB, response.user.id, response.session.id)))
    c.set('consentOk', consented)
    if (opts.consent !== false && !consented) {
      passCookies()
      return c.json({ ok: false, code: 'consent_required' }, 403)
    }
    await next()
    // A route that ended the session (account deletion) has cleared the cookies itself; don't re-issue them.
    if (c.get('sessionEnded')) return
    for (const v of headers.getSetCookie()) c.res.headers.append('Set-Cookie', v)
  })
