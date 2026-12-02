// M16 hardening (plan §11, §17 Phase 6): API rate limits, security headers on API answers, the fair-use usage
// endpoint, alerts (DLQ, D1 overloaded, engine 5xx) and the staging-only load-test routes. Synthetic data only.
import { env } from 'cloudflare:test'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { dlqSource, handleDlqBatch, isD1Overloaded, noteD1Error } from '../src/lib/alerts'
import { exportQuota, LIMITS, uploadQuota } from '../src/lib/limits'
import { takeQuota } from '../src/lib/quota'
import { API_SECURITY_HEADERS, withPageNonce } from '../src/lib/security-headers'
import { RATE_LIMIT_RETRY_S } from '../src/middleware/rate-limit'
import { call, callWith, sinkHeaders } from './helpers/auth'
import { addMember, count, newHousehold } from './helpers/tenant'

vi.setConfig({ testTimeout: 30_000 })
afterEach(() => vi.restoreAllMocks())

/** A Rate Limiting binding that allows `limit` calls per key, and records the keys it saw. */
function fakeLimiter(limit: number) {
  const seen = new Map<string, number>()
  return {
    seen,
    binding: {
      async limit({ key }: { key: string }) {
        const n = (seen.get(key) ?? 0) + 1
        seen.set(key, n)
        return { success: n <= limit }
      },
    } as unknown as RateLimit,
  }
}

describe('API rate limits (§11)', () => {
  it('per IP: past the limit every route answers 429 too_many_requests with Retry-After, counted by CF-Connecting-IP', async () => {
    const ip = fakeLimiter(3)
    const e = { ...env, RL_IP: ip.binding }
    for (let i = 0; i < 3; i++) expect((await callWith(e, '/api/config')).status).toBe(200)
    const res = await callWith(e, '/api/config')
    expect(res.status).toBe(429)
    expect(res.headers.get('Retry-After')).toBe(String(RATE_LIMIT_RETRY_S))
    expect(await res.json()).toEqual({ ok: false, code: 'too_many_requests', retry_after: RATE_LIMIT_RETRY_S })
    // Another address is counted on its own; so is a route that doesn't exist.
    expect((await callWith(e, '/api/config', { headers: { 'cf-connecting-ip': '192.0.2.9' } })).status).toBe(200)
    expect((await callWith(e, '/api/nope')).status).toBe(429)
    expect([...ip.seen.keys()].sort()).toEqual(['192.0.2.9', '203.0.113.7'])
  })

  it('per IP: not applied with the email-sink key (the staging load test) or without CF-Connecting-IP (local dev)', async () => {
    const ip = fakeLimiter(0)
    const e = { ...env, RL_IP: ip.binding }
    expect((await callWith(e, '/api/config', { headers: sinkHeaders() })).status).toBe(200)
    expect((await callWith(e, '/api/config', { headers: { 'x-email-sink-key': 'wrong-key-0123456789abcdef0123456789' } })).status).toBe(429)
    expect(ip.seen.size).toBe(1)
  })

  it('per user: signed-in routes stop at the limit for that user only; public routes are not counted per user', async () => {
    const a = await newHousehold('rl-a')
    const b = await newHousehold('rl-b')
    const user = fakeLimiter(2)
    const e = { ...env, RL_USER: user.binding }
    expect((await callWith(e, '/api/usage', { jar: a.jar })).status).toBe(200)
    expect((await callWith(e, '/api/me', { jar: a.jar })).status).toBe(200)
    const res = await callWith(e, '/api/usage', { jar: a.jar })
    expect([res.status, (await res.json<{ code: string }>()).code]).toEqual([429, 'too_many_requests'])
    expect((await callWith(e, '/api/usage', { jar: b.jar })).status).toBe(200)
    expect((await callWith(e, '/api/config', { jar: a.jar })).status).toBe(200)
    expect([...user.seen.keys()].sort()).toEqual([a.userId, b.userId].sort())
  })
})

