// The signed-in FIRE tab's starting numbers (plan §21.3, M27), from data the dashboard already has in the browser: the
// snapshot's holdings and SIPs, and the manual assets valued here. Nothing new is read from the server. Pure.
import type { Buckets } from "@/lib/fire"
import { monthly } from "@/lib/format"

export type HoldingLike = { value: number | null; asset_class: string }
export type ManualLike = { type: string; v: { value: number }; inputs?: unknown }
export type SipLike = { amount: number; frequency: string; status: string }

/** A hybrid fund counts as this much equity (the rest is debt). */
export const HYBRID_EQUITY = 0.65

export type Prefill = {
  invested: Buckets
  sip: number
  epfMonthly: number
  counts: { holdings: number; manual: number; sips: number }
}

const zero = (): Buckets => ({ equity: 0, debt: 0, epf: 0, ppf: 0, gold: 0 })

export function prefill(holdings: HoldingLike[], manual: ManualLike[], sips: SipLike[]): Prefill {
  const b = zero()
  for (const h of holdings) {
    const v = h.value ?? 0
    if (!(v > 0)) continue
    switch (h.asset_class) {
      case "Debt":
        b.debt += v
        break
      case "Hybrid":
        b.equity += v * HYBRID_EQUITY
        b.debt += v * (1 - HYBRID_EQUITY)
        break
      case "Gold & silver":
        b.gold += v
        break
      default: // Equity, International, Stocks & bonds
        b.equity += v
    }
  }
  let epfMonthly = 0
  for (const a of manual) {
    const v = a.v.value
    if (a.type === "fd") b.debt += v
    else if (a.type === "ppf") b.ppf += v
    else if (a.type === "epf") {
      b.epf += v
      const inp = (a.inputs ?? {}) as { monthly?: unknown; stopped?: unknown }
      if (!inp.stopped && typeof inp.monthly === "number") epfMonthly += inp.monthly
    } else b.gold += v // gold, silver, SGB
  }
  const active = sips.filter((s) => s.status === "active" && s.frequency !== "irregular")
  return {
    invested: b,
    sip: Math.round(active.reduce((s, x) => s + monthly(x.amount, x.frequency), 0)),
    epfMonthly,
    counts: { holdings: holdings.length, manual: manual.length, sips: active.length },
  }
}

/** Equity's share of what can be sold (equity + debt + gold), for the allocation note. */
export const equityShare = (b: Buckets) => {
  const liquid = b.equity + b.debt + b.gold
  return liquid > 0 ? b.equity / liquid : 0
}
