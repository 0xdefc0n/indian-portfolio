// Golden tests for the FIRE calculator (plan §21.3, M27). Every expected number is worked out by hand in the comment
// next to it, not taken from the code.
import { describe, expect, it } from "vitest"

import {
  accumulate, bandOf, DEFAULTS, drawdown, drawReturn, type FireInputs, fiAgeAtPace, fireNumber, fireNumberWithShock, fromHash, goalsIn,
  investedToday, LEDGER_MAX_AGE, needIn, plan, projected, requiredSip, sanitize, scenarios, sipYearFactor, spendIn, stressTest, toHash,
} from "@/lib/fire"
import { equityShare, prefill } from "@/lib/fire-portfolio"

const zero = { equity: 0, debt: 0, epf: 0, ppf: 0, gold: 0 }
const flat = { equity: 0, debt: 0, epf: 0, ppf: 0, gold: 0 }
/** A plain household: no healthcare split, no goals, nothing invested. */
const base = (over: Partial<FireInputs> = {}): FireInputs =>
  sanitize({ ...DEFAULTS, healthShare: 0, invested: zero, sip: 0, stepUp: 0, epfMonthly: 0, goals: [], ...over })

describe("inflation", () => {
  it("spending grows at general inflation", () => {
    // 12 × 10,000 × 1.07² = 120,000 × 1.1449 = 137,388
    expect(spendIn(base({ expenses: 10_000, inflation: 0.07 }), 2)).toBeCloseTo(137_388, 6)
  })

  it("the healthcare share grows at its own rate", () => {
    // 120,000 × (0.9 × 1.07² + 0.1 × 1.08²) = 120,000 × (1.03041 + 0.11664) = 137,646
    expect(spendIn(base({ expenses: 10_000, inflation: 0.07, healthShare: 0.1, healthInflation: 0.08 }), 2)).toBeCloseTo(137_646, 6)
  })

  it("lifestyle scales spending", () => {
    expect(spendIn(base({ expenses: 10_000, inflation: 0, lifestyle: 0.7 }), 5)).toBeCloseTo(84_000, 6)
  })

  it("a goal is paid in its year at its own inflation", () => {
    // 5,00,000 × 1.1³ = 6,65,500 in the year the household turns 38
    const x = base({ age: 35, goals: [{ name: "School", age: 38, amount: 5_00_000, inflation: 0.1 }] })
    expect(goalsIn(x, 3)).toBeCloseTo(665_500, 6)
    expect(goalsIn(x, 2)).toBe(0)
  })
})

describe("step-up SIP and the build phase", () => {
  it("twelve start-of-month payments at 0% are worth exactly 12", () => {
    expect(sipYearFactor(0)).toBe(12)
  })

  it("the year factor matches the geometric series q(q¹² − 1)/(q − 1), q = 1.12^(1/12)", () => {
    const q = 1.12 ** (1 / 12)
    expect(sipYearFactor(0.12)).toBeCloseTo((q * (q ** 12 - 1)) / (q - 1), 10)
  })

  it("a 10% step-up: B₁ = 1,000·f, B₂ = 1.12·B₁ + 1,100·f", () => {
    const f = sipYearFactor(0.12)
    const x = base({ sip: 1_000, stepUp: 0.1, returns: { ...flat, equity: 0.12 } })
    const { rows } = accumulate(x, 2)
    expect(rows[0]!.balance).toBeCloseTo(1_000 * f, 6)
    expect(rows[1]!.balance).toBeCloseTo(1.12 * 1_000 * f + 1_100 * f, 6)
    expect(rows[1]!.paidIn).toBeCloseTo(12 * 1_100, 6)
  })

  it("each bucket grows at its own rate, and new SIP money follows today's equity/debt split", () => {
    // 1 year, 0% SIP return keeps it simple: equity 60,000 × 1.1 + 0.6 × 12,000; debt 40,000 × 1.05 + 0.4 × 12,000;
    // EPF 1,00,000 × 1.0825 + 12 × 2,000; PPF 50,000 × 1.071
    const x = base({
      invested: { equity: 60_000, debt: 40_000, epf: 1_00_000, ppf: 50_000, gold: 0 },
      returns: { equity: 0.1, debt: 0.05, epf: 0.0825, ppf: 0.071, gold: 0.1 },
      sip: 1_000,
    })
    const b = accumulate(x, 1, { buildReturns: () => ({ ...x.returns, equity: 0.1, debt: 0.05, epf: 0.0825 }) }).buckets
    expect(b.ppf).toBeCloseTo(53_550, 6)
    expect(b.equity).toBeCloseTo(66_000 + 0.6 * 1_000 * sipYearFactor(0.1), 6)
    expect(b.debt).toBeCloseTo(42_000 + 0.4 * 1_000 * sipYearFactor(0.05), 6)
    const y = base({ invested: { ...zero, epf: 1_00_000 }, epfMonthly: 2_000, returns: { ...flat, epf: 0 } })
    expect(accumulate(y, 1).buckets.epf).toBeCloseTo(1_24_000, 6)
  })

  it("a goal before FI comes out of the savings first; one they can't cover is reported", () => {
    // 1,00,000 at 0%: a 30,000 goal in year 0 leaves 70,000; a second of 1,00,000 in year 1 can only take 70,000
    const x = base({
      age: 30, fiAge: 40, invested: { ...zero, equity: 1_00_000 }, returns: flat,
      goals: [{ name: "Car", age: 30, amount: 30_000, inflation: 0 }, { name: "Home", age: 31, amount: 1_00_000, inflation: 0 }],
    })
    const { rows } = accumulate(x, 2)
    expect(rows[0]!.balance).toBeCloseTo(70_000, 6)
    expect(rows[1]!.balance).toBe(0)
    expect(rows[1]!.unpaid).toBeCloseTo(30_000, 6)
  })
})

