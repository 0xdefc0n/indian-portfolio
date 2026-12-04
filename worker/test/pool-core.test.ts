// EnginePool unit tests (plan §16 "EnginePool"): fill-first, lease expiry, one job per slot, busy + ETA.
import { describe, expect, it } from 'vitest'
import { type AcquireResult, BROKEN_COOLDOWN_MS, ENGINE_CLASSES, OWNER_MAX, PoolCore, WAITER_TTL_MS, WARM_MS, emptyPoolState } from '../src/pool-core'

function pool(caps = { fast: 3, batch: 2 }) {
  let n = 0
  return new PoolCore(emptyPoolState(), caps, () => `lease-${++n}`)
}

function leased(r: AcquireResult) {
  if (!r.ok) throw new Error(`expected a lease, got ${r.code}`)
  return r
}

function busy(r: AcquireResult) {
  if (r.ok) throw new Error(`expected busy, got ${r.name}`)
  if (r.code !== 'busy') throw new Error(`expected busy, got ${r.code}`)
  return r
}

const T0 = 1_000_000

describe('fill-first routing', () => {
  it('light sequential traffic only ever uses slot 0', () => {
    const p = pool()
    for (let i = 0; i < 20; i++) {
      const now = T0 + i * 5_000
      const l = leased(p.acquire({ cls: 'fast' }, now))
      expect(l.name).toBe('EngineFast-0')
      expect(p.release(l.lease_id, { duration_ms: 1200, ok: true }, now + 1200)).toBe(true)
    }
    expect(p.state.fast.slots).toHaveLength(1)
  })

  it('a burst fills the lowest-numbered slots in order', () => {
    const p = pool()
    expect(leased(p.acquire({ cls: 'fast' }, T0)).name).toBe('EngineFast-0')
    expect(leased(p.acquire({ cls: 'fast' }, T0)).name).toBe('EngineFast-1')
    expect(leased(p.acquire({ cls: 'fast' }, T0)).name).toBe('EngineFast-2')
  })

  it('prefers a warm free slot over a lower-numbered cold one', () => {
    const p = pool()
    const a = leased(p.acquire({ cls: 'fast' }, T0)) // slot 0
    const b = leased(p.acquire({ cls: 'fast' }, T0)) // slot 1
    p.release(a.lease_id, { duration_ms: 1000, ok: true }, T0 + 1000)
    // slot 0 goes cold; slot 1 is used again later and stays warm
    p.release(b.lease_id, { duration_ms: 1000, ok: true }, T0 + WARM_MS)
    const c = leased(p.acquire({ cls: 'fast' }, T0 + WARM_MS + 10_000))
    expect(c.name).toBe('EngineFast-1')
    expect(c.warm).toBe(true)
  })

  it('falls back to the lowest free slot when none is warm', () => {
    const p = pool()
    const a = leased(p.acquire({ cls: 'fast' }, T0))
    const b = leased(p.acquire({ cls: 'fast' }, T0))
    p.release(b.lease_id, { duration_ms: 1, ok: true }, T0 + 1)
    p.release(a.lease_id, { duration_ms: 1, ok: true }, T0 + 1)
    const c = leased(p.acquire({ cls: 'fast' }, T0 + 10 * WARM_MS))
    expect(c.name).toBe('EngineFast-0')
    expect(c.warm).toBe(false)
  })

  it('keeps the classes apart', () => {
    const p = pool()
    expect(leased(p.acquire({ cls: 'fast' }, T0)).name).toBe('EngineFast-0')
    expect(leased(p.acquire({ cls: 'batch' }, T0)).name).toBe('EngineBatch-0')
  })
})

