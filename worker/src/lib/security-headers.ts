// Security headers on the Worker's own responses (M16, plan §17 Phase 6). Pages and files get theirs from
// web/dist/_headers (written by web/scripts/prerender.mjs), which also covers the pages the Worker serves through
// env.ASSETS. An API answer is never a page: it may not run, embed or frame anything.
export const API_SECURITY_HEADERS: Record<string, string> = {
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  'Strict-Transport-Security': 'max-age=31536000',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
}

/** A copy of `res` with the API headers added (a header the route set itself wins). */
export function withApiHeaders(res: Response): Response {
  const out = new Response(res.body, res) // platform responses (redirects) have immutable headers
  for (const [k, v] of Object.entries(API_SECURITY_HEADERS)) if (!out.headers.has(k)) out.headers.set(k, v)
  return out
}