describe("other assets", () => {
  it("each grows at its own rate, with its monthly addition at the start of each month", () => {
    // 1,00,000 × 1.1 + 1,000 × f(10%); paid in 12,000; growth = what's left after start and paid in
    const x = base({ others: [{ name: "NPS", amount: 1_00_000, rate: 0.1, monthly: 1_000 }] })
    const { rows, others, total } = accumulate(x, 1)
    const end = 1_10_000 + 1_000 * sipYearFactor(0.1)
    expect(others[0]).toBeCloseTo(end, 6)
    expect(total).toBeCloseTo(end, 6)
    expect(rows[0]!.start).toBe(1_00_000)
    expect(rows[0]!.paidIn).toBe(12_000)
    expect(rows[0]!.growth).toBeCloseTo(end - 1_12_000, 6)
  })

  it("count in the projection and in today's progress", () => {
    const one = base({ invested: { ...zero, equity: 1_00_000 }, returns: { ...flat, equity: 0.1 }, fiAge: 37 })
    const two = { ...one, others: [{ name: "Bond", amount: 50_000, rate: 0.05, monthly: 0 }] }
    // 2 years: 50,000 × 1.05² = 55,125 more
    expect(projected(two) - projected(one)).toBeCloseTo(55_125, 6)
    expect(plan(two).progress / plan(one).progress).toBeCloseTo(1.5, 10)
  })

  it("a goal before FI takes from them in proportion with equity, debt and gold", () => {
    // 50,000 equity + 50,000 other at 0%, a 40,000 goal: 30,000 left in each
    const x = base({
      age: 30, fiAge: 40, invested: { ...zero, equity: 50_000 }, returns: flat,
      others: [{ name: "RD", amount: 50_000, rate: 0, monthly: 0 }],
      goals: [{ name: "Car", age: 30, amount: 40_000, inflation: 0 }],
    })
    const r = accumulate(x, 1)
    expect(r.buckets.equity).toBeCloseTo(30_000, 6)
    expect(r.others[0]).toBeCloseTo(30_000, 6)
    expect(r.rows[0]!.unpaid).toBe(0)
  })

  it("returns −2% lowers their rates too", () => {
    const x = base({ fiAge: 45, expenses: 10_000, others: [{ name: "X", amount: 50_00_000, rate: 0.1, monthly: 0 }] })
    const s = scenarios(x).find((v) => v.id === "returns")!
    expect(s.fiAge ?? 999).toBeGreaterThan(fiAgeAtPace(x)!)
  })

  it("are kept safe: capped, clamped, named", () => {
    const x = sanitize({ ...DEFAULTS, others: [...Array(12)].map(() => ({ name: 5 as unknown as string, amount: -1, rate: 3, monthly: Number.NaN })) })
    expect(x.others).toHaveLength(10)
    expect(x.others[0]).toEqual({ name: "Other", amount: 0, rate: 0.5, monthly: 0 })
  })
})