describe('one job per slot', () => {
  it('never hands out a leased slot, and is busy at the cap', () => {
    const p = pool({ fast: 3, batch: 2 })
    const names = [0, 1, 2].map(() => leased(p.acquire({ cls: 'fast' }, T0)).name)
    expect(new Set(names).size).toBe(3)
    busy(p.acquire({ cls: 'fast' }, T0 + 1))
    expect(p.status('fast', T0 + 1)).toMatchObject({ cap: 3, busy: 3 })
  })

  it('a released slot is reusable at once', () => {
    const p = pool({ fast: 1, batch: 1 })
    const a = leased(p.acquire({ cls: 'fast' }, T0))
    busy(p.acquire({ cls: 'fast' }, T0 + 1))
    p.release(a.lease_id, { duration_ms: 500, ok: true }, T0 + 500)
    expect(leased(p.acquire({ cls: 'fast' }, T0 + 501)).name).toBe('EngineFast-0')
  })

  it('a cap of 0 is always busy (forces the queued path)', () => {
    const p = pool({ fast: 0, batch: 0 })
    expect(busy(p.acquire({ cls: 'fast' }, T0)).code).toBe('busy')
  })

  it('releasing twice, or an unknown lease, is a no-op', () => {
    const p = pool()
    const a = leased(p.acquire({ cls: 'fast' }, T0))
    expect(p.release(a.lease_id, { duration_ms: 1, ok: true }, T0 + 1)).toBe(true)
    expect(p.release(a.lease_id, { duration_ms: 1, ok: true }, T0 + 2)).toBe(false)
    expect(p.release('nope', { duration_ms: 1, ok: true }, T0 + 2)).toBe(false)
  })
})

describe('broken slots cool down (M17)', () => {
  it('a slot whose engine failed is skipped, even though fill-first would pick it and it was just used', () => {
    const p = pool({ fast: 3, batch: 3 })
    const a = leased(p.acquire({ cls: 'batch' }, T0))
    expect(a.name).toBe('EngineBatch-0')
    p.release(a.lease_id, { duration_ms: 100_000, ok: false, broken: true }, T0 + 100_000)
    expect(leased(p.acquire({ cls: 'batch' }, T0 + 100_001)).name).toBe('EngineBatch-1')
  })

  it('is used only when no other slot is free, and again normally after the cooldown', () => {
    const p = pool({ fast: 2, batch: 2 })
    const a = leased(p.acquire({ cls: 'batch' }, T0))
    p.release(a.lease_id, { duration_ms: 1, ok: false, broken: true }, T0 + 1)
    const b = leased(p.acquire({ cls: 'batch' }, T0 + 2))
    expect(b.name).toBe('EngineBatch-1')
    // Slot 1 busy: the cooling slot 0 is the only free one, so it gets one more try rather than a refusal.
    expect(leased(p.acquire({ cls: 'batch' }, T0 + 3)).name).toBe('EngineBatch-0')
    const q = pool({ fast: 2, batch: 2 })
    const c = leased(q.acquire({ cls: 'batch' }, T0))
    q.release(c.lease_id, { duration_ms: 1, ok: false, broken: true }, T0 + 1)
    expect(leased(q.acquire({ cls: 'batch' }, T0 + 1 + BROKEN_COOLDOWN_MS)).name).toBe('EngineBatch-0')
  })

  it('a job that failed on its data (the engine answered) does not cool the slot down', () => {
    const p = pool({ fast: 2, batch: 2 })
    const a = leased(p.acquire({ cls: 'fast' }, T0))
    p.release(a.lease_id, { duration_ms: 1_000, ok: false }, T0 + 1_000)
    expect(leased(p.acquire({ cls: 'fast' }, T0 + 1_001)).name).toBe('EngineFast-0')
  })

  it('a success on a cooling slot clears the cooldown', () => {
    const p = pool({ fast: 1, batch: 1 })
    const a = leased(p.acquire({ cls: 'batch' }, T0))
    p.release(a.lease_id, { duration_ms: 1, ok: false, broken: true }, T0 + 1)
    const b = leased(p.acquire({ cls: 'batch' }, T0 + 2)) // the only slot
    p.release(b.lease_id, { duration_ms: 1, ok: true }, T0 + 3)
    const q = pool({ fast: 1, batch: 2 })
    // Same check with a second slot free: after a success, slot 0 is warm and preferred again.
    const c = leased(q.acquire({ cls: 'batch' }, T0))
    q.release(c.lease_id, { duration_ms: 1, ok: false, broken: true }, T0 + 1)
    const d = leased(q.acquire({ cls: 'batch' }, T0 + 2))
    const e = leased(q.acquire({ cls: 'batch' }, T0 + 2))
    expect([d.name, e.name]).toEqual(['EngineBatch-1', 'EngineBatch-0'])
    q.release(e.lease_id, { duration_ms: 1, ok: true }, T0 + 3)
    q.release(d.lease_id, { duration_ms: 1, ok: true }, T0 + 3)
    expect(leased(q.acquire({ cls: 'batch' }, T0 + 4)).name).toBe('EngineBatch-0')
    expect(b.name).toBe('EngineBatch-0')
  })
})

