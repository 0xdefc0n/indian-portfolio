// The FIRE calculator (plan §21.3, M27): one pure module for the public /fire page, the signed-in FIRE tab and the
// landing page's teaser (M25b). No React, no DOM, no network: nothing here can send the inputs anywhere.
//
// The model is yearly and deterministic. Year t counts from today (age + t); n = FI age − age; N = plan-until − age.
//   - Spending in year t: 12 × E₀ × L × [(1 − h)(1 + i)ᵗ + h(1 + i_h)ᵗ], plus any goal in that year at its own inflation.
//   - Before FI: a goal is paid at the start of its year, then each bucket grows at its own rate; the SIP (and the EPF
//     contribution) is paid at the start of each month and grows by the step-up each year.
//   - At FI everything joins one portfolio that grows at the after-FI return; each year's need is withdrawn at the start
//     of the year.
//   - FIRE number, by default: the present value at FI of every year's need up to plan-until (Portfolio360/Finnovate
//     maths). The "simple rule": the first year's spending ÷ the withdrawal rate, plus the present value of later goals.
// Rates are fractions (0.07 = 7%). Amounts are rupees; "today's ₹" is deflated by general inflation.

export type Buckets = { equity: number; debt: number; epf: number; ppf: number; gold: number }
export const BUCKETS = ["equity", "debt", "epf", "ppf", "gold"] as const satisfies readonly (keyof Buckets)[]
export type Bucket = (typeof BUCKETS)[number]

export type Goal = {
  name: string
  /** Your age in the year it's paid. */
  age: number
  /** In today's ₹. */
  amount: number
  inflation: number
}

/** Anything the five kinds don't cover (NPS, an RD, a bond, crypto…): the user names it and sets its return. */
export type OtherAsset = {
  name: string
  /** Worth today, ₹. */
  amount: number
  /** A year, fixed: it doesn't follow the stress test's random returns. */
  rate: number
  /** Added at the start of each month, ₹. Stays the same (no step-up). */
  monthly: number
}

export type Method = "pv" | "swr"

export type FireInputs = {
  age: number
  fiAge: number
  untilAge: number
  /** Monthly household spending, today's ₹. */
  expenses: number
  invested: Buckets
  /** Assets the user adds by name, each at its own return. They join the one portfolio at FI like the rest. */
  others: OtherAsset[]
  /** Monthly SIP, ₹. */
  sip: number
  stepUp: number
  /** Employee + employer, monthly. Rises with the step-up (it's a share of salary). */
  epfMonthly: number
  inflation: number
  healthShare: number
  healthInflation: number
  returns: Buckets
  postReturn: number
  /** Equity share after FI: only the stress test uses it (it sets how much the after-FI return swings). */
  postEquity: number
  goals: Goal[]
  method: Method
  /** The simple rule's withdrawal rate. */
  swr: number
  /** 0.7 Lean, 1 Regular, 1.5 Fat. */
  lifestyle: number
}

export const LIFESTYLES = [
  { id: "lean", label: "Lean", factor: 0.7 },
  { id: "regular", label: "Regular", factor: 1 },
  { id: "fat", label: "Fat", factor: 1.5 },
] as const

/** Defaults and where each comes from (plan §21.3; owner's decisions 2026-11-29). */
export const DEFAULTS: FireInputs = {
  age: 35,
  fiAge: 50,
  untilAge: 90,
  expenses: 75_000,
  invested: { equity: 25_00_000, debt: 0, epf: 0, ppf: 0, gold: 0 },
  others: [],
  sip: 40_000,
  stepUp: 0.1,
  epfMonthly: 0,
  inflation: 0.07,
  healthShare: 0.1,
  healthInflation: 0.08,
  returns: { equity: 0.11, debt: 0.07, epf: 0.0825, ppf: 0.071, gold: 0.1 },
  postReturn: 0.08,
  postEquity: 0.5,
  goals: [],
  method: "pv",
  swr: 0.035,
  lifestyle: 1,
}

export const EDUCATION_INFLATION = 0.1
export const MAX_GOALS = 10
export const MAX_OTHERS = 10
/** The year-by-year table runs on past plan-until while the money lasts, up to this age. */
export const LEDGER_MAX_AGE = 110
/** freefincal's bands for the initial withdrawal rate. */
export const SWR_BANDS = { ok: 0.035, grey: 0.045 } as const

