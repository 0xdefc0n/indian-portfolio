// /api/fire (plan §21.3, M27): the FIRE calculator's saved plan. Sealed with the household key (no plaintext in D1,
// can't be moved to another household), isolated per household, in the export, gone with the account. Synthetic.
import { env } from 'cloudflare:test'
import { exports } from 'cloudflare:workers'
import { describe, expect, it } from 'vitest'
import { FIRE_PLAN_MAX_BYTES } from '../src/lib/fire-plan'
import { call, request } from './helpers/auth'
import { count, newHousehold } from './helpers/tenant'

const doc = { v: 1, inputs: { age: 35, fiAge: 50, untilAge: 90, expenses: 75_000, goals: [{ name: 'Synthetic school fees', age: 45, amount: 1_000_000, inflation: 0.1 }] }, overrides: { sip: null } }

describe('/api/fire', () => {
  it('needs a session', async () => {
    expect((await call('/api/fire')).status).toBe(401)
    expect((await call('/api/fire', { method: 'PUT', body: doc })).status).toBe(401)
  })

  it('saves, reads back, replaces and deletes one plan per household', async () => {
    const h = await newHousehold('f')
    expect(await (await call('/api/fire', { jar: h.jar })).json()).toEqual({ plan: null, updated_at: null })
    const put = await call('/api/fire', { jar: h.jar, method: 'PUT', body: doc })
    expect(put.status).toBe(200)
    expect(await (await call('/api/fire', { jar: h.jar })).json()).toEqual({ plan: doc, updated_at: expect.any(Number) })
    const next = { ...doc, inputs: { ...doc.inputs, fiAge: 48 } }
    await call('/api/fire', { jar: h.jar, method: 'PUT', body: next })
    expect(((await (await call('/api/fire', { jar: h.jar })).json()) as { plan: unknown }).plan).toEqual(next)
    expect(await count('SELECT COUNT(*) AS n FROM fire_plan WHERE household_id = ?1', h.householdId)).toBe(1)
    expect(await (await call('/api/fire', { jar: h.jar, method: 'DELETE' })).json()).toEqual({ ok: true, removed: true })
    expect(await (await call('/api/fire', { jar: h.jar, method: 'DELETE' })).json()).toEqual({ ok: true, removed: false })
    expect(await (await call('/api/fire', { jar: h.jar })).json()).toEqual({ plan: null, updated_at: null })
  })

  it('is sealed: no plaintext in D1, and a row moved to another household does not open', async () => {
    const a = await newHousehold('f')
    const b = await newHousehold('f')
    await call('/api/fire', { jar: a.jar, method: 'PUT', body: doc })
    const row = await env.DB.prepare('SELECT plan_enc FROM fire_plan WHERE household_id = ?1').bind(a.householdId).first<{ plan_enc: ArrayBuffer }>()
    const raw = new TextDecoder().decode(new Uint8Array(row!.plan_enc))
    expect(raw).not.toContain('Synthetic school fees')
    expect(raw).not.toContain('expenses')
    // b can't see a's plan, and a's sealed bytes put under b don't open (the AAD names the household)
    expect(await (await call('/api/fire', { jar: b.jar })).json()).toEqual({ plan: null, updated_at: null })
    await env.DB.prepare('INSERT INTO fire_plan (household_id, plan_enc, updated_at) VALUES (?1, ?2, 0)').bind(b.householdId, row!.plan_enc).run()
    expect((await call('/api/fire', { jar: b.jar })).status).toBe(500)
    await env.DB.prepare('DELETE FROM fire_plan WHERE household_id = ?1').bind(b.householdId).run()
  })

  it('refuses bad and oversized bodies', async () => {
    const h = await newHousehold('f')
    for (const body of [[], 'x', { inputs: {} }, { v: 2 }]) {
      const res = await call('/api/fire', { jar: h.jar, method: 'PUT', body })
      expect(res.status).toBe(400)
    }
    const bad = await exports.default.fetch(new Request(request('/api/fire', { jar: h.jar, method: 'PUT', body: {} }), { body: '{not json' }))
    expect(bad.status).toBe(400)
    const big = await call('/api/fire', { jar: h.jar, method: 'PUT', body: { v: 1, pad: 'x'.repeat(FIRE_PLAN_MAX_BYTES) } })
    expect(big.status).toBe(413)
    expect(await count('SELECT COUNT(*) AS n FROM fire_plan WHERE household_id = ?1', h.householdId)).toBe(0)
  })

  it('is in the export, and goes with the account', async () => {
    const h = await newHousehold('f')
    await call('/api/fire', { jar: h.jar, method: 'PUT', body: doc })
    const data = (await (await call('/api/account/export', { jar: h.jar })).json()) as { fire_plan: unknown }
    expect(data.fire_plan).toEqual({ plan: doc, updated_at: expect.any(String) })
    expect((await call('/api/account', { jar: h.jar, method: 'DELETE', body: { confirm: 'DELETE' } })).status).toBe(200)
    expect(await count('SELECT COUNT(*) AS n FROM fire_plan WHERE household_id = ?1', h.householdId)).toBe(0)
  })
})
