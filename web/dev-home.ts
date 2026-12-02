// "/" in `vite` (dev) and `vite preview`, decided the way the Worker decides it (worker/src/lib/home.ts, M25b): a
// request with Better Auth's session cookie gets the app shell; anyone else gets the landing page. Without this, the
// dev server always serves the app shell on "/", which sends a signed-out visitor to /login.
//   - dev: the app shell with #root marked data-page="/", so root.tsx renders the landing page (no prerender in dev).
//   - preview: the prerendered dist/landing.html, as in production.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import type { Connect, Plugin } from 'vite'

// Same pattern as worker/src/lib/home.ts SESSION_COOKIE (not imported: the Worker's file needs its own types).
const SESSION_COOKIE = /(?:^|;\s*)(?:__Secure-)?better-auth\.session_token=[^;\s]/

const isSignedOutHome = (req: Connect.IncomingMessage) =>
  req.method === 'GET' && /^\/(?:\?.*)?$/.test(req.url ?? '') && !SESSION_COOKIE.test(req.headers.cookie ?? '')

export function devHome({ root }: { root: string }): Plugin {
  return {
    name: 'pocketfolio-dev-home',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!isSignedOutHome(req)) return next()
        try {
          const shell = await server.transformIndexHtml(req.url!, readFileSync(path.join(root, 'index.html'), 'utf8'))
          res.setHeader('Content-Type', 'text/html; charset=utf-8')
          res.setHeader('Vary', 'Cookie')
          res.end(shell.replace('<div id="root"></div>', '<div id="root" data-page="/"></div>'))
        } catch (e) {
          next(e)
        }
      })
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!isSignedOutHome(req)) return next()
        try {
          res.setHeader('Content-Type', 'text/html; charset=utf-8')
          res.setHeader('Vary', 'Cookie')
          res.end(readFileSync(path.join(root, 'dist', 'landing.html')))
        } catch {
          next() // no landing page built: the app shell, as the Worker does
        }
      })
    },
  }
}