const sum = (b: Buckets) => b.equity + b.debt + b.epf + b.ppf + b.gold
const total = (xs: readonly number[]) => xs.reduce((s, v) => s + v, 0)
/** Everything invested today: the five kinds plus the user's other assets. */
export const investedToday = (inp: FireInputs) => sum(inp.invested) + total(inp.others.map((a) => a.amount))
const clamp = (v: unknown, lo: number, hi: number, dflt: number) => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : Number.NaN
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt
}
const AMOUNT_MAX = 1e12
const RATE = [-0.5, 0.5] as const

/** Inputs from anywhere (a form, a share link, a saved plan) made safe to compute with. */
export function sanitize(raw: Partial<FireInputs> | null | undefined): FireInputs {
  const r = (raw ?? {}) as Partial<Record<keyof FireInputs, unknown>>
  const d = DEFAULTS
  const age = Math.round(clamp(r.age, 18, 85, d.age))
  const untilAge = Math.round(clamp(r.untilAge, age + 1, 110, Math.max(d.untilAge, age + 1)))
  const fiAge = Math.round(clamp(r.fiAge, age, untilAge - 1, Math.min(Math.max(d.fiAge, age), untilAge - 1)))
  const buckets = (v: unknown, dflt: Buckets, lo: number, hi: number): Buckets => {
    const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>
    return Object.fromEntries(BUCKETS.map((k) => [k, clamp(o[k], lo, hi, dflt[k])])) as Buckets
  }
  const goals = (Array.isArray(r.goals) ? r.goals : []).slice(0, MAX_GOALS).flatMap((g): Goal[] => {
    if (!g || typeof g !== "object") return []
    const x = g as Record<string, unknown>
    return [{
      name: typeof x.name === "string" ? x.name.slice(0, 40) : "Goal",
      age: Math.round(clamp(x.age, age, untilAge - 1, age)),
      amount: clamp(x.amount, 0, AMOUNT_MAX, 0),
      inflation: clamp(x.inflation, ...RATE, d.inflation),
    }]
  })
  const others = (Array.isArray(r.others) ? r.others : []).slice(0, MAX_OTHERS).flatMap((a): OtherAsset[] => {
    if (!a || typeof a !== "object") return []
    const x = a as Record<string, unknown>
    return [{
      name: typeof x.name === "string" ? x.name.slice(0, 40) : "Other",
      amount: clamp(x.amount, 0, AMOUNT_MAX, 0),
      rate: clamp(x.rate, ...RATE, 0),
      monthly: clamp(x.monthly, 0, AMOUNT_MAX, 0),
    }]
  })
  return {
    age, fiAge, untilAge,
    expenses: clamp(r.expenses, 0, AMOUNT_MAX, d.expenses),
    invested: r.invested === undefined ? { ...d.invested } : buckets(r.invested, { equity: 0, debt: 0, epf: 0, ppf: 0, gold: 0 }, 0, AMOUNT_MAX),
    others,
    sip: clamp(r.sip, 0, AMOUNT_MAX, d.sip),
    stepUp: clamp(r.stepUp, 0, 0.5, d.stepUp),
    epfMonthly: clamp(r.epfMonthly, 0, AMOUNT_MAX, d.epfMonthly),
    inflation: clamp(r.inflation, 0, 0.3, d.inflation),
    healthShare: clamp(r.healthShare, 0, 1, d.healthShare),
    healthInflation: clamp(r.healthInflation, 0, 0.3, d.healthInflation),
    returns: buckets(r.returns, d.returns, ...RATE),
    postReturn: clamp(r.postReturn, ...RATE, d.postReturn),
    postEquity: clamp(r.postEquity, 0, 1, d.postEquity),
    goals,
    method: r.method === "swr" ? "swr" : "pv",
    swr: clamp(r.swr, 0.005, 0.2, d.swr),
    lifestyle: clamp(r.lifestyle, 0.1, 5, d.lifestyle),
  }
}

// ─── The year loop ──────────────────────────────────────────────────────────────────────────────────────────────

/** Spending in year t (₹ of that year), without goals. */
export function spendIn(inp: FireInputs, t: number): number {
  const h = inp.healthShare
  return 12 * inp.expenses * inp.lifestyle * ((1 - h) * (1 + inp.inflation) ** t + h * (1 + inp.healthInflation) ** t)
}

