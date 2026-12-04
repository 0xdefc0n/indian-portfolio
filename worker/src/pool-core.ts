// EnginePool slot logic (plan §14), kept pure so it can be unit-tested with an injected clock.
// The Durable Object in engine-pool.ts owns one PoolState, persists it after each call, and is single-threaded,
// so slot counts here are exact.

export type EngineClass = 'fast' | 'batch'

export const ENGINE_CLASSES: Record<
  EngineClass,
  { prefix: 'EngineFast' | 'EngineBatch'; leaseMs: number; defaultAvgMs: number }
> = {
  // parse: ~1.2 s CDSL on 1 vCPU (§3.3); a lease outlives any parse, so a crashed caller frees the slot in 90 s.
  fast: { prefix: 'EngineFast', leaseMs: 90_000, defaultAvgMs: 2_000 },
  // build on 1/4 vCPU: slower, nobody waits for it.
  batch: { prefix: 'EngineBatch', leaseMs: 120_000, defaultAvgMs: 5_000 },
}

/** A slot used this recently still has a running container (inactivity timeout, src/engine.ts). */
export const WARM_MS = 60_000
/** A waiter that hasn't asked again in this long is forgotten (its consumer died or gave up). */
export const WAITER_TTL_MS = 5 * 60_000
/** Weight of the newest job in the moving average of job time. */
export const AVG_ALPHA = 0.2
/** The ETA's drain rate comes from the last this-many queued callers that got a slot, if the newest is this recent. */
export const DRAIN_SAMPLES = 50
export const DRAIN_FRESH_MS = 2 * 60_000
/** A queued job only learns a slot is free when its message comes back (lib/jobs.ts waitDelay: 5 s at least). */
export const REASK_S = 5
/**
 * Queued jobs per second before any have been measured: the start of a burst. M16 staging, pf-parse with batches of
 * 10 in parallel: 366 queued jobs drained at ~6.6/s. The measured rate replaces it as soon as there is one.
 */
export const DEFAULT_DRAIN_PER_S = 6
/**
 * How long a slot whose engine failed is avoided. M17: one production container stayed "running" but dead for over
 * 15 minutes while the other slots started fine, and fill-first kept choosing it.
 */
export const BROKEN_COOLDOWN_MS = 10 * 60_000

export interface Lease {
  id: string
  expiresAt: number
  /** The household the lease is for, when the caller said (security audit NV-04). */
  owner?: string
}

/**
 * Slots one household may hold at once in each class (security audit NV-04): one account can't take every EngineFast
 * slot with cheap parses. Its next upload queues (or is told to try again), as when the pool is full. Batch builds
 * are one per household already (lib/snapshot.ts).
 */
export const OWNER_MAX: Record<EngineClass, number> = { fast: 3, batch: 60 }

export interface SlotState {
  lease: Lease | null
  /** Last time a job started or ended on this slot (ms), 0 if never. */
  lastUsed: number
  /**
   * Until when this slot is avoided (ms): its engine didn't start, didn't answer, or timed out (M17). Picked only when
   * no other slot is free.
   */
  brokenUntil?: number
}

export interface ClassState {
  slots: SlotState[]
  avgMs: number
  jobs: number
  /** Last waiter ticket issued (the queue `seq` counter). */
  seq: number
  /** Live waiters: ticket → expiry (ms). */
  waiters: Record<string, number>
  /** When the last queued (ticketed) callers got a slot, oldest first (M16: the ETA's measured drain rate). */
  drained?: number[]
}

export type PoolState = Record<EngineClass, ClassState>

/** Parked PDFs in R2 tmp/, all users (§11). Counted here so the cap check is exact; tmp-sweep recounts from D1. */
export interface ParkedState {
  objects: number
  bytes: number
}

export interface ParkedCaps {
  objects: number
  bytes: number
}

/** Default global cap on parked PDFs (§11): 50,000 objects (TMP_MAX_OBJECTS) or 5 GB. */
export const TMP_MAX_BYTES = 5 * 1024 ** 3
/** Retry-After for an upload refused because the parked-PDF cap is reached. */
export const PARKED_FULL_RETRY_S = 60

export type AcquireResult =
  | { ok: true; lease_id: string; name: string; expires_at: number; warm: boolean }
  | { ok: false; code: 'busy'; queued_ahead: number; eta_s: number; eta_measured: boolean; ticket?: number }
  | { ok: false; code: 'full'; retry_after: number }

export interface AcquireOptions {
  cls: EngineClass
  /** The caller will wait for a slot: give it a place in the queue (a ticket) if all slots are busy. */
  wait?: boolean
  /**
   * A ticket from an earlier busy answer, to keep the caller's place. A queued job asks again every few seconds to
   * minutes and keeps its ticket in D1 (parse_job.seq), so an expired ticket is re-registered at the same number.
   */
  ticket?: number
  /** The household asking: at most OWNER_MAX[cls] of its leases at once (security audit NV-04). */
  owner?: string
  /**
   * With `wait`: the caller will park a PDF of this many bytes if no slot is free. The parked-PDF counter is taken
   * with the ticket, or the answer is `full` (no ticket, nothing counted) when the global cap is reached.
   */
  park?: number
}

