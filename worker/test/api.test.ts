// HTTP surface that doesn't need a running container. The engine round trip is checked under `wrangler dev`.
import { env } from 'cloudflare:test'
import { exports } from 'cloudflare:workers'
import { describe, expect, it } from 'vitest'

const api = (path: string, headers: Record<string, string> = {}) => exports.default.fetch(`https://pocketfolio.test${path}`, { headers })
const HEALTH_KEY = env.HEALTH_CHECK_KEY as string

describe('/api', () => {
  it('unknown API routes are JSON 404s, not the SPA', async () => {
    const res = await api('/api/nope')
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ ok: false, code: 'not_found' })
  })

  it('anonymous /api/health is shallow: no EnginePool lease, no container (audit F-04)', async () => {
    const pool = env.ENGINE_POOL.getByName('pool')
    const before = await pool.status()
    for (let i = 0; i < 5; i++) {
      const res = await api('/api/health')
      expect(res.status).toBe(200)
      expect(await res.json()).toEqual({ ok: true })
    }
    expect(await pool.status()).toEqual(before)
  })

  it('/api/health/deep is a 404 without the right x-health-key', async () => {
    for (const key of [undefined, '', 'wrong', `${HEALTH_KEY}x`]) {
      const res = await api('/api/health/deep', key === undefined ? {} : { 'x-health-key': key })
      expect(res.status).toBe(404)
    }
  })

  it('/api/health/deep answers 503 busy with Retry-After when every EngineFast slot is leased', async () => {
    const pool = env.ENGINE_POOL.getByName('pool')
    for (let i = 0; i < 3; i++) expect((await pool.acquire({ cls: 'fast' })).ok).toBe(true)
    const res = await api('/api/health/deep', { 'x-health-key': HEALTH_KEY })
    expect(res.status).toBe(503)
    // The upload ETA: at least the default queue drain plus a re-ask (M16), (0 + 1) / 6 + 5 → 6 s
    expect(res.headers.get('Retry-After')).toBe('6')
    expect(await res.json()).toEqual({ ok: false, code: 'busy', eta_s: 6 })
  })
})