/** Goals due in year t (₹ of that year). */
export function goalsIn(inp: FireInputs, t: number): number {
  const age = inp.age + t
  return inp.goals.reduce((s, g) => (g.age === age ? s + g.amount * (1 + g.inflation) ** t : s), 0)
}

/** What twelve monthly payments of 1, each at the start of its month, are worth at the year's end. */
export function sipYearFactor(r: number): number {
  let f = 0
  for (let m = 0; m < 12; m++) f += (1 + r) ** ((12 - m) / 12)
  return f
}

export type Year = {
  age: number
  phase: "build" | "fi"
  /** At the year's start. */
  start: number
  /** SIP, EPF and other assets' monthly additions paid in during the year. */
  paidIn: number
  /** What the year's returns added (negative in a bad year). */
  growth: number
  goal: number
  /** After FI: spending + goals taken out at the start of the year. */
  withdrawal: number
  /** A goal before FI that the savings couldn't fully cover. */
  unpaid: number
  /** At the year's end. */
  balance: number
}

type Opts = {
  sip?: number
  stepUp?: number
  /** Returns for one year of the build phase, by bucket; the stress test draws them. */
  buildReturns?: (t: number) => Buckets
  /** The after-FI return for year t; the stress test and "bad first year" change it. */
  postReturn?: (t: number) => number
}

/** The build phase: buckets and other assets after `years` years, and the rows. */
export function accumulate(inp: FireInputs, years: number, o: Opts = {}): { buckets: Buckets; others: number[]; total: number; rows: Year[] } {
  const b = { ...inp.invested }
  const oth = inp.others.map((a) => a.amount)
  const sip0 = o.sip ?? inp.sip
  const g = o.stepUp ?? inp.stepUp
  // New SIP money goes into equity and debt as they're split today (all equity when both are empty).
  const ed = inp.invested.equity + inp.invested.debt
  const eqShare = ed > 0 ? inp.invested.equity / ed : 1
  const rows: Year[] = []
  for (let t = 0; t < years; t++) {
    const r = o.buildReturns?.(t) ?? inp.returns
    const start = sum(b) + total(oth)
    // A goal is paid at the start of its year from what can be sold: equity, debt, gold and the other assets, in
    // proportion. EPF and PPF stay locked until FI.
    const goal = goalsIn(inp, t)
    let unpaid = 0
    if (goal > 0) {
      const liquid = b.equity + b.debt + b.gold + total(oth)
      const take = Math.min(goal, liquid)
      unpaid = goal - take
      if (liquid > 0) {
        for (const k of ["equity", "debt", "gold"] as const) b[k] -= (take * b[k]) / liquid
        for (let i = 0; i < oth.length; i++) oth[i]! -= (take * oth[i]!) / liquid
      }
    }
    const sip = 12 * sip0 * (1 + g) ** t
    const epf = 12 * inp.epfMonthly * (1 + g) ** t
    const added = total(inp.others.map((a) => 12 * a.monthly))
    for (const k of BUCKETS) b[k] *= 1 + r[k]
    b.equity += (sip / 12) * eqShare * sipYearFactor(r.equity)
    b.debt += (sip / 12) * (1 - eqShare) * sipYearFactor(r.debt)
    b.epf += (epf / 12) * sipYearFactor(r.epf)
    inp.others.forEach((a, i) => {
      oth[i] = oth[i]! * (1 + a.rate) + a.monthly * sipYearFactor(a.rate)
    })
    const balance = sum(b) + total(oth)
    const paidIn = sip + epf + added
    rows.push({
      age: inp.age + t, phase: "build", start, paidIn, growth: balance - (start - (goal - unpaid) + paidIn),
      goal, withdrawal: 0, unpaid, balance,
    })
  }
  return { buckets: b, others: oth, total: sum(b) + total(oth), rows }
}

/** What's taken out in year t after FI: spending plus goals. */
export const needIn = (inp: FireInputs, t: number) => spendIn(inp, t) + goalsIn(inp, t)

/**
 * The drawdown from FI age: rows, and the age at which a full year's need can't be paid (null: it lasts to
 * plan-until). The balance never goes below zero.
 */