describe('lease expiry', () => {
  it('frees a slot whose caller crashed, after the class lease time', () => {
    const p = pool({ fast: 1, batch: 1 })
    const crashed = leased(p.acquire({ cls: 'fast' }, T0))
    const leaseMs = ENGINE_CLASSES.fast.leaseMs
    expect(crashed.expires_at).toBe(T0 + leaseMs)
    busy(p.acquire({ cls: 'fast' }, T0 + leaseMs - 1))
    const next = leased(p.acquire({ cls: 'fast' }, T0 + leaseMs))
    expect(next.name).toBe('EngineFast-0')
    // the crashed caller's late release can't free the new holder's lease
    expect(p.release(crashed.lease_id, { duration_ms: 1, ok: true }, T0 + leaseMs + 1)).toBe(false)
    busy(p.acquire({ cls: 'fast' }, T0 + leaseMs + 2))
  })

  it('build leases last longer than parse leases', () => {
    expect(ENGINE_CLASSES.batch.leaseMs).toBeGreaterThan(ENGINE_CLASSES.fast.leaseMs)
    const p = pool()
    expect(leased(p.acquire({ cls: 'batch' }, T0)).expires_at).toBe(T0 + 120_000)
  })
})

describe('busy, queue position and ETA', () => {
  it('before any job has run: the default job time, or for uploads the default queue drain plus a re-ask', () => {
    const p = pool({ fast: 1, batch: 1 })
    leased(p.acquire({ cls: 'fast' }, T0))
    leased(p.acquire({ cls: 'batch' }, T0))
    const b = busy(p.acquire({ cls: 'fast' }, T0))
    // slots: one 2 s round; drain: (0 + 1) / 6 per s + 5 s re-ask = 5.2 → 6 (M16: queued uploads wait for re-asks)
    expect(b).toMatchObject({ code: 'busy', queued_ahead: 0, eta_s: 6, eta_measured: false })
    expect(b.ticket).toBeUndefined()
    expect(busy(p.acquire({ cls: 'batch' }, T0)).eta_s).toBe(5) // rebuilds: the slots only (5 s default)
  })

  it('waiters get increasing tickets and positions; the ETA grows by whole rounds', () => {
    const p = pool({ fast: 1, batch: 2 })
    leased(p.acquire({ cls: 'batch' }, T0))
    leased(p.acquire({ cls: 'batch' }, T0))
    const w = [0, 1, 2, 3].map(() => busy(p.acquire({ cls: 'batch', wait: true }, T0)))
    expect(w.map((x) => x.ticket)).toEqual([1, 2, 3, 4])
    expect(w.map((x) => x.queued_ahead)).toEqual([0, 1, 2, 3])
    // 2 slots, 5 s average: positions 0–1 wait one round, 2–3 two rounds
    expect(w.map((x) => x.eta_s)).toEqual([5, 5, 10, 10])
    // a non-waiting caller sees everyone queued
    expect(busy(p.acquire({ cls: 'batch' }, T0)).queued_ahead).toBe(4)
  })

  it('a waiter keeps its place when it asks again, and leaves the queue when it gets a slot', () => {
    const p = pool({ fast: 1, batch: 1 })
    const holder = leased(p.acquire({ cls: 'fast' }, T0))
    const first = busy(p.acquire({ cls: 'fast', wait: true }, T0))
    const second = busy(p.acquire({ cls: 'fast', wait: true }, T0))
    expect(busy(p.acquire({ cls: 'fast', wait: true, ticket: second.ticket }, T0 + 1000)).queued_ahead).toBe(1)
    p.release(holder.lease_id, { duration_ms: 1000, ok: true }, T0 + 1000)
    leased(p.acquire({ cls: 'fast', wait: true, ticket: first.ticket }, T0 + 1001))
    expect(p.status('fast', T0 + 1001).waiting).toBe(1)
  })

  it('forgets waiters that stop asking', () => {
    const p = pool({ fast: 1, batch: 1 })
    leased(p.acquire({ cls: 'fast' }, T0))
    busy(p.acquire({ cls: 'fast', wait: true }, T0))
    expect(p.status('fast', T0 + WAITER_TTL_MS - 1).waiting).toBe(1)
    expect(p.status('fast', T0 + WAITER_TTL_MS).waiting).toBe(0)
  })

  it('ETA follows the moving average of successful jobs only', () => {
    const p = pool({ fast: 1, batch: 1 })
    let t = T0
    for (const ms of [10_000, 10_000, 10_000]) {
      const l = leased(p.acquire({ cls: 'fast' }, t))
      t += ms
      p.release(l.lease_id, { duration_ms: ms, ok: true }, t)
    }
    const failed = leased(p.acquire({ cls: 'fast' }, t))
    p.release(failed.lease_id, { duration_ms: 1, ok: false }, t + 1)
    const probe = leased(p.acquire({ cls: 'fast' }, t + 2))
    p.release(probe.lease_id, { duration_ms: 1, ok: true, record: false }, t + 3)
    expect(p.status('fast', t + 3).avg_ms).toBe(10_000)
    leased(p.acquire({ cls: 'fast' }, t + 4))
    expect(busy(p.acquire({ cls: 'fast' }, t + 4)).eta_s).toBe(10)
  })
})

