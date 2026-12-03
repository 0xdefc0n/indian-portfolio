// The one way routes and jobs reach the engine: lease a slot from EnginePool, call that slot, release it.
import type { AcquireOptions, AcquireResult, EngineClass } from '../pool-core'
import { decodeWant } from '../market/stocks'
import { raiseAlert } from './alerts'

export type Busy = { ok: false; code: 'busy'; queued_ahead: number; eta_s: number; eta_measured?: boolean; ticket?: number }
export type Full = { ok: false; code: 'full'; retry_after: number }
export type Leased<T> = { ok: true; slot: string; value: T }
/** A held engine slot (from acquireEngine). Pass it to parseOnLease or releaseLease exactly once. */
export type EngineLease = Extract<AcquireResult, { ok: true }> & { cls: EngineClass; started: number }

export function enginePool(env: Env) {
  return env.ENGINE_POOL.getByName('pool')
}

export function engineNamespace(env: Env, cls: EngineClass) {
  return cls === 'fast' ? env.ENGINE_FAST : env.ENGINE_BATCH
}

/**
 * Runs `fn` against a leased engine slot. Returns `busy` (with the queue position and ETA) when no slot is free;
 * the caller decides whether to queue or answer 503. The lease is always released, also when `fn` throws.
 */
export async function withEngine<T>(
  env: Env,
  opts: AcquireOptions & { record?: boolean },
  fn: (engine: Fetcher) => Promise<T>,
): Promise<Leased<T> | Busy> {
  const pool = enginePool(env)
  const lease = await pool.acquire({ cls: opts.cls, wait: opts.wait, ticket: opts.ticket })
  if (!lease.ok) return lease.code === 'busy' ? lease : { ok: false, code: 'busy', queued_ahead: 0, eta_s: lease.retry_after }
  const started = Date.now()
  let ok = false
  try {
    const value = await fn(engineNamespace(env, opts.cls).getByName(lease.name))
    ok = true
    return { ok: true, slot: lease.name, value }
  } finally {
    // fn only calls the engine, so a throw means the engine didn't start or answer.
    await pool.release(lease.lease_id, { duration_ms: Date.now() - started, ok, record: opts.record, broken: !ok })
  }
}

// ─── /parse (plan §10.1 C5) ──────────────────────────────────────────────────────────────────────────────────────

/** Engine /parse timeout (§10.1). A large CAMS statement on standard-2 is expected to take ≤ 10 s. */
export const PARSE_TIMEOUT_MS = 60_000
/**
 * The engine restarts its process every 200 requests (engine/entrypoint.sh): a refused connection is retried, waiting
 * 1, 2, 3, 4, 5 s (15 s in all). M16 load test: on a `basic` EngineBatch (1/4 vCPU) re-importing the parsers took
 * longer than the 3 × 1 s used before, so about 1 build in 800 failed once (engine_5xx) and waited for a queue retry.
 */
const CONNECT_RETRIES = 5
const CONNECT_RETRY_MS = 1_000
const retryWait = (attempt: number) => scheduler.wait(CONNECT_RETRY_MS * (attempt + 1))

export type ParsedStatement = Record<string, unknown> & {
  pan?: string | null
  holder_name?: string | null
  period_from?: string | null
  period_to?: string | null
  valuation_date?: string | null
  holdings?: Array<Record<string, unknown>>
  warnings?: unknown[]
}
export type EngineParse =
  | { ok: true; kind: 'CDSL' | 'RTA' | 'TRADEBOOK' | 'HOLDINGS'; source: string; pan: string | null; statement: ParsedStatement; version: string }
  | { ok: false; code: string }

/** kind BROKER (M34): a holdings statement or tradebook; `password` is then a JSON list of candidates. */
export type ParseRequest = { bytes: Uint8Array<ArrayBuffer>; password: string; kind: 'CDSL' | 'RTA' | 'TRADEBOOK' | 'BROKER' }

/** base64url of the UTF-8 password, the X-Pdf-Password header format (engine/engine/server.py). */
export function passwordHeader(password: string): string {
  let bin = ''
  for (const b of new TextEncoder().encode(password)) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/**
 * Ask EnginePool for a slot. `busy` (with a ticket when `wait`) when none is free; `full` when `park` was asked and
 * the global parked-PDF cap is reached.
 */
export async function acquireEngine(env: Env, opts: AcquireOptions): Promise<EngineLease | Busy | Full> {
  const r = await enginePool(env).acquire(opts)
  return r.ok ? { ...r, cls: opts.cls, started: Date.now() } : r
}

/** Give a slot back. `broken`: the engine itself failed (no start, no answer, timeout), so the slot cools down. */
export async function releaseLease(env: Env, lease: EngineLease, ok = false, broken = false): Promise<void> {
  await enginePool(env).release(lease.lease_id, { duration_ms: Date.now() - lease.started, ok, record: ok, broken })
}

/** Parse one verified PDF on a held EngineFast slot. The lease is always released, also when this throws. */
export async function parseOnLease(env: Env, lease: EngineLease, req: ParseRequest): Promise<EngineParse> {
  let ok = false
  let answered = false // the engine replied (even with an error about the statement): not an engine fault
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const engine = engineNamespace(env, 'fast').getByName(lease.name)
    const timeout = new Promise<EngineParse>((done) => {
      timer = setTimeout(() => done({ ok: false, code: 'parse_timeout' }), PARSE_TIMEOUT_MS)
    })
    const call = callParse(env, engine, req).then((r) => {
      answered = true
      return r
    })
    const res = await Promise.race([call, timeout])
    ok = res.ok
    return res
  } finally {
    clearTimeout(timer)
    await releaseLease(env, lease, ok, !answered)
  }
}