export function drawdown(inp: FireInputs, corpus: number, fiAge = inp.fiAge, o: Opts = {}): { rows: Year[]; runsOutAt: number | null } {
  const n = fiAge - inp.age
  const N = inp.untilAge - inp.age
  let bal = corpus
  let runsOutAt: number | null = null
  const rows: Year[] = []
  for (let t = n; t < N; t++) {
    const need = needIn(inp, t)
    const goal = goalsIn(inp, t)
    // A rounding hair (the FIRE number repays itself exactly) isn't running out.
    if (bal + 1e-6 * Math.max(1, need) < need && runsOutAt === null) runsOutAt = inp.age + t
    const out = Math.min(need, bal)
    const start = bal
    const left = Math.max(0, bal - out)
    bal = left * (1 + (o.postReturn?.(t) ?? inp.postReturn))
    rows.push({ age: inp.age + t, phase: "fi", start, paidIn: 0, growth: bal - left, goal, withdrawal: out, unpaid: need - out, balance: bal })
  }
  return { rows, runsOutAt }
}

/** The FIRE number for retiring at `fiAge`: the corpus needed then, in ₹ of that year. */
export function fireNumber(inp: FireInputs, fiAge = inp.fiAge): number {
  const n = fiAge - inp.age
  const N = inp.untilAge - inp.age
  const d = 1 + inp.postReturn
  let pvGoals = 0
  let pv = 0
  for (let t = n; t < N; t++) {
    pv += needIn(inp, t) / d ** (t - n)
    pvGoals += goalsIn(inp, t) / d ** (t - n)
  }
  return inp.method === "swr" ? spendIn(inp, n) / inp.swr + pvGoals : pv
}

/**
 * The corpus needed when the first year after FI loses `shock` (0.25 = −25%) instead of earning the after-FI
 * return: what's left after the first withdrawal must be back on track a year later.
 */
export function fireNumberWithShock(inp: FireInputs, shock: number, fiAge = inp.fiAge): number {
  const n = fiAge - inp.age
  const F = fireNumber(inp, fiAge)
  const w = needIn(inp, n)
  return w + ((F - w) * (1 + inp.postReturn)) / (1 - shock)
}

export const projected = (inp: FireInputs, fiAge = inp.fiAge, o: Opts = {}) => accumulate(inp, fiAge - inp.age, o).total

/** The earliest age at which the projected corpus covers the FIRE number for retiring then; null if never. */
export function fiAgeAtPace(inp: FireInputs, o: Opts & { shock?: number } = {}): number | null {
  for (let a = inp.age; a < inp.untilAge; a++) {
    const need = o.shock ? fireNumberWithShock(inp, o.shock, a) : fireNumber(inp, a)
    if (projected(inp, a, o) >= need) return a
  }
  return null
}

/** The monthly SIP that reaches the FIRE number at the target age (bisection); null if not reachable. */
export function requiredSip(inp: FireInputs, stepUp = inp.stepUp): number | null {
  const F = fireNumber(inp)
  const at = (sip: number) => projected(inp, inp.fiAge, { sip, stepUp })
  if (at(0) >= F) return 0
  if (inp.fiAge === inp.age) return null
  let hi = 10_000
  while (at(hi) < F) {
    hi *= 2
    if (hi > 1e10) return null
  }
  let lo = 0
  for (let i = 0; i < 80 && hi - lo > 0.01; i++) {
    const mid = (lo + hi) / 2
    if (at(mid) >= F) hi = mid
    else lo = mid
  }
  // the smallest whole rupee that reaches it
  const r = Math.ceil(lo)
  return at(r) >= F ? r : r + 1
}

export type Band = "ok" | "grey" | "high"
export const bandOf = (rate: number): Band => (rate < SWR_BANDS.ok ? "ok" : rate <= SWR_BANDS.grey ? "grey" : "high")

export type Scenario = { id: string; label: string; fiAge: number | null; runsOutAt: number | null }

export type FirePlan = {
  inputs: FireInputs
  /** At the target FI age, ₹ of that year. */
  fireNumber: number
  fireNumberToday: number
  /** FIRE number in today's ₹ ÷ today's yearly spending. */
  multiple: number
  projected: number
  /** FIRE number − projected: > 0 is a shortfall. */
  gap: number
  /** Invested today ÷ FIRE number in today's ₹. */
  progress: number
  fiAge: number | null
  fiYear: number | null
  /** At the target age, starting from the projected corpus; null: it lasts to plan-until. */
  runsOutAt: number | null
  requiredSip: number | null
  requiredSipFlat: number | null
  withdrawalRate: number
  band: Band
  lifestyles: { id: string; label: string; factor: number; fireNumber: number; fireNumberToday: number; fiAge: number | null }[]
  rows: Year[]
  /**
   * The year-by-year table: from today until the money runs out, on past plan-until if it lasts, up to
   * LEDGER_MAX_AGE. The last row is the year it runs out (when it does).
   */
  ledger: Year[]
  /** The age the money runs out at, looking past plan-until; null: it lasts past LEDGER_MAX_AGE. */
  lastsTo: number | null
  /** This calendar year (age `inputs.age`), for the table's years. */
  year: number
  /** For the chart: the corpus still needed at each age after FI (present value of the rest of the plan). */
  needed: { age: number; value: number }[]
  /** Goals before FI that savings can't cover, summed (₹ of their years). */
  unpaidGoals: number
}