describe("the year-by-year table", () => {
  it("each row adds up: start + added − taken out + growth = year end", () => {
    const p = plan(sanitize({
      ...DEFAULTS, others: [{ name: "NPS", amount: 3_00_000, rate: 0.09, monthly: 5_000 }],
      goals: [{ name: "School", age: 40, amount: 10_00_000, inflation: 0.1 }, { name: "Trip", age: 60, amount: 5_00_000, inflation: 0.07 }],
    }))
    let prev = investedToday(p.inputs)
    for (const r of p.ledger) {
      const out = r.phase === "fi" ? r.withdrawal : r.goal - r.unpaid
      expect(r.start).toBeCloseTo(prev, 4)
      expect(r.start + r.paidIn - out + r.growth).toBeCloseTo(r.balance, 4)
      prev = r.balance
    }
  })

  it("stops in the year the money runs out", () => {
    // 6,00,000 at 0%, 1,20,000 a year from 40: ages 40–44 paid, nothing at 45
    const p = plan(base({ age: 40, fiAge: 40, untilAge: 90, expenses: 10_000, inflation: 0, postReturn: 0, invested: { ...zero, equity: 6_00_000 } }))
    expect(p.lastsTo).toBe(45)
    expect(p.runsOutAt).toBe(45)
    expect(p.ledger.map((r) => r.age)).toEqual([40, 41, 42, 43, 44, 45])
    expect(p.ledger.at(-1)!.balance).toBe(0)
  })

  it("runs on past plan-until while the money lasts", () => {
    // 24,00,000 = 20 years of 1,20,000, plan until 50: lasts to 60 (out at 60)
    const p = plan(base({ age: 40, fiAge: 40, untilAge: 50, expenses: 10_000, inflation: 0, postReturn: 0, invested: { ...zero, equity: 24_00_000 } }))
    expect(p.runsOutAt).toBeNull()
    expect(p.lastsTo).toBe(60)
    expect(p.ledger).toHaveLength(21)
    expect(p.rows).toHaveLength(10)
  })

  it("ends at the age cap when it never runs out", () => {
    const p = plan(base({ age: 40, fiAge: 40, expenses: 10_000, inflation: 0, postReturn: 0.1, invested: { ...zero, equity: 1_00_00_000 } }))
    expect(p.lastsTo).toBeNull()
    expect(p.ledger.at(-1)!.age).toBe(LEDGER_MAX_AGE - 1)
  })
})

describe("the FIRE number", () => {
  it("year by year: the present value of each year's spending, paid at the start of the year", () => {
    // 3 years of 1,20,000 at 0% inflation, 10% after FI: 1,20,000 + 1,20,000/1.1 + 1,20,000/1.21 = 3,28,264.46
    const x = base({ age: 50, fiAge: 50, untilAge: 53, expenses: 10_000, inflation: 0, postReturn: 0.1 })
    expect(fireNumber(x)).toBeCloseTo(328_264.4628, 3)
  })

  it("with a 0% real return it is simply years × spending at FI", () => {
    // inflation = return = 10%: every term is the FI year's spending, 40 years × 1,20,000 × 1.1¹⁰
    const x = base({ age: 30, fiAge: 40, untilAge: 80, expenses: 10_000, inflation: 0.1, postReturn: 0.1 })
    expect(fireNumber(x)).toBeCloseTo(40 * 120_000 * 1.1 ** 10, 2)
  })

  it("starting the drawdown with exactly the FIRE number lasts to plan-until and ends at zero", () => {
    const x = sanitize({ ...DEFAULTS, goals: [{ name: "Wedding", age: 60, amount: 20_00_000, inflation: 0.07 }] })
    const { rows, runsOutAt } = drawdown(x, fireNumber(x))
    expect(runsOutAt).toBeNull()
    expect(rows.at(-1)!.balance).toBeCloseTo(0, 0)
    // a rupee short and the last year can't be paid in full
    expect(drawdown(x, fireNumber(x) * 0.999).runsOutAt).toBe(x.untilAge - 1)
  })

  it("a goal after FI adds its present value", () => {
    // 0% everything: 10 years × 1,20,000 + a 5,00,000 goal grown 10% for 12 years
    const x = base({ age: 30, fiAge: 40, untilAge: 50, expenses: 10_000, inflation: 0, postReturn: 0, goals: [{ name: "Study", age: 42, amount: 5_00_000, inflation: 0.1 }] })
    expect(fireNumber(x)).toBeCloseTo(1_200_000 + 500_000 * 1.1 ** 12, 4)
  })

  it("simple rule: the first year's spending ÷ the withdrawal rate", () => {
    // 1,20,000 × 1.07⁵ = 1,68,306.20; ÷ 0.035 = 48,08,748.6
    const x = base({ age: 40, fiAge: 45, expenses: 10_000, inflation: 0.07, method: "swr", swr: 0.035 })
    expect(fireNumber(x)).toBeCloseTo((120_000 * 1.07 ** 5) / 0.035, 4)
    expect(plan(x).withdrawalRate).toBe(0.035)
  })

  it("lean and fat scale it when there are no goals", () => {
    const p = plan(sanitize(DEFAULTS))
    const [lean, regular, fat] = p.lifestyles
    expect(regular!.fireNumber).toBeCloseTo(p.fireNumber, 6)
    expect(lean!.fireNumber).toBeCloseTo(0.7 * p.fireNumber, 4)
    expect(fat!.fireNumber).toBeCloseTo(1.5 * p.fireNumber, 4)
  })

  it("after a −25% first year, the shocked number is just enough", () => {
    // need w, then (C − w) × 0.75 must equal what the rest of the plan is worth a year later
    const x = sanitize(DEFAULTS)
    const n = x.fiAge - x.age
    const C = fireNumberWithShock(x, 0.25)
    const shock = (t: number) => (t === n ? -0.25 : x.postReturn)
    expect(drawdown(x, C, x.fiAge, { postReturn: shock }).runsOutAt).toBeNull()
    expect(drawdown(x, C * 0.999, x.fiAge, { postReturn: shock }).runsOutAt).not.toBeNull()
    expect(C).toBeCloseTo(needIn(x, n) + ((fireNumber(x) - needIn(x, n)) * 1.08) / 0.75, 4)
  })
})

