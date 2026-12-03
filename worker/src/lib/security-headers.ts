// Security headers on the Worker's own responses (M16, plan §17 Phase 6). Pages and files get theirs from
// web/dist/_headers (written by web/scripts/prerender.mjs), which also covers the pages the Worker serves through
// env.ASSETS. An API answer is never a page: it may not run, embed or frame anything.
export const API_SECURITY_HEADERS: Record<string, string> = {
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains', // every subdomain is HTTPS-only (security audit)
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
}

/**
 * A page from web/dist with a fresh nonce in its CSP's script-src. The CSP itself comes from web/dist/_headers
 * (written by web/scripts/prerender.mjs; inline scripts by hash). Cloudflare's Bot Fight Mode injects an inline
 * "JavaScript Detections" script that differs on every response and copies the response's CSP nonce onto it
 * (owner, 2026-12-02: keep Bot Fight Mode on). Anything that isn't HTML, or has no CSP, passes through as it is.
 */
export function withPageNonce(res: Response): Response {
  const csp = res.headers.get('Content-Security-Policy')
  if (!csp || !(res.headers.get('Content-Type') ?? '').includes('text/html')) return res
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  const nonce = btoa(String.fromCharCode(...bytes))
  const out = new Response(res.body, res)
  out.headers.set('Content-Security-Policy', csp.replace(/(^|;\s*)script-src /, `$1script-src 'nonce-${nonce}' `))
  return out
}

/** A copy of `res` with the API headers added (a header the route set itself wins). */
export function withApiHeaders(res: Response): Response {
  const out = new Response(res.body, res) // platform responses (redirects) have immutable headers
  for (const [k, v] of Object.entries(API_SECURITY_HEADERS)) if (!out.headers.has(k)) out.headers.set(k, v)
  return out
}