export interface Position {
  ticket: number
  queued_ahead: number
  eta_s: number
  /**
   * False while no queued job has had a slot in the last 2 minutes (the start of a burst): `eta_s` is then a guess
   * that new uploads can overtake, and the app shows the position without a time (owner, 2026-12-02, M16).
   */
  eta_measured: boolean
}

export interface ReleaseInfo {
  duration_ms: number
  ok: boolean
  /** false for probes such as /api/health, which shouldn't move the job-time average. */
  record?: boolean
  /** The engine itself failed (no start, no answer, timeout), not the job: the slot cools down for BROKEN_COOLDOWN_MS. */
  broken?: boolean
}

export interface ClassStatus {
  cap: number
  busy: number
  warm: number
  waiting: number
  avg_ms: number
}

export interface PoolStatus {
  fast: ClassStatus
  batch: ClassStatus
  parked: ParkedState
}

export function emptyClassState(cls: EngineClass): ClassState {
  return { slots: [], avgMs: ENGINE_CLASSES[cls].defaultAvgMs, jobs: 0, seq: 0, waiters: {} }
}

export function emptyPoolState(): PoolState {
  return { fast: emptyClassState('fast'), batch: emptyClassState('batch') }
}

export function slotName(cls: EngineClass, index: number): string {
  return `${ENGINE_CLASSES[cls].prefix}-${index}`
}

export class PoolCore {
  constructor(
    readonly state: PoolState,
    private readonly caps: Record<EngineClass, number>,
    private readonly newId: () => string = () => crypto.randomUUID(),
    readonly parked: ParkedState = { objects: 0, bytes: 0 },
    private readonly parkedCaps: ParkedCaps = { objects: 50_000, bytes: TMP_MAX_BYTES },
  ) {}

  acquire(opts: AcquireOptions, now: number): AcquireResult {
    const { cls } = opts
    const st = this.state[cls]
    this.expire(st, now)

    const atCap = opts.owner !== undefined && st.slots.slice(0, this.caps[cls]).filter((s) => s.lease?.owner === opts.owner).length >= OWNER_MAX[cls]
    const index = atCap ? null : this.pickFree(cls, now)
    if (index !== null) {
      const slot = this.slot(st, index)
      const warm = isWarm(slot, now)
      const lease: Lease = { id: this.newId(), expiresAt: now + ENGINE_CLASSES[cls].leaseMs, ...(opts.owner ? { owner: opts.owner } : {}) }
      slot.lease = lease
      slot.lastUsed = now
      if (opts.ticket !== undefined) {
        delete st.waiters[String(opts.ticket)]
        st.drained = [...(st.drained ?? []), now].slice(-DRAIN_SAMPLES)
      }
      return { ok: true, lease_id: lease.id, name: slotName(cls, index), expires_at: lease.expiresAt, warm }
    }

    if (opts.wait && opts.park !== undefined) {
      const bytes = Math.max(0, Math.trunc(opts.park))
      if (this.parked.objects + 1 > this.parkedCaps.objects || this.parked.bytes + bytes > this.parkedCaps.bytes) {
        return { ok: false, code: 'full', retry_after: PARKED_FULL_RETRY_S }
      }
      this.parked.objects++
      this.parked.bytes += bytes
    }

    let ticket: number | undefined
    if (opts.wait) {
      const known = opts.ticket !== undefined && Number.isSafeInteger(opts.ticket) && opts.ticket > 0 && opts.ticket <= st.seq
      ticket = known ? opts.ticket! : ++st.seq
      st.waiters[String(ticket)] = now + WAITER_TTL_MS
    }
    const ahead = this.ahead(st, ticket)
    return { ok: false, code: 'busy', queued_ahead: ahead, ...this.eta(cls, ahead, now), ...(ticket ? { ticket } : {}) }
  }

  /** Where these tickets stand now (for GET /api/jobs). Read-only: it doesn't renew or register a waiter. */
  positions(cls: EngineClass, tickets: number[], now: number): Position[] {
    const st = this.state[cls]
    this.expire(st, now)
    return tickets.map((ticket) => {
      const ahead = this.ahead(st, ticket)
      return { ticket, queued_ahead: ahead, ...this.eta(cls, ahead, now) }
    })
  }

  /** A waiter that won't ask again (its job was cancelled, finished or failed to park). */
  forget(cls: EngineClass, ticket: number): void {
    delete this.state[cls].waiters[String(ticket)]
  }

  /** A parked PDF was deleted (parsed, failed, cancelled, expired, or it never got stored). */
  unpark(bytes: number): void {
    this.parked.objects = Math.max(0, this.parked.objects - 1)
    this.parked.bytes = Math.max(0, this.parked.bytes - Math.max(0, Math.trunc(bytes)))
  }