describe("withdrawal rate", () => {
  it("is the first year's need ÷ the FIRE number", () => {
    // 3 years at 0% real (both 10%): F = 3 × 1,20,000, so 1/3
    const x = base({ age: 60, fiAge: 60, untilAge: 63, expenses: 10_000, inflation: 0.1, postReturn: 0.1 })
    expect(plan(x).withdrawalRate).toBeCloseTo(1 / 3, 10)
  })

  it("bands at freefincal's 3.5% and 4.5%", () => {
    expect(bandOf(0.0349)).toBe("ok")
    expect(bandOf(0.035)).toBe("grey")
    expect(bandOf(0.045)).toBe("grey")
    expect(bandOf(0.0451)).toBe("high")
  })

  it("the defaults land near 2.9% (≈ 35×), inside India's 3–3.5% research range", () => {
    const p = plan(sanitize(DEFAULTS))
    expect(p.withdrawalRate).toBeGreaterThan(0.025)
    expect(p.withdrawalRate).toBeLessThan(0.035)
    expect(p.band).toBe("ok")
  })
})

describe("FI age, gap and required SIP", () => {
  it("FI age at today's pace: where the corpus meets the number for that age", () => {
    // 0% everything, 1,20,000 a year in and out: (a − 30) × 1,20,000 ≥ (60 − a) × 1,20,000 first at a = 45
    const x = base({ age: 30, fiAge: 50, untilAge: 60, expenses: 10_000, sip: 10_000, inflation: 0, postReturn: 0, returns: flat })
    expect(fiAgeAtPace(x)).toBe(45)
    expect(plan(x, 2026).fiYear).toBe(2041)
  })

  it("never, when there's no saving", () => {
    expect(fiAgeAtPace(base({ age: 30, fiAge: 50, returns: flat }))).toBeNull()
  })

  it("required SIP: 10 years of 120 × S cover one year of 1,20,000, so S = 1,000", () => {
    const x = base({ age: 30, fiAge: 40, untilAge: 41, expenses: 10_000, inflation: 0, postReturn: 0, returns: flat })
    expect(requiredSip(x)).toBe(1_000)
  })

  it("required SIP with a step-up is the smallest that reaches the number", () => {
    const x = sanitize({ ...DEFAULTS, sip: 0 })
    const s = requiredSip(x)!
    const flatS = requiredSip(x, 0)!
    expect(projected(x, x.fiAge, { sip: s })).toBeGreaterThanOrEqual(fireNumber(x))
    expect(projected(x, x.fiAge, { sip: s - 1 })).toBeLessThan(fireNumber(x))
    expect(projected(x, x.fiAge, { sip: flatS, stepUp: 0 })).toBeGreaterThanOrEqual(fireNumber(x))
    expect(flatS).toBeGreaterThan(s)
  })

  it("zero when the savings already cover it; the gap is then a surplus", () => {
    const x = sanitize({ ...DEFAULTS, invested: { ...zero, equity: 50_00_00_000 } })
    const p = plan(x)
    expect(p.requiredSip).toBe(0)
    expect(p.gap).toBeLessThan(0)
    expect(p.runsOutAt).toBeNull()
    expect(p.fiAge).toBe(x.age)
  })

  it("progress is today's invested ÷ the FIRE number in today's ₹", () => {
    const p = plan(sanitize(DEFAULTS))
    expect(p.progress).toBeCloseTo(25_00_000 / (p.fireNumber / 1.07 ** 15), 10)
    expect(p.rows).toHaveLength(DEFAULTS.untilAge - DEFAULTS.age)
  })
})