describe('ETA from the measured queue drain (M16)', () => {
  it('when queued jobs have been getting slots slower than the slots allow, the ETA follows that rate plus a re-ask', () => {
    // Queued jobs got a slot every 250 ms (4 a second).
    const q = pool({ fast: 1, batch: 1 })
    let holder = leased(q.acquire({ cls: 'fast' }, T0))
    const waiters = Array.from({ length: 30 }, () => busy(q.acquire({ cls: 'fast', wait: true }, T0)))
    for (let i = 0; i < 10; i++) {
      const t = T0 + (i + 1) * 250
      q.release(holder.lease_id, { duration_ms: 2000, ok: true }, t)
      holder = leased(q.acquire({ cls: 'fast', wait: true, ticket: waiters[i]!.ticket }, t))
    }
    const now = T0 + 11 * 250
    // 20 still ahead of a new waiter: from the slots, 21 rounds × 2 s = 42 s; from the drain, 21 / 4 per s + 5 = 10.25.
    // One slot is the slow side here, so the slot formula wins.
    expect(busy(q.acquire({ cls: 'fast', wait: true }, now)).eta_s).toBe(42)

    // Many slots (the M16 staging case): the slot formula says 2 s, the measured drain says far longer.
    const m = pool({ fast: 60, batch: 1 })
    const hold = Array.from({ length: 60 }, () => leased(m.acquire({ cls: 'fast' }, T0)))
    const queued = Array.from({ length: 40 }, () => busy(m.acquire({ cls: 'fast', wait: true }, T0)))
    for (let i = 0; i < 10; i++) {
      const t = T0 + (i + 1) * 250
      m.release(hold[i]!.lease_id, { duration_ms: 2000, ok: true }, t)
      leased(m.acquire({ cls: 'fast', wait: true, ticket: queued[i]!.ticket }, t))
    }
    const late = busy(m.acquire({ cls: 'fast', wait: true }, now))
    expect(late.queued_ahead).toBe(30)
    // drain: 9 intervals over 2.25 s = 4 per second → (30 + 1) / 4 + 5 = 12.75 → 13 s (the slots alone said 2 s)
    expect(late).toMatchObject({ eta_s: 13, eta_measured: true })
    // Two minutes without a queued job getting a slot: the old rate no longer counts, the default does:
    // (30 + 1) / 6 + 5 = 10.2 → 11.
    expect(m.positions('fast', [late.ticket!], now + 2 * 60_000 + 1)[0]!.eta_s).toBe(11)
  })

  it('only recent samples count: an earlier burst does not drag the rate down', () => {
    const m = pool({ fast: 60, batch: 1 })
    const hold = Array.from({ length: 60 }, () => leased(m.acquire({ cls: 'fast' }, T0)))
    const queued = Array.from({ length: 40 }, () => busy(m.acquire({ cls: 'fast', wait: true }, T0)))
    // 5 queued jobs got slots 4 minutes ago (older than the 2-minute window, while waiters live 5), then 5 just now
    const late = T0 + 4 * 60_000
    for (let i = 0; i < 10; i++) {
      const t = i < 5 ? T0 + (i + 1) * 250 : late + (i - 4) * 250
      m.release(hold[i]!.lease_id, { duration_ms: 2000, ok: true }, t)
      leased(m.acquire({ cls: 'fast', wait: true, ticket: queued[i]!.ticket }, t))
    }
    // Only the 5 recent samples: 4 intervals over 1 s = 4 per s. 30 ahead → (30 + 1) / 4 + 5 = 12.75 → 13 s
    // (all 10 samples would give 9 / 240 s = 0.04 per s, an ETA of over 13 minutes).
    expect(m.positions('fast', [queued[39]!.ticket!], late + 1500)[0]).toMatchObject({ queued_ahead: 29, eta_s: 13 })
  })
})

