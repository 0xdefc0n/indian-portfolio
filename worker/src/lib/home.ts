// What "/" serves (plan §21.2, M25a). A visitor with a session cookie gets the app shell, which opens the dashboard;
// anyone else gets the prerendered landing page (web/src/pages/landing.tsx, M25b).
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

/**
 * The service worker precaches the app shell as /index.html and answers every app navigation with it. Static assets
 * redirect /index.html to "/", which is the landing page for anyone without a session, and the service worker
 * installs before sign-in: so it stored the landing page as the shell, and /settings, /members… hydrated landing
 * markup (React #418, found by the M16 E2E check). /index.html is always the app shell.
 */
export const SHELL_PATH = '/index.html'
export const serveShell = (req: Request, env: Env) => env.ASSETS.fetch(new Request(new URL('/', req.url), req))

/** /landing itself is never a page of its own: one URL for the landing page. */
export const landingRedirect = (req: Request) => Response.redirect(new URL('/', req.url).href, 301)