describe("scenarios", () => {
  it("worse assumptions never bring FI earlier", () => {
    const x = sanitize(DEFAULTS)
    const fi = fiAgeAtPace(x)!
    const s = scenarios(x, { stepUps: [0, 0.15] })
    expect(s.map((v) => v.id)).toEqual(["inflation", "returns", "bad-year", "step-0", "step-15"])
    for (const id of ["inflation", "returns", "bad-year", "step-0"]) expect(s.find((v) => v.id === id)!.fiAge ?? 999).toBeGreaterThanOrEqual(fi)
    expect(s.find((v) => v.id === "step-15")!.fiAge!).toBeLessThanOrEqual(fi)
  })
})

describe("scenarios: step-ups", () => {
  it("leaves out a step-up equal to the user's own (it would repeat their plan)", () => {
    const s = scenarios(sanitize({ ...DEFAULTS, stepUp: 0.05 }), { stepUps: [0, 0.05, 0.15] })
    expect(s.map((v) => v.id)).toEqual(["inflation", "returns", "bad-year", "step-0", "step-15"])
  })
})

describe("stress test (illustrative)", () => {
  it("the middle of a log-normal draw is the fixed rate", () => {
    expect(drawReturn(0.11, 0.18, 0)).toBeCloseTo(0.11, 12)
  })

  it("is the same every time for the same inputs", () => {
    const x = sanitize(DEFAULTS)
    expect(stressTest(x, { paths: 200 })).toEqual(stressTest(x, { paths: 200 }))
  })

  it("a large surplus almost always lasts; nothing saved never does", () => {
    expect(stressTest(sanitize({ ...DEFAULTS, invested: { ...zero, equity: 50_00_00_000 } }), { paths: 300 }).success).toBeGreaterThan(0.99)
    expect(stressTest(base({ fiAge: 40 }), { paths: 50 }).success).toBe(0)
  })

  it("bands are ordered and cover every age", () => {
    const r = stressTest(sanitize(DEFAULTS), { paths: 300 })
    expect(r.bands).toHaveLength(DEFAULTS.untilAge - DEFAULTS.age)
    for (const b of r.bands) expect(b.p10 <= b.p50 && b.p50 <= b.p90).toBe(true)
    expect(r.success).toBeGreaterThan(0)
    expect(r.success).toBeLessThan(1)
  })
})

describe("share link", () => {
  it("round-trips every input through the hash", () => {
    const x = sanitize({
      ...DEFAULTS, invested: { equity: 10_00_000, debt: 2_00_000, epf: 5_00_000, ppf: 1_50_000, gold: 50_000 }, epfMonthly: 7_200,
      method: "swr", swr: 0.033, lifestyle: 0.7, goals: [{ name: "Riya's college", age: 48, amount: 25_00_000, inflation: 0.1 }],
      others: [{ name: "NPS & more", amount: 4_00_000, rate: 0.095, monthly: 5_000 }, { name: "Crypto", amount: 1_00_000, rate: -0.05, monthly: 0 }],
    })
    const h = toHash(x)
    expect(h.startsWith("#fire=1&")).toBe(true)
    expect(fromHash(h)).toEqual(x)
  })

  it("ignores other hashes and makes odd values safe", () => {
    expect(fromHash("#insights")).toBeNull()
    expect(fromHash("")).toBeNull()
    const x = fromHash("#fire=1&a=12&fi=500&e=-5&i=abc&g0=x~1~2")!
    expect(x.age).toBe(18)
    expect(x.fiAge).toBe(x.untilAge - 1)
    expect(x.expenses).toBe(0)
    expect(x.inflation).toBe(DEFAULTS.inflation)
    expect(x.goals[0]!.age).toBe(18)
  })
})