/** Everything the screens show, for one set of inputs. `year` is this calendar year (for the FI year). */
export function plan(raw: FireInputs, year = new Date().getFullYear()): FirePlan {
  const inp = sanitize(raw)
  const n = inp.fiAge - inp.age
  const F = fireNumber(inp)
  const deflate = (v: number, t: number) => v / (1 + inp.inflation) ** t
  const build = accumulate(inp, n)
  const proj = build.total
  const draw = drawdown(inp, proj)
  // Past plan-until: the same drawdown with a longer horizon (no goals there: they're all before plan-until).
  const long = inp.untilAge < LEDGER_MAX_AGE ? drawdown({ ...inp, untilAge: LEDGER_MAX_AGE }, proj) : draw
  const end = long.runsOutAt === null ? long.rows.length : long.rows.findIndex((r) => r.age === long.runsOutAt) + 1
  const fi = fiAgeAtPace(inp)
  const todayF = deflate(F, n)
  const yearly = spendIn(inp, 0)
  const lifestyles = LIFESTYLES.map((l) => {
    const x = { ...inp, lifestyle: l.factor }
    const f = fireNumber(x)
    return { ...l, fireNumber: f, fireNumberToday: deflate(f, n), fiAge: fiAgeAtPace(x) }
  })
  // The corpus needed at each age after FI: what the rest of the plan is worth then.
  const needed: FirePlan["needed"] = []
  let pv = 0
  for (let t = inp.untilAge - inp.age - 1; t >= n; t--) {
    pv = needIn(inp, t) + pv / (1 + inp.postReturn)
    needed.unshift({ age: inp.age + t, value: pv })
  }
  const withdrawalRate = inp.method === "swr" ? inp.swr : F > 0 ? needIn(inp, n) / F : 0
  return {
    inputs: inp,
    fireNumber: F,
    fireNumberToday: todayF,
    multiple: yearly > 0 ? todayF / yearly : 0,
    projected: proj,
    gap: F - proj,
    progress: todayF > 0 ? investedToday(inp) / todayF : 1,
    fiAge: fi,
    fiYear: fi === null ? null : year + (fi - inp.age),
    runsOutAt: draw.runsOutAt,
    requiredSip: requiredSip(inp),
    requiredSipFlat: requiredSip(inp, 0),
    withdrawalRate,
    band: bandOf(withdrawalRate),
    lifestyles,
    rows: [...build.rows, ...draw.rows],
    ledger: [...build.rows, ...long.rows.slice(0, end)],
    lastsTo: long.runsOutAt,
    year,
    needed,
    unpaidGoals: build.rows.reduce((s, r) => s + r.unpaid, 0),
  }
}

// ─── Scenarios ──────────────────────────────────────────────────────────────────────────────────────────────────

export const BAD_FIRST_YEAR = 0.25

