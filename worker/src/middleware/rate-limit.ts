// API rate limits (plan §11): 300 requests per 60 s per IP, 120 per 60 s per signed-in user. Cloudflare's Rate
// Limiting binding counts per location and approximately, which is what these are for: catching a runaway client
// or a script, not exact quotas (those are in D1, lib/quota.ts).
import { createMiddleware } from 'hono/factory'
import { sinkKeyValid } from '../lib/email'
import { ApiError } from '../lib/errors'
import type { AppBindings } from '../types'

/** What a refused client is told to wait. The windows are 60 s; half of that is enough to drain a burst. */
export const RATE_LIMIT_RETRY_S = 30

const tooMany = () => new ApiError(429, 'too_many_requests', { retry_after: RATE_LIMIT_RETRY_S })

/**
 * Per IP, before anything else. Skipped without CF-Connecting-IP (only local dev and tests lack it) and for the
 * staging load test, which sends every synthetic user from one machine with the email-sink key (production has none).
 */
export const ipRateLimit = createMiddleware<AppBindings>(async (c, next) => {
  const ip = c.req.header('cf-connecting-ip')
  if (ip && !sinkKeyValid(c.env, c.req.header('x-email-sink-key'))) {
    const { success } = await c.env.RL_IP.limit({ key: ip })
    if (!success) throw tooMany()
  }
  await next()
})

/** Per user, inside requireSession once the user is known. */
export async function userRateLimit(env: Env, userId: string): Promise<void> {
  const { success } = await env.RL_USER.limit({ key: userId })
  if (!success) throw tooMany()
}
