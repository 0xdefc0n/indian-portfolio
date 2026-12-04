// The PostHog relay (lib/posthog-relay.ts): off without POSTHOG_REGION, and when on it forwards only the body and the
// content headers, never the session cookie or the visitor's IP, and never lets PostHog set a cookie.
import { env } from 'cloudflare:test'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RELAY_MAX_BODY, relayTarget } from '../src/lib/posthog-relay'
import { callWith } from './helpers/auth'

const withRegion = (region?: string) => ({ ...env, POSTHOG_REGION: region }) as typeof env

afterEach(() => vi.restoreAllMocks())

describe('relayTarget', () => {
  it.each([
    ['/relay/e/?ip=0&ver=1', 'eu', 'https://eu.i.posthog.com/e/?ip=0&ver=1'],
    ['/relay/s/', 'eu', 'https://eu.i.posthog.com/s/'],
    ['/relay/array/phc_x/config', 'eu', 'https://eu-assets.i.posthog.com/array/phc_x/config'],
    ['/relay/static/recorder.js?v=1', 'us', 'https://us-assets.i.posthog.com/static/recorder.js?v=1'],
  ] as const)('%s (%s) → %s', (path, region, expected) => {
    expect(relayTarget(new URL(`https://pocketfolio.in${path}`), region).href).toBe(expected)
  })
})

describe('/relay/*', () => {
  it('is a 404 without POSTHOG_REGION, and never calls out', async () => {
    const spy = vi.spyOn(globalThis, 'fetch')
    for (const region of [undefined, '', 'mars']) {
      const res = await callWith(withRegion(region), '/relay/e/', { body: { event: 'x' } })
      expect(res.status).toBe(404)
    }
    expect(spy).not.toHaveBeenCalled()
  })

  it('forwards the body and content headers only: no cookie, no IP; drops Set-Cookie', async () => {
    const seen: Request[] = []
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      seen.push(new Request(input as RequestInfo, init))
      return new Response('{"status":1}', {
        headers: { 'content-type': 'application/json', 'set-cookie': 'ph=1', 'access-control-allow-origin': '*' },
      })
    })
    const res = await callWith(withRegion('eu'), '/relay/e/?ver=1', {
      body: { event: '$pageview' },
      headers: { cookie: '__Secure-better-auth.session_token=secret', 'x-forwarded-for': '198.51.100.9', 'user-agent': 'UA' },
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ status: 1 })
    expect(res.headers.get('set-cookie')).toBeNull()
    expect(res.headers.get('access-control-allow-origin')).toBeNull()
    expect(seen).toHaveLength(1)
    const out = seen[0]!
    expect(out.url).toBe('https://eu.i.posthog.com/e/?ver=1')
    expect(out.method).toBe('POST')
    expect(await out.json()).toEqual({ event: '$pageview' })
    expect([...out.headers.keys()].sort()).toEqual(['content-type'])
  })

  it('refuses other methods and oversized bodies (declared or not) before calling out', async () => {
    const spy = vi.spyOn(globalThis, 'fetch')
    expect((await callWith(withRegion('eu'), '/relay/e/', { method: 'PUT', body: {} })).status).toBe(405)
    const declared = await callWith(withRegion('eu'), '/relay/e/', { body: {}, headers: { 'content-length': String(RELAY_MAX_BODY + 1) } })
    expect(declared.status).toBe(413)
    const undeclared = await callWith(withRegion('eu'), '/relay/e/', { body: 'x'.repeat(RELAY_MAX_BODY) }) // JSON quotes: 2 bytes over
    expect(undeclared.status).toBe(413)
    expect(spy).not.toHaveBeenCalled()
  })

  it('answers 502 when PostHog is unreachable', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('down'))
    expect((await callWith(withRegion('eu'), '/relay/e/', { body: {} })).status).toBe(502)
  })
})