describe('queued jobs keep their place (M8)', () => {
  it('a ticket asked again after the waiter TTL is re-registered at the same number, not sent to the back', () => {
    const p = pool({ fast: 1, batch: 1 })
    leased(p.acquire({ cls: 'fast' }, T0))
    const first = busy(p.acquire({ cls: 'fast', wait: true }, T0))
    leased(p.acquire({ cls: 'fast' }, T0 + WAITER_TTL_MS)) // the first lease expired; someone else holds the slot now
    busy(p.acquire({ cls: 'fast', wait: true }, T0 + WAITER_TTL_MS)) // a later job
    const back = busy(p.acquire({ cls: 'fast', wait: true, ticket: first.ticket }, T0 + WAITER_TTL_MS + 1))
    expect(back).toMatchObject({ ticket: first.ticket, queued_ahead: 0 })
    // A ticket the pool never issued gets a new one.
    expect(busy(p.acquire({ cls: 'fast', wait: true, ticket: 999 }, T0 + WAITER_TTL_MS + 2)).ticket).toBe(3)
  })

  it('positions() reports where tickets stand without renewing them', () => {
    const p = pool({ fast: 1, batch: 1 })
    leased(p.acquire({ cls: 'batch' }, T0))
    const a = busy(p.acquire({ cls: 'batch', wait: true }, T0))
    const b = busy(p.acquire({ cls: 'batch', wait: true }, T0))
    expect(p.positions('batch', [a.ticket!, b.ticket!], T0 + 1)).toEqual([
      { ticket: a.ticket, queued_ahead: 0, eta_s: 5, eta_measured: false },
      { ticket: b.ticket, queued_ahead: 1, eta_s: 10, eta_measured: false },
    ])
    p.forget('batch', a.ticket!)
    expect(p.positions('batch', [b.ticket!], T0 + 2)[0]!.queued_ahead).toBe(0)
    expect(p.status('batch', T0 + WAITER_TTL_MS + 1).waiting).toBe(0) // positions() didn't renew b
  })
})

