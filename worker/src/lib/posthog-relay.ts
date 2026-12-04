// Product analytics relay (PostHog, owner 2026-12-04). The web app (web/src/lib/analytics.ts) sends PostHog's
// requests to /relay/* on our own domain and this forwards them, so the page's CSP stays 'self' and ad blockers that
// block PostHog's hosts don't hide whole visits.
//
// Only what PostHog needs crosses: the method, path, query, body and content headers. Never the session cookie or any
// other header, and never the visitor's IP: PostHog sees Cloudflare's address (the web app turns GeoIP off for that
// reason; Cloudflare Web Analytics already counts countries). Nothing PostHog sends back sets a cookie here.
//
// Off unless POSTHOG_REGION is set ("eu" or "us", the PostHog Cloud region of the project): /relay/* is then a 404.

export const RELAY_PREFIX = '/relay/'

/** Larger than any batch posthog-js sends (it splits session recordings into ~1 MB requests). */
export const RELAY_MAX_BODY = 5 * 1024 * 1024

const PASS_REQUEST = ['content-type', 'content-encoding', 'accept']
const PASS_RESPONSE = ['content-type', 'cache-control']

/** The PostHog URL for a /relay/… request: static files and the project's settings come from the assets host. */
export function relayTarget(url: URL, region: 'eu' | 'us'): URL {
  const rest = url.pathname.slice(RELAY_PREFIX.length - 1) // keeps the leading "/"
  const assets = rest.startsWith('/static/') || rest.startsWith('/array/')
  return new URL(`https://${region}${assets ? '-assets' : ''}.i.posthog.com${rest}${url.search}`)
}

export async function relayToPostHog(req: Request, env: Env): Promise<Response> {
  const setting: string | undefined = env.POSTHOG_REGION // wrangler.jsonc env.production; unset elsewhere
  const region = setting === 'eu' || setting === 'us' ? setting : null
  if (!region) return new Response('not found', { status: 404 })
  if (req.method !== 'GET' && req.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'GET, POST' } })
  let body: Uint8Array | undefined
  if (req.method === 'POST') {
    if (Number(req.headers.get('content-length')) > RELAY_MAX_BODY) return new Response(null, { status: 413 })
    body = (await readCapped(req, RELAY_MAX_BODY)) ?? undefined // HTTP/2 needn't send a length: count as it arrives
    if (!body) return new Response(null, { status: 413 })
  }

  const headers = new Headers()
  for (const h of PASS_REQUEST) {
    const v = req.headers.get(h)
    if (v) headers.set(h, v)
  }
  let res: Response
  try {
    res = await fetch(relayTarget(new URL(req.url), region), {
      method: req.method,
      headers,
      body,
      redirect: 'manual',
    })
  } catch {
    return new Response(null, { status: 502 }) // analytics is best-effort: posthog-js retries later
  }
  const out = new Headers({ 'X-Content-Type-Options': 'nosniff' })
  for (const h of PASS_RESPONSE) {
    const v = res.headers.get(h)
    if (v) out.set(h, v)
  }
  return new Response(res.body, { status: res.status, headers: out })
}

/** The request body, or null once it passes `max` bytes (stops reading there). */
async function readCapped(req: Request, max: number): Promise<Uint8Array | null> {
  if (!req.body) return new Uint8Array()
  const reader = req.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > max) {
      await reader.cancel()
      return null
    }
    chunks.push(value)
  }
  const out = new Uint8Array(size)
  let at = 0
  for (const c of chunks) {
    out.set(c, at)
    at += c.byteLength
  }
  return out
}