describe('security headers on API answers', () => {
  it('JSON, errors, 404s and redirects all carry them; a route that set its own keeps it', async () => {
    for (const path of ['/api/config', '/api/me', '/api/nope']) {
      const res = await call(path)
      expect([path, Object.keys(API_SECURITY_HEADERS).map((k) => res.headers.get(k))]).toEqual([path, Object.values(API_SECURITY_HEADERS)])
    }
    const landing = await call('/landing')
    expect(landing.status).toBe(301)
    expect(landing.headers.get('X-Frame-Options')).toBeNull() // "/" and /landing are pages: _headers covers them
  })
})

describe('page CSP nonce (Bot Fight Mode, M16)', () => {
  it('every page gets a fresh nonce in script-src; other files and pages without a CSP pass through', () => {
    const csp = "default-src 'self'; script-src 'self' 'sha256-abc=' https://challenges.cloudflare.com; style-src 'self'"
    const page = () => new Response('<!doctype html>', { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': csp } })
    const a = withPageNonce(page()).headers.get('Content-Security-Policy')!
    const b = withPageNonce(page()).headers.get('Content-Security-Policy')!
    expect(a).toMatch(/^default-src 'self'; script-src 'nonce-[A-Za-z0-9+/]{22}==' 'self' 'sha256-abc=' https:\/\/challenges\.cloudflare\.com; style-src 'self'$/)
    expect(a).not.toBe(b)
    const js = new Response('x', { headers: { 'Content-Type': 'text/javascript', 'Content-Security-Policy': csp } })
    expect(withPageNonce(js).headers.get('Content-Security-Policy')).toBe(csp)
    const bare = new Response('<!doctype html>', { headers: { 'Content-Type': 'text/html' } })
    expect(withPageNonce(bare).headers.get('Content-Security-Policy')).toBeNull()
  })
})

describe('GET /api/usage (§11)', () => {
  it('shows the limits and what this account used, for this household only', async () => {
    const h = await newHousehold('use')
    const other = await newHousehold('use-o')
    await addMember(h, 'ABCPU1234F', 'Test One')
    await takeQuota(env, uploadQuota(h.userId))
    await takeQuota(env, uploadQuota(h.userId))
    await takeQuota(env, [exportQuota(h.userId)])
    await takeQuota(env, uploadQuota(other.userId))
    const res = await call('/api/usage', { jar: h.jar })
    expect(res.status).toBe(200)
    expect(res.headers.get('Cache-Control')).toBe('no-store')
    expect(await res.json()).toEqual({
      uploads_today: { used: 2, limit: LIMITS.uploadsPerDay },
      uploads_month: { used: 2, limit: LIMITS.uploadsPerMonth },
      failed_uploads_hour: { used: 0, limit: LIMITS.failedParsesPerHour },
      exports_today: { used: 1, limit: LIMITS.exportsPerDay },
      members: { used: 1, limit: LIMITS.membersPerHousehold },
      open_uploads: { used: 0, limit: LIMITS.openJobsPerHousehold },
      manual_assets: { used: 0, limit: LIMITS.assetsPerHousehold },
      statements_per_member: LIMITS.statementsPerMember,
      upload_mb: 10,
    })
    expect((await call('/api/usage')).status).toBe(401)
  })
})

describe('alerts', () => {
  const alerts = (spy: { mock: { calls: unknown[][] } }) =>
    spy.mock.calls.map((c) => c[0]).filter((x): x is object => typeof x === 'object' && x !== null && 'alert' in x)

  it('the DLQ consumer acks every message and raises one alert per source queue, with counts only', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    const bodies = [{ job_id: 'j1' }, { job_id: 'j2' }, { household_id: 'h' }, { kind: 'login', to: 'x@sink.pocketfolio.test' }, { type: 'stocks' }, 'junk']
    const msgs = bodies.map((body) => ({ body, ack: vi.fn<() => void>(), retry: vi.fn<() => void>() }))
    await handleDlqBatch({ queue: 'pf-dlq', messages: msgs } as unknown as MessageBatch<unknown>, env)
    for (const m of msgs) expect(m.ack).toHaveBeenCalledOnce()
    expect(alerts(errors)).toEqual([
      { alert: 'dlq', source: 'parse', count: 2 },
      { alert: 'dlq', source: 'rebuild', count: 1 },
      { alert: 'dlq', source: 'email', count: 1 },
      { alert: 'dlq', source: 'market', count: 1 },
      { alert: 'dlq', source: 'unknown', count: 1 },
    ])
    expect(JSON.stringify(errors.mock.calls)).not.toContain('sink.pocketfolio.test') // no address in the log
    expect(dlqSource(null)).toBe('unknown')
  })

  it('D1 "overloaded" is recognised and alerted with where it happened; other errors are not', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    const overloaded = new Error('D1_ERROR: D1 DB is overloaded. Too many requests queued.')
    expect(isD1Overloaded(overloaded)).toBe(true)
    expect(isD1Overloaded(new Error('D1_ERROR: no such table: x'))).toBe(false)
    expect(isD1Overloaded(new Error('the engine is overloaded'))).toBe(false)
    await noteD1Error(env, overloaded, 'parse')
    await noteD1Error(env, new Error('D1_ERROR: UNIQUE constraint failed'), 'parse')
    expect(alerts(errors)).toEqual([{ alert: 'd1_overloaded', where: 'parse' }])
  })

  it('an API route that hits D1 "overloaded" answers 500 internal and raises the alert', async () => {
    const h = await newHousehold('ovl')
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    const db = new Proxy(env.DB, {
      get(target, prop) {
        if (prop === 'batch') return () => Promise.reject(new Error('D1_ERROR: D1 DB is overloaded. Too many requests queued.'))
        const v = Reflect.get(target, prop)
        return typeof v === 'function' ? v.bind(target) : v
      },
    })
    const res = await callWith({ ...env, DB: db }, '/api/usage', { jar: h.jar })
    expect([res.status, (await res.json<{ code: string }>()).code]).toEqual([500, 'internal'])
    expect(alerts(errors)).toEqual([{ alert: 'd1_overloaded', where: 'api' }])
  })
})

