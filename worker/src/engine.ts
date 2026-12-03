// EngineFast / EngineBatch: Durable Objects that each own one engine container (plan §14, D16).
// Uses the runtime's ctx.container API directly: the @cloudflare/containers Container class is now the legacy path
// (verified M2). Never addressed directly by routes: callers get a slot name from EnginePool first.
import { DurableObject } from 'cloudflare:workers'
import { MARKET_HOST, NAV_STORE_URL } from './market-gateway'

const ENGINE_PORT = 8080
/** Container stops after 60 s without requests (§3.6: keeps idle memory low). */
export const INACTIVITY_MS = 60_000
/** Cold start budget: image pull + Python import of the parsers. */
const READY_TIMEOUT_MS = 60_000
const READY_POLL_MS = 250
/** A container the runtime calls running must answer /health this fast, or it is replaced (M17). */
const PROBE_TIMEOUT_MS = 5_000
const DESTROY_TIMEOUT_MS = 10_000

type InstanceType = NonNullable<ContainerStartupOptions['instance']>

export class EngineStartError extends Error {
  override name = 'EngineStartError'
}

abstract class EngineContainer extends DurableObject<Env> {
  protected abstract readonly instance: InstanceType
  /** Extra container env, and outbound routes registered on every start (intercepts end with the container). */
  protected containerEnv(): Record<string, string> {
    return {}
  }
  protected async routeOutbound(_container: Container): Promise<void> {}
  private starting: Promise<void> | null = null
  /**
   * Whether this object instance has seen the engine answer (its own start, or a health probe). A container that the
   * runtime reports as running when this object wakes isn't trusted until it answers: M17's first production rebuilds
   * hung for minutes on such a container and never recovered on their own.
   */
  private verified = false

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    // The timeout is per instance; re-apply it when this object restarts around an already-running container.
    if (ctx.container?.running) ctx.waitUntil(ctx.container.setInactivityTimeout(INACTIVITY_MS))
  }

  /**
   * Forwards a request to the engine, starting the container if needed, and adds X-Engine-Key.
   * The URL host is ignored; only path and query are used.
   */
  override async fetch(request: Request): Promise<Response> {
    const container = this.container()
    if (!this.starting && (!container.running || !this.verified)) {
      this.starting = this.ensureRunning(container).finally(() => {
        this.starting = null
      })
    }
    if (this.starting) await this.starting

    const url = new URL(request.url)
    const headers = new Headers(request.headers)
    headers.set('X-Engine-Key', this.env.ENGINE_SHARED_SECRET)
    return container.getTcpPort(ENGINE_PORT).fetch(`http://engine${url.pathname}${url.search}`, {
      method: request.method,
      headers,
      body: request.body,
    })
  }

  private container(): Container {
    const container = this.ctx.container
    if (!container) throw new EngineStartError('no container attached to this Durable Object')
    return container
  }

  /**
   * A running container this instance hasn't verified must answer /health within PROBE_TIMEOUT_MS, else it is
   * destroyed and started again. Then the start itself: every step has a deadline, so a hung step fails with its name
   * (and an `engine_start_failed` log line) instead of holding every later request of this object.
   */
  private async ensureRunning(container: Container): Promise<void> {
    const cls = this.constructor.name
    if (container.running) {
      if (await probe(container)) {
        this.verified = true
        return
      }
      console.warn('engine_reset', { cls, reason: 'running_but_unresponsive' })
      const destroyed = await withDeadline(container.destroy(), DESTROY_TIMEOUT_MS, 'destroy').then(() => true, () => false)
      if (!destroyed || container.running) {
        // start() would only throw "already running"; the pool cools this slot down and uses another (M17).
        console.error('engine_start_failed', { cls, phase: 'destroy', ms: DESTROY_TIMEOUT_MS, error: 'EngineStartError' })
        throw new EngineStartError('an unresponsive container could not be destroyed')
      }
    }
    const t0 = Date.now()
    let phase = 'start'
    try {
      // Outbound routes first, as in Cloudflare's own example ("Call it before or after starting the container";
      // it "resolves when the intercept rule is installed"). Registered after start(), the call waited on the
      // container being provisioned and sometimes hung for minutes in production (M17). It keeps the whole start
      // budget as a safety net. Intercepts end with the container, so every start registers them again.
      phase = 'route_outbound'
      await withDeadline(this.routeOutbound(container), READY_TIMEOUT_MS, phase)
      phase = 'start'
      this.startContainer(container)
      // Like the readiness wait, this waits on the container being provisioned (a cold EngineFast took >10 s in
      // production, M17), so it shares what is left of the start budget instead of having its own short limit.
      phase = 'inactivity_timeout'
      await withDeadline(container.setInactivityTimeout(INACTIVITY_MS), Math.max(1, t0 + READY_TIMEOUT_MS - Date.now()), phase)
      phase = 'ready'
      await waitUntilReady(container, t0 + READY_TIMEOUT_MS)
      this.verified = true
      console.log('engine_started', { cls, ms: Date.now() - t0 })
    } catch (err) {
      console.error('engine_start_failed', { cls, phase, ms: Date.now() - t0, error: (err as Error).name })
      // Leave nothing half-started behind: the next request starts from scratch.
      if (container.running) await withDeadline(container.destroy(), DESTROY_TIMEOUT_MS, 'destroy').catch(() => undefined)
      throw err instanceof EngineStartError ? err : new EngineStartError(`engine start failed at ${phase}`)
    }
  }

  private startContainer(container: Container): void {
    if (!this.env.ENGINE_SHARED_SECRET) throw new EngineStartError('ENGINE_SHARED_SECRET is not set')
    const image = container.images.engine
    if (!image) throw new EngineStartError('image "engine" missing from wrangler.jsonc containers[].images')
    container.start({
      image,
      instance: this.instance,
      // No internet (engine/README.md). Only hosts routed in routeOutbound() reach anything; M18 scraping will add
      // allow-listed hosts the same way.
      enableInternet: false,
      env: { ENGINE_SHARED_SECRET: this.env.ENGINE_SHARED_SECRET, ...this.containerEnv() },
    })
  }
}

