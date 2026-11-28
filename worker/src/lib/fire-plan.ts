// The FIRE calculator's saved plan (plan §21.3, M27): one per household, sealed with the household DEK.
//
// The calculator runs in the browser (web/src/lib/fire.ts); the Worker only keeps what the user chose to save, as an
// opaque JSON object: their ages, spending, assumptions, goals and any numbers they overrode. Never a copy of
// holdings (the browser reads those from the snapshot each time). It is in the account export and goes with the
// household on deletion (ON DELETE CASCADE, after the DEK is shredded).
import { ApiError } from './errors'
import type { Tenant } from './tenant'

export const firePlanKey = (householdId: string) => `fire/${householdId}`
/** Plenty for every input plus ten goals (~2 KB). */
export const FIRE_PLAN_MAX_BYTES = 16 * 1024
export const FIRE_PLAN_VERSION = 1

export type FirePlanDoc = { v: typeof FIRE_PLAN_VERSION } & Record<string, unknown>

/** The body of PUT /api/fire, or a 400 / 413. */
export function parseFirePlan(body: unknown): { doc: FirePlanDoc; text: string } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new ApiError(400, 'bad_request')
  const doc = body as Record<string, unknown>
  if (doc.v !== FIRE_PLAN_VERSION) throw new ApiError(400, 'bad_request')
  const text = JSON.stringify(doc)
  if (new TextEncoder().encode(text).byteLength > FIRE_PLAN_MAX_BYTES) throw new ApiError(413, 'too_large')
  return { doc: doc as FirePlanDoc, text }
}

export async function getFirePlan(t: Tenant): Promise<{ plan: FirePlanDoc; updated_at: number } | null> {
  const row = await t.env.DB.prepare('SELECT plan_enc, updated_at FROM fire_plan WHERE household_id = ?1')
    .bind(t.householdId)
    .first<{ plan_enc: number[]; updated_at: number }>()
  if (!row) return null
  const vault = await t.vault()
  return { plan: JSON.parse(await vault.openText(firePlanKey(t.householdId), row.plan_enc)) as FirePlanDoc, updated_at: row.updated_at }
}

export async function putFirePlan(t: Tenant, body: unknown, now = Date.now()): Promise<{ updated_at: number }> {
  const { text } = parseFirePlan(body)
  const vault = await t.vault()
  const sealed = await vault.sealText(firePlanKey(t.householdId), text)
  await t.env.DB.prepare(
    `INSERT INTO fire_plan (household_id, plan_enc, updated_at) VALUES (?1, ?2, ?3)
     ON CONFLICT (household_id) DO UPDATE SET plan_enc = excluded.plan_enc, updated_at = excluded.updated_at`,
  )
    .bind(t.householdId, sealed, now)
    .run()
  return { updated_at: now }
}

export async function deleteFirePlan(t: Tenant): Promise<boolean> {
  const res = await t.env.DB.prepare('DELETE FROM fire_plan WHERE household_id = ?1').bind(t.householdId).run()
  return (res.meta.changes ?? 0) > 0
}