describe('parked-PDF cap (§11)', () => {
  const capped = () => {
    let n = 0
    return new PoolCore(emptyPoolState(), { fast: 1, batch: 1 }, () => `lease-${++n}`, { objects: 0, bytes: 0 }, { objects: 2, bytes: 1000 })
  }

  it('a busy answer with `park` takes the counter; at the cap the answer is `full`, with no ticket and nothing counted', () => {
    const p = capped()
    leased(p.acquire({ cls: 'fast', wait: true, park: 100 }, T0)) // a free slot: nothing is parked
    expect(p.parked).toEqual({ objects: 0, bytes: 0 })
    busy(p.acquire({ cls: 'fast', wait: true, park: 100 }, T0))
    busy(p.acquire({ cls: 'fast', wait: true, park: 100 }, T0))
    expect(p.parked).toEqual({ objects: 2, bytes: 200 })
    expect(p.acquire({ cls: 'fast', wait: true, park: 100 }, T0)).toEqual({ ok: false, code: 'full', retry_after: 60 })
    expect(p.status('fast', T0).waiting).toBe(2)
    p.unpark(100)
    expect(p.parked).toEqual({ objects: 1, bytes: 100 })
    // The byte cap counts too.
    expect(p.acquire({ cls: 'fast', wait: true, park: 901 }, T0)).toMatchObject({ code: 'full' })
    busy(p.acquire({ cls: 'fast', wait: true, park: 900 }, T0))
  })

  it('unpark never goes below zero, and setParked (the tmp-sweep recount) replaces the counts', () => {
    const p = capped()
    p.unpark(50)
    expect(p.parked).toEqual({ objects: 0, bytes: 0 })
    p.setParked(7, 7000)
    expect(p.parked).toEqual({ objects: 7, bytes: 7000 })
  })
})

describe('per-household share (security audit NV-04)', () => {
  it(`one household holds at most OWNER_MAX.fast (${OWNER_MAX.fast}) fast slots; others still get theirs`, () => {
    const p = pool({ fast: 10, batch: 2 })
    const mine = Array.from({ length: OWNER_MAX.fast }, () => leased(p.acquire({ cls: 'fast', owner: 'hh-a' }, T0)))
    const extra = busy(p.acquire({ cls: 'fast', owner: 'hh-a', wait: true }, T0))
    expect(extra.ticket).toBeGreaterThan(0) // queued, like a full pool
    expect(leased(p.acquire({ cls: 'fast', owner: 'hh-b' }, T0)).ok).toBe(true)
    expect(leased(p.acquire({ cls: 'fast' }, T0)).ok).toBe(true) // no owner given: not limited
    // One of its slots frees: the household gets the next one.
    expect(p.release(mine[0]!.lease_id, { duration_ms: 1000, ok: true }, T0 + 1000)).toBe(true)
    expect(leased(p.acquire({ cls: 'fast', owner: 'hh-a', wait: true, ticket: extra.ticket }, T0 + 1000)).ok).toBe(true)
  })

  it("an expired lease no longer counts toward the household's share", () => {
    const p = pool({ fast: 10, batch: 2 })
    for (let i = 0; i < OWNER_MAX.fast; i++) leased(p.acquire({ cls: 'fast', owner: 'hh-a' }, T0))
    busy(p.acquire({ cls: 'fast', owner: 'hh-a' }, T0))
    expect(leased(p.acquire({ cls: 'fast', owner: 'hh-a' }, T0 + ENGINE_CLASSES.fast.leaseMs + 1)).ok).toBe(true)
  })
})