/** One /health call with a short deadline: true if the engine answered 2xx. */
async function probe(container: Container): Promise<boolean> {
  try {
    const res = await withDeadline(container.getTcpPort(ENGINE_PORT).fetch('http://engine/health'), PROBE_TIMEOUT_MS, 'probe')
    await res.body?.cancel()
    return res.ok
  } catch {
    return false
  }
}

/** `p`, or an EngineStartError naming `phase` once `ms` have passed. */
async function withDeadline<T>(p: Promise<T>, ms: number, phase: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new EngineStartError(`${phase} took longer than ${ms} ms`)), ms)
  })
  try {
    return await Promise.race([p, deadline])
  } finally {
    clearTimeout(timer)
  }
}

async function waitUntilReady(container: Container, deadline: number): Promise<void> {
  for (;;) {
    // A poll that hangs counts as "not listening yet" (probe has its own short deadline).
    if (await probe(container)) return
    if (!container.running) throw new EngineStartError('engine container exited during start')
    if (Date.now() > deadline) throw new EngineStartError('engine did not become ready in time')
    await scheduler.wait(READY_POLL_MS)
  }
}

/** Uploads: a full core (~1.2 s per CDSL parse, §3.3). */
export class EngineFast extends EngineContainer {
  protected readonly instance = 'standard-2'
}

/**
 * Rebuilds and scrapes: cheapest memory per job, nobody waits on them. /build reads NAV series from
 * http://market.internal/nav/, which is routed to MarketGateway (public market data from R2, read-only).
 */
export class EngineBatch extends EngineContainer {
  protected readonly instance = 'basic'
  protected override containerEnv() {
    return { NAV_STORE_URL }
  }
  protected override async routeOutbound(container: Container) {
    await container.interceptOutboundHttp(MARKET_HOST, this.ctx.exports.MarketGateway({ props: {} }))
  }
}