describe('staging-only load-test routes (/api/test/load/*)', () => {
  it('are 404 without the email-sink key', async () => {
    for (const [path, method] of [['/api/test/load/stats', 'GET'], ['/api/test/load/prebuild', 'POST'], ['/api/test/load/purge', 'POST']] as const) {
      expect([path, (await call(path, { method })).status]).toEqual([path, 404])
    }
  })

  it('stats counts synthetic households only; purge deletes synthetic accounts and everything in them', async () => {
    const h = await newHousehold('lt')
    await addMember(h, 'ABCPL1234F', 'Load Test')
    const stats = await (await call('/api/test/load/stats', { headers: sinkHeaders() })).json<{ users: number; pool: unknown; jobs: object }>()
    expect(stats.users).toBeGreaterThanOrEqual(1)
    expect(stats.pool).toMatchObject({ fast: expect.any(Object), batch: expect.any(Object) })
    let left = Infinity
    while (left > 0) {
      const r = await (await call('/api/test/load/purge', { body: { limit: 50 }, headers: sinkHeaders() })).json<{ left: number }>()
      left = r.left
    }
    expect(await count("SELECT COUNT(*) AS n FROM user WHERE email LIKE '%@sink.pocketfolio.test'")).toBe(0)
    expect(await count('SELECT COUNT(*) AS n FROM household WHERE id = ?1', h.householdId)).toBe(0)
    expect(await count('SELECT COUNT(*) AS n FROM member WHERE household_id = ?1', h.householdId)).toBe(0)
  })
})
