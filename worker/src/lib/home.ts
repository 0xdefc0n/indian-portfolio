// What "/" serves (plan §21.2, M25a). A visitor with a session cookie gets the app shell, which opens the dashboard;
// anyone else gets the prerendered landing page (built in M25b; until then the app shell, which sends them to /login).
// Decided in the Worker, not by a client redirect: no flash of the landing page for signed-in users, no extra API
// call for visitors, and no D1 read either (only the cookie's presence is checked; an expired one gets the app shell,
// whose 401 handler goes to /login).

/** The prerendered landing page's asset (web/dist/landing.html). Only reachable through "/". */
export const LANDING_PATH = '/landing'

// Better Auth's session cookie; the `__Secure-` prefix is used on https (auth.ts `useSecureCookies`).
const SESSION_COOKIE = /(?:^|;\s*)(?:__Secure-)?better-auth\.session_token=[^;\s]/

export const hasSessionCookie = (cookie: string | null) => !!cookie && SESSION_COOKIE.test(cookie)

export async function serveHome(req: Request, env: Env): Promise<Response> {
  const asset = (path: string) => env.ASSETS.fetch(new Request(new URL(path, req.url), req))
  let res = hasSessionCookie(req.headers.get('cookie')) ? await asset('/') : await asset(LANDING_PATH)
  if (res.status === 404) res = await asset('/') // no landing page built yet
  const out = new Response(res.body, res)
  out.headers.append('Vary', 'Cookie') // the same URL serves two documents
  return out
}

/** /landing itself is never a page of its own: one URL for the landing page. */
export const landingRedirect = (req: Request) => Response.redirect(new URL('/', req.url).href, 301)
