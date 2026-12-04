// /api/fire (plan §21.3, M27): the FIRE calculator's saved plan, one per household, sealed with the household key.
// The calculator itself runs in the browser; this only keeps the inputs the user chose to save. Behind the session
// and the tenant guard: the household always comes from the session, never from the request.
import { Hono } from 'hono'
import { ApiError } from '../lib/errors'
import { deleteFirePlan, FIRE_PLAN_MAX_BYTES, getFirePlan, putFirePlan } from '../lib/fire-plan'
import { tenant } from '../lib/tenant'
import { requireSession } from '../middleware/session'
import type { AppBindings } from '../types'

export const fireRoutes = new Hono<AppBindings>()
const signedIn = requireSession() // per route, so unknown paths stay JSON 404s

fireRoutes.get('/fire', signedIn, async (c) => {
  const saved = await getFirePlan(tenant(c))
  return c.json(saved ?? { plan: null, updated_at: null })
})

fireRoutes.put('/fire', signedIn, async (c) => {
  // Refuse an oversized body before reading it (security audit hardening #15); the length check below still holds.
  const declared = Number(c.req.header('content-length') ?? NaN)
  if (Number.isFinite(declared) && declared > FIRE_PLAN_MAX_BYTES * 4) throw new ApiError(413, 'too_large')
  const text = await c.req.text()
  if (text.length > FIRE_PLAN_MAX_BYTES * 4) throw new ApiError(413, 'too_large') // don't parse a huge body
  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    throw new ApiError(400, 'bad_request')
  }
  return c.json(await putFirePlan(tenant(c), body))
})

fireRoutes.delete('/fire', signedIn, async (c) => c.json({ ok: true, removed: await deleteFirePlan(tenant(c)) }))