/** The what-ifs under the result: inflation +1%, returns −2%, a bad first year, and (signed in) other step-ups. */
export function scenarios(raw: FireInputs, opts: { stepUps?: number[] } = {}): Scenario[] {
  const inp = sanitize(raw)
  const n = inp.fiAge - inp.age
  const one = (id: string, label: string, x: FireInputs, o: Opts & { shock?: number } = {}): Scenario => ({
    id, label,
    fiAge: fiAgeAtPace(x, o),
    runsOutAt: drawdown(x, projected(x, x.fiAge, o), x.fiAge, o).runsOutAt,
  })
  const r = inp.returns
  // EPF and PPF are notified rates, not market returns, so "returns −2%" leaves them.
  const lower = { ...r, equity: r.equity - 0.02, debt: r.debt - 0.02, gold: r.gold - 0.02 }
  const shockAt = (fiT: number) => (t: number) => (t === fiT ? -BAD_FIRST_YEAR : inp.postReturn)
  const out = [
    one("inflation", "Inflation +1%", { ...inp, inflation: inp.inflation + 0.01, healthInflation: inp.healthInflation + 0.01 }),
    one("returns", "Returns −2%", {
      ...inp, returns: lower, postReturn: inp.postReturn - 0.02, others: inp.others.map((a) => ({ ...a, rate: a.rate - 0.02 })),
    }),
    {
      id: "bad-year",
      label: "Bad first year (−25%)",
      fiAge: fiAgeAtPace(inp, { shock: BAD_FIRST_YEAR }),
      runsOutAt: drawdown(inp, projected(inp), inp.fiAge, { postReturn: shockAt(n) }).runsOutAt,
    },
  ]
  // A step-up equal to the user's own would only repeat their plan.
  for (const s of (opts.stepUps ?? []).filter((v) => Math.abs(v - inp.stepUp) > 1e-9)) {
    out.push(one(`step-${Math.round(s * 100)}`, `Step-up ${Math.round(s * 100)}%`, { ...inp, stepUp: s }))
  }
  return out
}

// ─── Stress test (Monte Carlo, illustrative) ────────────────────────────────────────────────────────────────────

/** Owner, 2026-11-29: random returns, equity volatility 18%, debt 2%. EPF, PPF and gold keep their fixed rates. */
export const VOLATILITY = { equity: 0.18, debt: 0.02 } as const

/** A small seeded generator (mulberry32), so the same inputs always give the same stress test. */
export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Standard normal draws (Box–Muller). */
export function normal(rand: () => number): () => number {
  let spare: number | null = null
  return () => {
    if (spare !== null) {
      const s = spare
      spare = null
      return s
    }
    let u = 0
    while (u === 0) u = rand()
    const v = rand()
    const m = Math.sqrt(-2 * Math.log(u))
    spare = m * Math.sin(2 * Math.PI * v)
    return m * Math.cos(2 * Math.PI * v)
  }
}

/** A log-normal yearly return whose median is the fixed rate r: ln(1 + R) ~ N(ln(1 + r), σ). */
export const drawReturn = (r: number, sigma: number, z: number) => Math.exp(Math.log(1 + r) + sigma * z) - 1

export type StressResult = {
  paths: number
  /** The share of paths that pay every year's need up to plan-until. */
  success: number
  /** Balance at each age: 10th, 50th and 90th percentile. */
  bands: { age: number; p10: number; p50: number; p90: number }[]
}

export function stressTest(raw: FireInputs, { paths = 1000, seed = 1 } = {}): StressResult {
  const inp = sanitize(raw)
  const n = inp.fiAge - inp.age
  const N = inp.untilAge - inp.age
  const z = normal(rng(seed))
  // After FI one portfolio: its swing comes from the equity share (equity and debt drawn independently).
  const q = inp.postEquity
  const postSigma = Math.sqrt((q * VOLATILITY.equity) ** 2 + ((1 - q) * VOLATILITY.debt) ** 2)
  const balances: Float64Array[] = Array.from({ length: N }, () => new Float64Array(paths))
  let ok = 0
  for (let p = 0; p < paths; p++) {
    const draws = Array.from({ length: n }, () => ({
      ...inp.returns,
      equity: drawReturn(inp.returns.equity, VOLATILITY.equity, z()),
      debt: drawReturn(inp.returns.debt, VOLATILITY.debt, z()),
    }))
    const post = Array.from({ length: N - n }, () => drawReturn(inp.postReturn, postSigma, z()))
    const build = accumulate(inp, n, { buildReturns: (t) => draws[t]! })
    const draw = drawdown(inp, build.total, inp.fiAge, { postReturn: (t) => post[t - n]! })
    if (draw.runsOutAt === null) ok++
    const rows = [...build.rows, ...draw.rows]
    for (let t = 0; t < N; t++) balances[t]![p] = rows[t]!.balance
  }
  const at = (sorted: Float64Array, f: number) => sorted[Math.min(sorted.length - 1, Math.floor(f * sorted.length))]!
  const bands = balances.map((b, t) => {
    const s = b.slice().sort()
    return { age: inp.age + t, p10: at(s, 0.1), p50: at(s, 0.5), p90: at(s, 0.9) }
  })
  return { paths, success: ok / paths, bands }
}