describe("prefill from the portfolio", () => {
  it("files each holding and manual asset in its bucket and makes SIPs monthly", () => {
    const p = prefill(
      [
        { value: 1_000, asset_class: "Equity" }, { value: 500, asset_class: "International" }, { value: 200, asset_class: "Stocks & bonds" },
        { value: 1_000, asset_class: "Hybrid" }, { value: 300, asset_class: "Debt" }, { value: 400, asset_class: "Gold & silver" }, { value: null, asset_class: "Equity" },
      ],
      [
        { type: "fd", v: { value: 100 } }, { type: "ppf", v: { value: 200 } }, { type: "epf", v: { value: 300 }, inputs: { monthly: 5_000, stopped: null } },
        { type: "epf", v: { value: 50 }, inputs: { monthly: 9_000, stopped: "2024-01-01" } }, { type: "sgb", v: { value: 70 } }, { type: "silver", v: { value: 30 } },
      ],
      [
        { amount: 5_000, frequency: "monthly", status: "active" }, { amount: 1_200, frequency: "weekly", status: "active" },
        { amount: 3_000, frequency: "quarterly", status: "active" }, { amount: 9_999, frequency: "monthly", status: "stopped" },
      ],
    )
    expect(p.invested).toEqual({ equity: 1_700 + 650, debt: 300 + 350 + 100, epf: 350, ppf: 200, gold: 500 })
    expect(p.epfMonthly).toBe(5_000)
    // 5,000 + 1,200 × 52/12 + 3,000/3 = 5,000 + 5,200 + 1,000
    expect(p.sip).toBe(11_200)
    expect(equityShare(p.invested)).toBeCloseTo(2_350 / (2_350 + 750 + 500), 10)
  })
})

describe("signed in: a test household against a hand calculation", () => {
  // Equity fund 30 L, debt fund 10 L, EPF 10 L (no contribution), one ₹20,000 monthly SIP; 0% returns and inflation so
  // it works out on paper. Age 40, plan until 60, ₹50,000 a month = ₹6 L a year.
  const filled = prefill(
    [{ value: 30_00_000, asset_class: "Equity" }, { value: 10_00_000, asset_class: "Debt" }],
    [{ type: "epf", v: { value: 10_00_000 }, inputs: { monthly: 0, stopped: null } }],
    [{ amount: 20_000, frequency: "monthly", status: "active" }],
  )
  const x = sanitize({
    ...DEFAULTS, age: 40, fiAge: 45, untilAge: 60, expenses: 50_000, inflation: 0, healthShare: 0, stepUp: 0, returns: flat, postReturn: 0,
    invested: filled.invested, sip: filled.sip, epfMonthly: filled.epfMonthly,
  })
  const p = plan(x, 2026)

  it("reads 50 L invested and a ₹20,000 SIP from the portfolio", () => {
    expect(filled.invested).toEqual({ equity: 30_00_000, debt: 10_00_000, epf: 10_00_000, ppf: 0, gold: 0 })
    expect(filled.sip).toBe(20_000)
  })

  it("FIRE number at 45: 15 years × 6 L = 90 L; at 45 they'd have 50 L + 5 × 2.4 L = 62 L, 28 L short", () => {
    expect(p.fireNumber).toBeCloseTo(90_00_000, 4)
    expect(p.projected).toBeCloseTo(62_00_000, 4)
    expect(p.gap).toBeCloseTo(28_00_000, 4)
    expect(p.withdrawalRate).toBeCloseTo(1 / 15, 10)
  })

  it("free at 49: 50 + 2.4 × 9 = 71.6 L covers 11 × 6 = 66 L; at 48, 69.2 L < 72 L", () => {
    expect(p.fiAge).toBe(49)
    expect(p.fiYear).toBe(2035)
  })

  it("SIP to be free at 45: (90 − 50) L over 60 months = ₹66,667", () => {
    expect(p.requiredSip).toBe(66_667)
    expect(p.requiredSipFlat).toBe(66_667)
  })

  it("retiring at 45 on 62 L, 6 L a year lasts 10 full years: it runs out at 55", () => {
    expect(p.runsOutAt).toBe(55)
  })
})
