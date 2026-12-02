// The landing page's FIRE teaser and demo figures (M25b): the same maths as /fire, and nothing that isn't made up.
import { describe, expect, it } from "vitest"

import { DEFAULTS, fiAgeAtPace, sanitize } from "./fire"
import { DEMO_CLASSES, DEMO_FAMILY, demoCouple, LANDING_FAQ, QUICK_RANGES, QUICK_START, quickFire, sparkline } from "./landing"

describe("quickFire", () => {
  it("is the full calculator's answer for the same four inputs", () => {
    const r = quickFire(QUICK_START, 2026)
    const full = sanitize({ ...DEFAULTS, age: 34, expenses: 80_000, sip: 50_000, invested: { equity: 40_00_000, debt: 0, epf: 0, ppf: 0, gold: 0 } })
    expect(r.fiAge).toBe(fiAgeAtPace(full))
    expect(r.fiYear).toBe(2026 + r.fiAge! - 34)
    expect(r.fireToday).toBeGreaterThan(80_000 * 12 * 20)
  })

  it("more SIP or more invested never makes it later; more spending never makes it sooner", () => {
    const base = quickFire(QUICK_START, 2026).fiAge!
    expect(quickFire({ ...QUICK_START, sip: 1_00_000 }, 2026).fiAge!).toBeLessThanOrEqual(base)
    expect(quickFire({ ...QUICK_START, invested: 1_00_00_000 }, 2026).fiAge!).toBeLessThanOrEqual(base)
    expect(quickFire({ ...QUICK_START, expenses: 1_50_000 }, 2026).fiAge ?? 999).toBeGreaterThanOrEqual(base)
  })

  it("says so when it's never reached, and stays finite at every slider end", () => {
    const never = quickFire({ age: 60, expenses: 3_00_000, invested: 0, sip: 0 }, 2026)
    expect(never).toMatchObject({ fiAge: null, fiYear: null })
    for (const k of ["age", "expenses", "invested", "sip"] as const)
      for (const v of [QUICK_RANGES[k].min, QUICK_RANGES[k].max]) expect(Number.isFinite(quickFire({ ...QUICK_START, [k]: v }, 2026).fireToday)).toBe(true)
  })

  it("the demo couple's line is worked out, not typed in: a SIP top-up that brings it 3 years sooner", () => {
    const c = demoCouple(2026)!
    expect(c.soonerYear).toBe(c.fiYear - 3)
    expect(c.extraSip).toBeGreaterThan(0)
    expect(c.extraSip % 1000).toBe(0)
  })
})

describe("demo family", () => {
  it("each person's classes add up to their total, and the family's to everyone's", () => {
    for (const m of DEMO_FAMILY) {
      expect(m.classes).toHaveLength(DEMO_CLASSES.length)
      expect(m.classes.reduce((a, b) => a + b, 0)).toBe(m.total)
    }
    const [all, ...people] = DEMO_FAMILY
    expect(people.reduce((a, m) => a + m.total, 0)).toBe(all!.total)
    expect(people.reduce((a, m) => a + m.today, 0)).toBe(all!.today)
  })

  it("the sparkline stays inside its 480 × 96 box", () => {
    for (const m of DEMO_FAMILY) {
      const ys = [...sparkline(m.seed).line.matchAll(/[ML](\d+) ([\d.]+)/g)].map((x) => Number(x[2]))
      expect(ys).toHaveLength(49)
      for (const y of ys) {
        expect(y).toBeGreaterThanOrEqual(0)
        expect(y).toBeLessThanOrEqual(96)
      }
    }
  })
})

it("the FAQ has 10 questions, none about minors' folios, none claiming NSDL statements are read", () => {
  expect(LANDING_FAQ).toHaveLength(10)
  for (const f of LANDING_FAQ) {
    expect(`${f.q} ${f.a}`).not.toMatch(/minor/i)
    expect(`${f.q} ${f.a}`).not.toMatch(/NSDL (or|statement)/)
  }
})