// ─── Share link (the URL hash: never sent to the server) ────────────────────────────────────────────────────────

const pctKey = (v: number) => String(Math.round(v * 10_000) / 100)
const fromPct = (s: string | null) => (s === null || s === "" ? undefined : Number(s) / 100)
const num = (s: string | null) => (s === null || s === "" ? undefined : Number(s))

/** The inputs as a URL hash: "#fire=1&a=35&…". Rates in percent, amounts in rupees. */
export function toHash(raw: FireInputs): string {
  const x = sanitize(raw)
  const p = new URLSearchParams()
  p.set("fire", "1")
  p.set("a", String(x.age))
  p.set("fi", String(x.fiAge))
  p.set("u", String(x.untilAge))
  p.set("e", String(Math.round(x.expenses)))
  for (const k of BUCKETS) if (x.invested[k]) p.set(`v.${k}`, String(Math.round(x.invested[k])))
  p.set("s", String(Math.round(x.sip)))
  p.set("su", pctKey(x.stepUp))
  if (x.epfMonthly) p.set("ec", String(Math.round(x.epfMonthly)))
  p.set("i", pctKey(x.inflation))
  p.set("hs", pctKey(x.healthShare))
  p.set("hi", pctKey(x.healthInflation))
  for (const k of BUCKETS) p.set(`r.${k}`, pctKey(x.returns[k]))
  p.set("rp", pctKey(x.postReturn))
  p.set("pe", pctKey(x.postEquity))
  if (x.method === "swr") {
    p.set("m", "swr")
    p.set("w", pctKey(x.swr))
  }
  if (x.lifestyle !== 1) p.set("l", String(x.lifestyle))
  x.goals.forEach((g, i) => p.set(`g${i}`, [g.name, g.age, Math.round(g.amount), pctKey(g.inflation)].join("~")))
  // "~" separates the fields, so it can't be in a name.
  x.others.forEach((a, i) => p.set(`o${i}`, [a.name.replace(/~/g, "-"), Math.round(a.amount), pctKey(a.rate), Math.round(a.monthly)].join("~")))
  return `#${p.toString()}`
}

/** Inputs from a URL hash made by toHash; null when the hash isn't a FIRE link. Anything odd falls back to defaults. */
export function fromHash(hash: string): FireInputs | null {
  const p = new URLSearchParams(hash.replace(/^#/, ""))
  if (p.get("fire") !== "1") return null
  const buckets = (prefix: string, f: (s: string | null) => number | undefined) =>
    Object.fromEntries(BUCKETS.map((k) => [k, f(p.get(`${prefix}.${k}`))]).filter(([, v]) => v !== undefined))
  const goals: Goal[] = []
  for (let i = 0; i < MAX_GOALS; i++) {
    const g = p.get(`g${i}`)
    if (!g) continue
    const [name = "Goal", age, amount, inflation] = g.split("~")
    goals.push({ name, age: Number(age), amount: Number(amount), inflation: Number(inflation) / 100 })
  }
  const others: OtherAsset[] = []
  for (let i = 0; i < MAX_OTHERS; i++) {
    const o = p.get(`o${i}`)
    if (!o) continue
    const [name = "Other", amount, rate, monthly] = o.split("~")
    others.push({ name, amount: Number(amount), rate: Number(rate) / 100, monthly: Number(monthly ?? 0) })
  }
  const returns = { ...DEFAULTS.returns, ...buckets("r", fromPct) }
  return sanitize({
    age: num(p.get("a")),
    fiAge: num(p.get("fi")),
    untilAge: num(p.get("u")),
    expenses: num(p.get("e")),
    invested: { equity: 0, debt: 0, epf: 0, ppf: 0, gold: 0, ...buckets("v", num) },
    others,
    sip: num(p.get("s")),
    stepUp: fromPct(p.get("su")),
    epfMonthly: num(p.get("ec")) ?? 0,
    inflation: fromPct(p.get("i")),
    healthShare: fromPct(p.get("hs")),
    healthInflation: fromPct(p.get("hi")),
    returns: returns as Buckets,
    postReturn: fromPct(p.get("rp")),
    postEquity: fromPct(p.get("pe")),
    goals,
    method: p.get("m") === "swr" ? "swr" : "pv",
    swr: fromPct(p.get("w")),
    lifestyle: num(p.get("l")) ?? 1,
  } as Partial<FireInputs>)
}