async function callParse(env: Env, engine: Fetcher, req: ParseRequest): Promise<EngineParse> {
  const headers = { 'content-type': 'application/pdf', 'x-pdf-password': passwordHeader(req.password), 'x-statement-kind': req.kind }
  for (let attempt = 0; ; attempt++) {
    let res: Response
    try {
      res = await engine.fetch('http://engine/parse', { method: 'POST', headers, body: req.bytes })
    } catch (err) {
      if (attempt >= CONNECT_RETRIES || (err as Error).name === 'EngineStartError') throw await engineFailure(env, err, 'parse')
      await retryWait(attempt)
      continue
    }
    const body = await res.json<Record<string, unknown>>().catch(() => null)
    // 503 busy only if the pool and the engine disagree about a slot (a lease expired mid-parse): wait, then retry.
    if (res.status === 503 && attempt < CONNECT_RETRIES) {
      await retryWait(attempt)
      continue
    }
    if (body && body.ok === true) return body as EngineParse
    // Still busy after the retries: the engine's fault, not the file's. Callers queue or say "try again", and don't
    // count it as the user's failed parse (security audit hardening #51).
    if (res.status >= 500) await raiseAlert(env, 'engine_5xx', { op: 'parse', status: res.status })
    if (res.status === 503) return { ok: false, code: 'engine_busy' }
    return { ok: false, code: typeof body?.code === 'string' ? body.code : 'parse_error' }
  }
}

/**
 * The engine calls the upload route and the parse consumer make. A plain object so tests can swap in a fake engine
 * (vi.spyOn), or a pool with no free slot.
 */
export const engineApi: {
  acquire: typeof acquireEngine
  parse: typeof parseOnLease
  release: typeof releaseLease
  build: (env: Env, lease: EngineLease, body: string) => Promise<EngineBuild>
} = { acquire: acquireEngine, parse: parseOnLease, release: releaseLease, build: (...a) => buildOnLease(...a) }

// ─── /build (plan §10.2, M10) ───────────────────────────────────────────────────────────────────────────────────

/** Engine /build timeout: inside the 120 s batch lease and the snapshot claim. */
export const BUILD_TIMEOUT_MS = 100_000

export type EngineBuild =
  | {
      ok: true
      gzip: Uint8Array<ArrayBuffer>
      peakRssMb: number | null
      navHits: number
      navMisses: number
      /** The funds the stocks view needs data for, [isin, name] (X-Engine-Stocks-Want, M11). */
      stocksWant?: [string, string][]
    }
  | { ok: false; code: string }

/**
 * Build a snapshot on a held EngineBatch slot. `body` is the /build JSON with format "gzip", so the answer is the
 * compressed snapshot bytes, which the caller seals as they are. The lease is always released, also when this throws.
 */
export async function buildOnLease(env: Env, lease: EngineLease, body: string): Promise<EngineBuild> {
  let ok = false
  let answered = false // the engine replied (even with a build error): not an engine fault
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const engine = engineNamespace(env, 'batch').getByName(lease.name)
    const timeout = new Promise<EngineBuild>((done) => {
      timer = setTimeout(() => done({ ok: false, code: 'build_timeout' }), BUILD_TIMEOUT_MS)
    })
    const call = callBuild(env, engine, body).then((r) => {
      answered = true
      return r
    })
    const res = await Promise.race([call, timeout])
    ok = res.ok
    return res
  } finally {
    clearTimeout(timer)
    await releaseLease(env, lease, ok, !answered)
  }
}

async function callBuild(env: Env, engine: Fetcher, body: string): Promise<EngineBuild> {
  for (let attempt = 0; ; attempt++) {
    let res: Response
    try {
      res = await engine.fetch('http://engine/build', { method: 'POST', headers: { 'content-type': 'application/json' }, body })
    } catch (err) {
      if (attempt >= CONNECT_RETRIES || (err as Error).name === 'EngineStartError') throw await engineFailure(env, err, 'build')
      await retryWait(attempt)
      continue
    }
    if (res.status === 503 && attempt < CONNECT_RETRIES) {
      await res.body?.cancel()
      await retryWait(attempt)
      continue
    }
    if (res.ok && res.headers.get('content-type') === 'application/x-snapshot+gzip') {
      const num = (h: string) => Number(res.headers.get(h) ?? Number.NaN)
      const rss = num('x-engine-peak-rss-mb')
      return {
        ok: true,
        gzip: new Uint8Array(await res.arrayBuffer()),
        peakRssMb: Number.isFinite(rss) ? rss : null,
        navHits: num('x-engine-nav-hits') || 0,
        navMisses: num('x-engine-nav-misses') || 0,
        stocksWant: decodeWant(res.headers.get('x-engine-stocks-want')),
      }
    }
    if (res.status >= 500) await raiseAlert(env, 'engine_5xx', { op: 'build', status: res.status })
    const err = await res.json<Record<string, unknown>>().catch(() => null)
    return { ok: false, code: typeof err?.code === 'string' ? err.code : 'build_error' }
  }
}

/** The engine couldn't be reached after the retries, or its container didn't start: alert, then pass the error on. */
async function engineFailure(env: Env, err: unknown, op: 'parse' | 'build'): Promise<unknown> {
  const name = (err as Error)?.name ?? 'Error'
  await raiseAlert(env, name === 'EngineStartError' ? 'engine_start' : 'engine_5xx', { op, error: name })
  return err
}