  /** tmp-sweep's recount from D1: corrects drift from callers that died between parking and unparking. */
  setParked(objects: number, bytes: number): void {
    this.parked.objects = Math.max(0, Math.trunc(objects))
    this.parked.bytes = Math.max(0, Math.trunc(bytes))
  }

  private ahead(st: ClassState, ticket: number | undefined): number {
    return Object.keys(st.waiters).filter((t) => ticket === undefined || Number(t) < ticket).length
  }

  /** Frees the slot holding this lease. Returns false if the lease is unknown or already expired. */
  release(leaseId: string, info: ReleaseInfo, now: number): boolean {
    for (const cls of Object.keys(this.state) as EngineClass[]) {
      const st = this.state[cls]
      const slot = st.slots.find((s) => s.lease?.id === leaseId)
      if (!slot) continue
      slot.lease = null
      if (info.broken) {
        slot.brokenUntil = now + BROKEN_COOLDOWN_MS
        slot.lastUsed = 0 // not warm: fill-first must not prefer it
      } else {
        slot.lastUsed = now
        if (info.ok) delete slot.brokenUntil
      }
      if (info.ok && info.record !== false && info.duration_ms > 0) {
        st.avgMs = st.jobs === 0 ? info.duration_ms : st.avgMs * (1 - AVG_ALPHA) + info.duration_ms * AVG_ALPHA
        st.jobs++
      }
      return true
    }
    return false
  }

  status(cls: EngineClass, now: number): ClassStatus {
    const st = this.state[cls]
    this.expire(st, now)
    const live = st.slots.slice(0, this.caps[cls])
    return {
      cap: this.caps[cls],
      busy: live.filter((s) => s.lease).length,
      warm: live.filter((s) => isWarm(s, now)).length,
      waiting: Object.keys(st.waiters).length,
      avg_ms: Math.round(st.avgMs),
    }
  }

  /**
   * Seconds until a caller with `ahead` waiters in front of it gets a slot. From the slots: every slot is busy, so it
   * waits for `ahead / cap` full rounds plus the current one. But queued jobs only get slots as fast as their queue
   * messages come back, which can be far slower (M16 load test: the queue drained at ~4/s with 60 slots free, and
   * this formula alone was 13–40× too short). So when queued callers have been getting slots recently, the ETA is at
   * least `ahead` at that measured rate, plus one re-ask.
   */
  private eta(cls: EngineClass, ahead: number, now: number): { eta_s: number; eta_measured: boolean } {
    const st = this.state[cls]
    const cap = Math.max(this.caps[cls], 1)
    const rounds = Math.floor(ahead / cap) + 1
    const fromSlots = (rounds * st.avgMs) / 1000
    // Only samples from the last DRAIN_FRESH_MS: an older burst's would make the rate look far slower than it is
    // (M16: samples 20 minutes apart gave a rate of 0.04/s and ETAs ~100× too long).
    const d = (st.drained ?? []).filter((t) => now - t < DRAIN_FRESH_MS)
    // Only the parse queue (fast) is drained by waiting jobs; rebuilds' ETA isn't shown to anyone.
    const measured = d.length >= 5
    let perSecond = cls === 'fast' ? DEFAULT_DRAIN_PER_S : 0
    if (measured) perSecond = (d.length - 1) / Math.max(1, (d.at(-1)! - d[0]!) / 1000)
    const fromDrain = perSecond > 0 ? (ahead + 1) / perSecond + REASK_S : 0
    return { eta_s: Math.max(1, Math.ceil(Math.max(fromSlots, fromDrain))), eta_measured: measured }
  }

  /** Lowest-numbered free slot that is still warm, else the lowest-numbered free slot ("fill first"). */
  private pickFree(cls: EngineClass, now: number): number | null {
    const st = this.state[cls]
    const cap = this.caps[cls]
    let firstFree: number | null = null
    let firstBroken: number | null = null
    for (let i = 0; i < cap; i++) {
      const slot = st.slots[i]
      if (slot?.lease) continue
      if (slot?.brokenUntil && slot.brokenUntil > now) {
        firstBroken ??= i
        continue
      }
      if (slot && isWarm(slot, now)) return i
      firstFree ??= i
    }
    // A cooling slot only when nothing else is free: one more try beats refusing the job.
    return firstFree ?? firstBroken
  }

  private slot(st: ClassState, index: number): SlotState {
    while (st.slots.length <= index) st.slots.push({ lease: null, lastUsed: 0 })
    return st.slots[index]!
  }

  private expire(st: ClassState, now: number): void {
    for (const slot of st.slots) {
      if (slot.lease && slot.lease.expiresAt <= now) slot.lease = null
    }
    for (const [ticket, expiresAt] of Object.entries(st.waiters)) {
      if (expiresAt <= now) delete st.waiters[ticket]
    }
  }
}

function isWarm(slot: SlotState, now: number): boolean {
  return slot.lastUsed > 0 && now - slot.lastUsed < WARM_MS
}

export function parseCap(value: string | undefined, fallback: number): number {
  const n = Number.parseInt(value ?? '', 10)
  return Number.isFinite(n) && n >= 0 ? n : fallback
}
