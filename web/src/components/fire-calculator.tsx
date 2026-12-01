// The FIRE calculator's screens (plan §21.3, M27), shared by the public /fire page and the signed-in FIRE tab. All the
// maths is in lib/fire.ts and runs here, in the browser: nothing typed is sent anywhere. Design system v2 (plan §13):
// glass panels, the gold accent, existing gain/loss colours; no new colours or components.
import { ChevronDownIcon, PlusIcon, Trash2Icon } from "lucide-react"
import { Fragment, useDeferredValue, useId, useMemo, useState } from "react"
import { Area, CartesianGrid, ComposedChart, Line, ReferenceLine, XAxis, YAxis } from "recharts"

import { Panel } from "@/components/panel"
import { Button } from "@/components/ui/button"
import { type ChartConfig, ChartContainer, ChartTooltip } from "@/components/ui/chart"
import { Input } from "@/components/ui/input"
import { Segmented } from "@/components/ui/segmented"
import {
  type Band, BUCKETS, type Bucket, EDUCATION_INFLATION, type FireInputs, type FirePlan, investedToday, LEDGER_MAX_AGE, MAX_GOALS,
  MAX_OTHERS, type OtherAsset, type Scenario, stressTest, SWR_BANDS,
} from "@/lib/fire"
import { inr, inrShort, signed } from "@/lib/format"
import { cn } from "@/lib/utils"

const pct1 = (v: number) => `${(Math.round(v * 1000) / 10).toLocaleString("en-IN")}%`

// ─── Inputs ─────────────────────────────────────────────────────────────────────────────────────────────────────

type Kind = "inr" | "pct" | "age"
/** For editing: 7 for 0.07, plain digits for rupees. */
const editable = (v: number, kind: Kind) => (kind === "pct" ? String(Math.round(v * 10_000) / 100) : String(Math.round(v)))
/** At rest: rupees grouped the Indian way (25,00,000) so lakhs and crores read at a glance. */
const shown = (v: number, kind: Kind) => (kind === "inr" ? Math.round(v).toLocaleString("en-IN") : editable(v, kind))
/** Chart axes: no decimals that aren't needed (₹21Cr, ₹7.5Cr, ₹50L). */
const axisInr = (v: number) => (v >= 1e7 ? `₹${Number((v / 1e7).toFixed(1))}Cr` : v >= 1e5 ? `₹${Number((v / 1e5).toFixed(0))}L` : inrShort(v))

/** A number field that lets you type freely and keeps the last good value. Percent fields show 7 for 0.07. */
function Field({ label, value, onChange, kind, why, min, max, source }: {
  label: string
  value: number
  onChange: (v: number) => void
  kind: Kind
  why?: string
  min?: number
  max?: number
  source?: React.ReactNode
}) {
  const id = useId()
  // While typing, the field keeps the text as typed ("1." or ""); otherwise it shows the value, so changes from
  // outside (a share link, "use portfolio numbers") appear at once.
  const [typing, setTyping] = useState<string | null>(null)
  const text = typing ?? shown(value, kind)
  const setText = (s: string) => setTyping(s)
  const commit = (s: string) => {
    setText(s)
    const n = Number(s.replace(/[,\s₹%]/g, ""))
    if (s.trim() === "" || !Number.isFinite(n)) return
    const v = kind === "pct" ? n / 100 : n
    onChange(Math.min(max ?? Infinity, Math.max(min ?? -Infinity, v)))
  }
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-[13px] text-muted-foreground">{label}</label>
      <div className="relative">
        {kind === "inr" && <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">₹</span>}
        <Input
          id={id}
          inputMode="decimal"
          value={text}
          onChange={(e) => commit(e.target.value)}
          onFocus={() => setTyping(editable(value, kind))}
          onBlur={() => setTyping(null)}
          aria-describedby={why ? `${id}-why` : undefined}
          className={cn("h-11 rounded-xl font-mono tabular-nums", kind === "inr" && "pl-7", kind === "pct" && "pr-8")}
        />
        {kind === "pct" && <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground">%</span>}
      </div>
      {(why || (kind === "inr" && value >= 1e5) || source) && (
        <p id={`${id}-why`} className="mt-1 text-xs leading-snug text-muted-foreground">
          {kind === "inr" && value >= 1e5 && <span className="font-mono">{inrShort(value)}</span>}
          {kind === "inr" && value >= 1e5 && (why || source) && " · "}
          {source ?? why}
        </p>
      )}
    </div>
  )
}

/**
 * One entry in a list the user builds (another asset, a one-off cost): a single line when closed, the fields when
 * open. Only one is open at a time, so a long list stays short.
 */
function ItemCard({ id, open, onToggle, name, onName, placeholder, label, summary, onRemove, children }: {
  id: string
  open: boolean
  onToggle: () => void
  name: string
  onName: (v: string) => void
  placeholder: string
  /** For screen readers: "Asset name", "Cost name". */
  label: string
  summary: string
  onRemove: () => void
  children: React.ReactNode
}) {
  const shownName = name.trim() || placeholder
  const remove = (
    <Button type="button" variant="ghost" size="icon" className="size-11 shrink-0 rounded-xl" aria-label={`Remove ${shownName}`} onClick={onRemove}>
      <Trash2Icon className="size-4" />
    </Button>
  )
  if (!open) {
    return (
      <div className="flex items-center gap-1 rounded-2xl pl-3 ring-1 ring-border">
        <button type="button" onClick={onToggle} aria-expanded={false} aria-controls={id} className="flex min-h-14 min-w-0 flex-1 items-center gap-2 text-left focus-visible:outline-2 focus-visible:outline-ring">
          <span className="min-w-0 flex-1">
            <span className={cn("block truncate text-sm font-medium", !name.trim() && "text-muted-foreground")}>{shownName}</span>
            <span className="block truncate font-mono text-xs text-muted-foreground tabular-nums">{summary}</span>
          </span>
          <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        </button>
        {remove}
      </div>
    )
  }
  return (
    <div id={id} className="rounded-2xl p-3 ring-1 ring-border">
      <div className="mb-3 flex items-center gap-1">
        <label className="sr-only" htmlFor={`${id}-name`}>{label}</label>
        <Input id={`${id}-name`} value={name} maxLength={40} placeholder={placeholder} onChange={(e) => onName(e.target.value)} className="mr-1 h-11 flex-1 rounded-xl" />
        <Button type="button" variant="ghost" size="icon" className="size-11 shrink-0 rounded-xl" aria-label="Done" aria-expanded onClick={onToggle}>
          <ChevronDownIcon className="size-4 rotate-180" />
        </Button>
        {remove}
      </div>
      {children}
    </div>
  )
}

const BUCKET_LABEL: Record<Bucket, string> = { equity: "Equity", debt: "Debt and FDs", epf: "EPF", ppf: "PPF", gold: "Gold and silver" }
const RETURN_WHY: Record<Bucket, string> = {
  equity: "Below the 12% many calculators use; long-run Indian equity has done about 6.5% over inflation.",
  debt: "Roughly what FDs and debt funds pay now.",
  epf: "EPFO's rate for 2025-26.",
  ppf: "The government's rate for Oct–Dec 2026.",
  gold: "Gold's long-run return in rupees, which includes the rupee weakening.",
}

export type PortfolioSource = {
  /** True when the field shows the portfolio's number (not one the user typed). */
  invested: boolean
  sip: boolean
  epfMonthly: boolean
  label: string
  onReset: () => void
}

/** The form. `split`: always show the corpus by asset (the signed-in tab, where the buckets are real). */
export function FireInputsPanel({ value, onChange, split = false, source, onOverride }: {
  value: FireInputs
  onChange: (v: FireInputs) => void
  split?: boolean
  /** Signed in: where the corpus, SIP and EPF numbers came from. */
  source?: PortfolioSource
  /** Signed in: the user typed over a portfolio number. */
  onOverride?: (field: "invested" | "sip" | "epfMonthly") => void
}) {
  const [more, setMore] = useState(false)
  // Which asset / cost is open; a new one opens, the rest stay as one line each.
  const [openOther, setOpenOther] = useState<number | null>(null)
  const [openGoal, setOpenGoal] = useState<number | null>(null)
  const set = <K extends keyof FireInputs>(k: K, v: FireInputs[K]) => onChange({ ...value, [k]: v })
  const total = BUCKETS.reduce((s, k) => s + value.invested[k], 0)
  // A corpus split by kind (signed in, or a shared link) can't be edited as one number without losing the split.
  const showSplit = split || more || total > value.invested.equity
  const fromPortfolio = (on: boolean | undefined) => (source && on ? source.label : undefined)
  const setBucket = (k: Bucket, v: number) => {
    onOverride?.("invested")
    set("invested", { ...value.invested, [k]: v })
  }
  const setReturn = (k: Bucket, v: number) => set("returns", { ...value.returns, [k]: v })
  const goals = value.goals
  const others = value.others
  const setOther = (i: number, a: Partial<OtherAsset>) => set("others", others.map((x, j) => (j === i ? { ...x, ...a } : x)))
  const setGoal = (i: number, g: Partial<FireInputs["goals"][number]>) => set("goals", goals.map((x, j) => (j === i ? { ...x, ...g } : x)))

  return (
    <Panel title="Your numbers" aside={source && (!source.invested || !source.sip || !source.epfMonthly) ? (
      <button type="button" onClick={source.onReset} className="inline-flex min-h-11 items-center text-sm text-primary underline-offset-4 hover:underline">
        Use portfolio numbers
      </button>
    ) : undefined}>
      <div className="grid grid-cols-2 gap-x-3 gap-y-4">
        <Field label="Your age" kind="age" value={value.age} min={18} max={85} onChange={(v) => set("age", Math.round(v))} />
        <Field label="Free at age" kind="age" value={value.fiAge} min={18} max={100} onChange={(v) => set("fiAge", Math.round(v))} why="The age you'd like to stop needing a salary." />
        <div className="col-span-2">
          <Field label="Monthly household spending today" kind="inr" value={value.expenses} min={0} onChange={(v) => set("expenses", v)} why="Leave out loan EMIs that end before then." />
        </div>
        {!showSplit && (
          <div className="col-span-2">
            <Field label="Invested today" kind="inr" value={total} min={0} onChange={(v) => setBucket("equity", v)} why="Mutual funds, shares, FDs, EPF, PPF and gold, all together." />
          </div>
        )}
        <Field label="Monthly SIP" kind="inr" value={value.sip} min={0} source={fromPortfolio(source?.sip)} onChange={(v) => { onOverride?.("sip"); set("sip", v) }} />
        <Field label="SIP step-up each year" kind="pct" value={value.stepUp} min={0} max={0.5} onChange={(v) => set("stepUp", v)} why="Raising the SIP with your pay. 10% is common." />
      </div>

      {showSplit && (
        <fieldset className="mt-5">
          <legend className="mb-3 text-sm font-medium">Invested today, by kind {source?.invested && <span className="font-normal text-muted-foreground">· {source.label}</span>}</legend>
          <div className="grid grid-cols-2 gap-x-3 gap-y-4">
            {BUCKETS.map((k) => (
              <Field key={k} label={BUCKET_LABEL[k]} kind="inr" value={value.invested[k]} min={0} onChange={(v) => setBucket(k, v)} />
            ))}
            <Field label="EPF paid in each month" kind="inr" value={value.epfMonthly} min={0} source={fromPortfolio(source?.epfMonthly)} onChange={(v) => { onOverride?.("epfMonthly"); set("epfMonthly", v) }} why="Yours and your employer's." />
          </div>
        </fieldset>
      )}

      {/* min-w-0: a fieldset is as wide as its content by default, and the one-line summaries don't wrap */}
      <fieldset className="mt-5 min-w-0">
        <legend className="mb-1 text-sm font-medium">Other assets</legend>
        <p className="mb-3 text-xs text-muted-foreground">NPS, an RD, bonds, crypto, anything else. Name it and set the return you expect.</p>
        <div className="space-y-2">
          {others.map((a, i) => (
            <ItemCard
              key={i}
              id={`other-${i}`}
              open={openOther === i}
              onToggle={() => setOpenOther(openOther === i ? null : i)}
              name={a.name}
              onName={(v) => setOther(i, { name: v })}
              placeholder="Name, e.g. NPS"
              label="Asset name"
              summary={[inrShort(a.amount), `${pct1(a.rate)}/yr`, a.monthly ? `+${inrShort(a.monthly)}/mo` : null].filter(Boolean).join(" · ")}
              onRemove={() => {
                set("others", others.filter((_, j) => j !== i))
                setOpenOther(null)
              }}
            >
              <div className="grid grid-cols-2 gap-x-3 gap-y-4">
                <div className="col-span-2">
                  <Field label="Worth today" kind="inr" value={a.amount} min={0} onChange={(v) => setOther(i, { amount: v })} />
                </div>
                <Field label="Return a year" kind="pct" value={a.rate} min={-0.5} max={0.5} onChange={(v) => setOther(i, { rate: v })} />
                <Field label="Added each month" kind="inr" value={a.monthly} min={0} onChange={(v) => setOther(i, { monthly: v })} />
              </div>
            </ItemCard>
          ))}
          {others.length < MAX_OTHERS && (
            <Button
              type="button"
              variant="outline"
              className="h-11 rounded-xl"
              onClick={() => {
                set("others", [...others, { name: "", amount: 0, rate: 0.08, monthly: 0 }])
                setOpenOther(others.length)
              }}
            >
              <PlusIcon className="size-4" /> Add an asset
            </Button>
          )}
        </div>
      </fieldset>

      <button
        type="button"
        onClick={() => setMore(!more)}
        aria-expanded={more}
        className="mt-5 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-primary focus-visible:outline-2 focus-visible:outline-ring"
      >
        <ChevronDownIcon className={cn("size-4 transition-transform", more && "rotate-180")} />
        {more ? "Fewer assumptions" : "More assumptions"}
      </button>

      {more && (
        <div className="mt-3 space-y-6">
          <fieldset>
            <legend className="mb-3 text-sm font-medium">Inflation</legend>
            <div className="grid grid-cols-2 gap-x-3 gap-y-4">
              <Field label="Prices in general" kind="pct" value={value.inflation} min={0} max={0.3} onChange={(v) => set("inflation", v)} why="7%: Indian planners suggest at least 7–8%." />
              <Field label="Healthcare" kind="pct" value={value.healthInflation} min={0} max={0.3} onChange={(v) => set("healthInflation", v)} why="Medical costs tend to rise faster." />
              <Field label="Healthcare share of spending" kind="pct" value={value.healthShare} min={0} max={1} onChange={(v) => set("healthShare", v)} />
              <Field label="Plan until age" kind="age" value={value.untilAge} min={value.fiAge + 1} max={110} onChange={(v) => set("untilAge", Math.round(v))} why="Early retirees should plan for 40 years or more." />
            </div>
          </fieldset>

          <fieldset>
            <legend className="mb-3 text-sm font-medium">Returns a year</legend>
            <div className="grid grid-cols-2 gap-x-3 gap-y-4">
              {BUCKETS.map((k) => (
                <Field key={k} label={`${BUCKET_LABEL[k]}, before`} kind="pct" value={value.returns[k]} min={-0.5} max={0.5} onChange={(v) => setReturn(k, v)} why={RETURN_WHY[k]} />
              ))}
              <Field label="Everything, after you're free" kind="pct" value={value.postReturn} min={-0.5} max={0.5} onChange={(v) => set("postReturn", v)} why="8% is about 1% over inflation: a calm, mostly-debt mix." />
            </div>
          </fieldset>

          <fieldset>
            <legend className="mb-1 text-sm font-medium">The FIRE number</legend>
            <Segmented
              kind="radio"
              label="How to work out the FIRE number"
              size="sm"
              value={value.method}
              onChange={(m) => set("method", m)}
              options={[{ id: "pv", label: "Year by year" }, { id: "swr", label: "Simple rule" }]}
              className="mt-2"
            />
            <p className="mt-2 text-xs leading-snug text-muted-foreground">
              {value.method === "pv"
                ? `Adds up every year's spending until ${value.untilAge}, at the return after you're free.`
                : "Your first year's spending divided by a withdrawal rate. Indian research suggests 3–3.5%, not the American 4%."}
            </p>
            {value.method === "swr" && (
              <div className="mt-3 max-w-[50%]">
                <Field label="Withdrawal rate" kind="pct" value={value.swr} min={0.005} max={0.2} onChange={(v) => set("swr", v)} />
              </div>
            )}
          </fieldset>

          <fieldset className="min-w-0">
            <legend className="mb-1 text-sm font-medium">Big one-off costs</legend>
            <p className="mb-3 text-xs text-muted-foreground">A child's education, a wedding, a home. Before you're free they come out of your savings; after, out of the FIRE number.</p>
            <div className="space-y-2">
              {goals.map((g, i) => (
                <ItemCard
                  key={i}
                  id={`goal-${i}`}
                  open={openGoal === i}
                  onToggle={() => setOpenGoal(openGoal === i ? null : i)}
                  name={g.name}
                  onName={(v) => setGoal(i, { name: v })}
                  placeholder="Name, e.g. a wedding"
                  label="Cost name"
                  summary={`${inrShort(g.amount)} at age ${g.age} · +${pct1(g.inflation)}/yr`}
                  onRemove={() => {
                    set("goals", goals.filter((_, j) => j !== i))
                    setOpenGoal(null)
                  }}
                >
                  <div className="grid grid-cols-2 gap-x-3 gap-y-4">
                    <div className="col-span-2">
                      <Field label="Cost today" kind="inr" value={g.amount} min={0} onChange={(v) => setGoal(i, { amount: v })} />
                    </div>
                    <Field label="At your age" kind="age" value={g.age} min={value.age} max={value.untilAge - 1} onChange={(v) => setGoal(i, { age: Math.round(v) })} />
                    <Field label="Its inflation" kind="pct" value={g.inflation} min={0} max={0.3} onChange={(v) => setGoal(i, { inflation: v })} />
                  </div>
                </ItemCard>
              ))}
              {goals.length < MAX_GOALS && (
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 rounded-xl"
                  onClick={() => {
                    set("goals", [...goals, { name: "Child's education", age: Math.min(value.age + 10, value.untilAge - 1), amount: 20_00_000, inflation: EDUCATION_INFLATION }])
                    setOpenGoal(goals.length)
                  }}
                >
                  <PlusIcon className="size-4" /> Add a cost
                </Button>
              )}
            </div>
          </fieldset>

          <fieldset>
            <legend className="mb-3 text-sm font-medium">Stress test</legend>
            <div className="max-w-[50%]">
              <Field label="Equity share after you're free" kind="pct" value={value.postEquity} min={0} max={1} onChange={(v) => set("postEquity", v)} why="Early retirees in India rarely hold more than 50%." />
            </div>
          </fieldset>
        </div>
      )}
    </Panel>
  )
}

// ─── Results ────────────────────────────────────────────────────────────────────────────────────────────────────

const BAND: Record<Band, { label: string; cls: string }> = {
  ok: { label: "Likely enough", cls: "text-gain" },
  grey: { label: "A grey area", cls: "text-primary" },
  high: { label: "Likely not enough", cls: "text-loss" },
}

function Stat({ label, value, detail }: { label: string; value: React.ReactNode; detail?: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="text-[13px] text-muted-foreground">{label}</div>
      <div className="mt-1 font-mono text-lg font-semibold tracking-tight tabular-nums">{value}</div>
      {detail && <div className="mt-0.5 text-xs leading-snug text-muted-foreground">{detail}</div>}
    </div>
  )
}

/** The headline, then the one comparison that decides it: what you'd have at the target age against what you need. */
export function FireHeadline({ p }: { p: FirePlan }) {
  const x = p.inputs
  const short = p.gap > 0
  const covered = p.fireNumber > 0 ? Math.min(1, p.projected / p.fireNumber) : 1
  return (
    <section className="glass-hero rounded-[28px] p-5 sm:p-7" aria-live="polite">
      <div className="eyebrow">At your current pace</div>
      <p className="mt-2 text-lg leading-snug">
        {p.fiAge === null ? (
          <>You don't reach your FIRE number before {x.untilAge}.</>
        ) : p.fiAge === x.age ? (
          <>You could stop working <span className="text-primary">now</span>.</>
        ) : (
          <>
            You could be free at <span className="font-mono text-5xl font-semibold tracking-tight text-primary tabular-nums sm:text-6xl">{p.fiAge}</span>
            <span className="ml-2 text-muted-foreground">in {p.fiYear}</span>
          </>
        )}
      </p>

      <div className="mt-6">
        <div className="flex items-end justify-between gap-4">
          <div className="min-w-0">
            <div className="text-[13px] text-muted-foreground">You'd have at {x.fiAge}</div>
            <div className="mt-1 font-mono text-2xl font-semibold tracking-tight tabular-nums">{inrShort(p.projected)}</div>
          </div>
          <div className="min-w-0 text-right">
            <div className="text-[13px] text-muted-foreground">You need at {x.fiAge}</div>
            <div className="mt-1 font-mono text-2xl font-semibold tracking-tight text-muted-foreground tabular-nums">{inrShort(p.fireNumber)}</div>
          </div>
        </div>
        <div
          className="mt-3 h-2.5 overflow-hidden rounded-full bg-foreground/10"
          role="img"
          aria-label={`${Math.round(covered * 100)}% of the FIRE number at ${x.fiAge}`}
        >
          <div className="h-full rounded-full bg-primary" style={{ width: `${covered * 100}%` }} />
        </div>
        <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-xs">
          <span className={short ? "text-loss" : "text-gain"}>
            {short ? `${inrShort(p.gap)} short · ${Math.round(covered * 100)}% of the way` : `${inrShort(-p.gap)} to spare`}
          </span>
          <span className="text-muted-foreground">
            {inrShort(p.fireNumberToday)} in today's money · {p.multiple.toFixed(0)}× a year's spending
          </span>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          Today you're <span className="font-mono text-foreground tabular-nums">{pct1(Math.min(p.progress, 9.99))}</span> of the way, in today's money.
        </p>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-5 border-t pt-5 sm:grid-cols-3">
        <Stat
          label={`SIP to be free at ${x.fiAge}`}
          value={p.requiredSip === null ? "—" : p.requiredSip === 0 ? "None needed" : `${inr(p.requiredSip)}/mo`}
          detail={p.requiredSip ? `Rising ${pct1(x.stepUp)} a year · ${p.requiredSipFlat === null ? "—" : `${inr(p.requiredSipFlat)}/mo`} without the step-up` : undefined}
        />
        <Stat
          label="First year's withdrawal"
          value={pct1(p.withdrawalRate)}
          detail={<span className={BAND[p.band].cls}>{BAND[p.band].label} (under {pct1(SWR_BANDS.ok)} is the target)</span>}
        />
        <Stat
          label={`If you stop at ${x.fiAge}, money lasts`}
          value={p.runsOutAt === null ? `Beyond ${x.untilAge}` : `Until ${p.runsOutAt}`}
          detail={p.runsOutAt === null
            ? (p.lastsTo === null ? `Still there at ${LEDGER_MAX_AGE}` : `Runs out at ${p.lastsTo}`)
            : <span className="text-loss">{x.untilAge - p.runsOutAt} years short of {x.untilAge}</span>}
        />
      </div>
      {p.unpaidGoals > 0 && (
        <p className="mt-5 text-sm text-loss">Your savings can't cover all of your one-off costs before then ({inrShort(p.unpaidGoals)} short).</p>
      )}
    </section>
  )
}

export function LifestylePanel({ p, onPick }: { p: FirePlan; onPick: (factor: number) => void }) {
  const x = p.inputs
  const freeAt = (a: number | null) => (a === null ? `Not before ${x.untilAge}` : a === x.age ? "Free now" : `Free at ${a}`)
  return (
    <section className="glass rounded-[24px] p-4 sm:p-5" aria-labelledby="fire-lifestyle">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
        <h2 id="fire-lifestyle" className="text-sm font-medium">Lean, regular or fat</h2>
        <span className="text-xs text-muted-foreground">Spend less or more than today. Tap one to plan with it.</span>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {p.lifestyles.map((l) => {
          const on = l.factor === x.lifestyle
          return (
            <button
              key={l.id}
              type="button"
              onClick={() => onPick(l.factor)}
              aria-pressed={on}
              className={cn(
                "lift min-h-11 min-w-0 rounded-2xl p-2.5 text-left ring-1 ring-border focus-visible:outline-2 focus-visible:outline-ring sm:p-3",
                on && "ring-primary",
              )}
            >
              <div className={cn("text-sm font-medium", on && "text-primary")}>{l.label}</div>
              <div className="font-mono text-xs text-muted-foreground tabular-nums">{inrShort(x.expenses * l.factor)}/mo</div>
              <div className="mt-2 font-mono text-sm font-semibold tabular-nums sm:text-base">{inrShort(l.fireNumber)}</div>
              <div className="text-xs text-muted-foreground">{freeAt(l.fiAge)}</div>
            </button>
          )
        })}
      </div>
    </section>
  )
}

const chartConfig = {
  balance: { label: "Your money", color: "var(--primary)" },
  needed: { label: "Needed", color: "var(--muted-foreground)" },
} satisfies ChartConfig

export function CorpusChart({ p }: { p: FirePlan }) {
  const needed = new Map(p.needed.map((n) => [n.age, n.value]))
  const data = p.rows.map((r) => ({ age: r.age + 1, balance: Math.round(r.balance), needed: needed.has(r.age + 1) ? Math.round(needed.get(r.age + 1)!) : null }))
  data.unshift({ age: p.inputs.age, balance: Math.round(investedToday(p.inputs)), needed: null })
  // the corpus needed at FI age itself
  const atFi = data.find((d) => d.age === p.inputs.fiAge)
  if (atFi) atFi.needed = Math.round(p.fireNumber)
  return (
    <Panel
      title="Your money over the years"
      aside={
        <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
          <span className="flex items-center gap-1.5"><span className="h-0.5 w-3 rounded-full bg-primary" />Your money</span>
          <span className="flex items-center gap-1.5"><span className="w-3 border-t border-dashed border-muted-foreground" />Needed after {p.inputs.fiAge}</span>
        </span>
      }
    >
      <ChartContainer config={chartConfig} className="aspect-auto h-[260px] w-full">
        <ComposedChart data={data} margin={{ left: 4, right: 8, top: 8, bottom: 0 }}>
          <defs>
            <linearGradient id="fireFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-balance)" stopOpacity={0.28} />
              <stop offset="100%" stopColor="var(--color-balance)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} strokeDasharray="2 4" />
          <XAxis dataKey="age" tickLine={false} axisLine={false} tickMargin={10} minTickGap={24} />
          <YAxis width={60} tickLine={false} axisLine={false} tickMargin={6} tickFormatter={axisInr} tickCount={4} />
          <ReferenceLine x={p.inputs.fiAge} stroke="var(--border)" strokeDasharray="3 3" />
          <ChartTooltip
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null
              const d = payload[0]!.payload as (typeof data)[number]
              return (
                <div className="rounded-lg border bg-popover px-3 py-2 text-sm shadow-md">
                  <div className="text-muted-foreground">At {d.age}</div>
                  <div className="font-semibold">{inr(d.balance)}</div>
                  {d.needed != null && <div className="text-muted-foreground">needed {inr(d.needed)}</div>}
                </div>
              )
            }}
          />
          <Area dataKey="balance" type="monotone" stroke="var(--color-balance)" strokeWidth={2} fill="url(#fireFill)" isAnimationActive={false} />
          <Line dataKey="needed" type="monotone" stroke="var(--color-needed)" strokeDasharray="4 4" strokeWidth={1.5} dot={false} connectNulls={false} isAnimationActive={false} />
        </ComposedChart>
      </ChartContainer>
      <p className="mt-2 text-xs text-muted-foreground">In the rupees of each year, so later amounts look bigger than they'll feel. One-off costs show as dips.</p>
    </Panel>
  )
}

const years = (n: number) => `${n} ${n === 1 ? "year" : "years"}`

/** Each what-if in plain words: what happens, and the number behind it. */
function scenarioText(s: Scenario, x: FireInputs): { title: string; detail: string } {
  if (s.id === "inflation") return { title: "Prices rise faster", detail: `Inflation of ${pct1(x.inflation + 0.01)} a year instead of ${pct1(x.inflation)}.` }
  if (s.id === "returns") return { title: "Your investments earn less", detail: "Every return 2% a year lower than you set, before and after you stop." }
  if (s.id === "bad-year") return { title: "Markets crash just as you stop", detail: "Your money falls 25% in your first year after you stop, then grows normally again." }
  const rate = Number(s.id.replace("step-", "")) / 100
  if (rate === 0) return { title: "You stop raising your SIP", detail: `It stays at ${inr(x.sip)} a month instead of rising ${pct1(x.stepUp)} a year.` }
  return rate > x.stepUp
    ? { title: "You raise your SIP faster", detail: `By ${pct1(rate)} a year instead of ${pct1(x.stepUp)}.` }
    : { title: "You raise your SIP more slowly", detail: `By ${pct1(rate)} a year instead of ${pct1(x.stepUp)}.` }
}

type Change = { text: string; tone: "gain" | "loss" | "same" }
const TONE = { gain: "text-gain", loss: "text-loss", same: "text-muted-foreground" } as const

/** "When you could stop": an earlier age is better. null = not before plan-until. */
function stopChange(s: number | null, base: number | null): Change {
  if (s === base) return { text: "No change", tone: "same" }
  if (base === null) return { text: "Now within reach", tone: "gain" }
  if (s === null) return { text: "Out of reach", tone: "loss" }
  return s > base ? { text: `${years(s - base)} later`, tone: "loss" } : { text: `${years(base - s)} sooner`, tone: "gain" }
}

/** "Money lasts until": a later age is better. null = lasts past plan-until. */
function lastChange(s: number | null, base: number | null, until: number): Change {
  const d = (s ?? until) - (base ?? until)
  if (d === 0) return { text: "No change", tone: "same" }
  return d < 0 ? { text: `${years(-d)} less`, tone: "loss" } : { text: `${years(d)} more`, tone: "gain" }
}

function Outcome({ label, value, change }: { label: string; value: string; change?: Change }) {
  return (
    <div className="min-w-0">
      <div className="text-xs text-muted-foreground sm:hidden">{label}</div>
      <div className="font-mono text-sm font-medium tabular-nums">{value}</div>
      {change && <div className={cn("text-xs", TONE[change.tone])}>{change.text}</div>}
    </div>
  )
}

/**
 * The what-ifs, each set against the plan as it is (the way retirement planners compare scenarios with a baseline):
 * what happens in plain words, then the two answers that matter and how much they move.
 */
export function ScenarioPanel({ list, p }: { list: Scenario[]; p: FirePlan }) {
  const x = p.inputs
  const stopLabel = "You could stop working at"
  const lastLabel = `If you stop at ${x.fiAge}, money lasts`
  const stopAt = (a: number | null) => (a === null ? `Not before ${x.untilAge}` : a === x.age ? "Now" : `Age ${a}`)
  const lastsTo = (a: number | null) => (a === null ? `Beyond ${x.untilAge}` : `Until ${a}`)
  const groups = [
    { title: "If things go worse than you planned", items: list.filter((s) => !s.id.startsWith("step-")) },
    { title: "If you change how fast your SIP grows", items: list.filter((s) => s.id.startsWith("step-")) },
  ].filter((g) => g.items.length > 0)
  const grid = "grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)] sm:items-center"
  return (
    <Panel title="What if">
      <p className="text-sm text-muted-foreground">Your plan assumes everything goes as you've set it. Here's how it changes if something doesn't.</p>
      <div className={cn(grid, "mt-4 hidden px-3 text-xs text-muted-foreground sm:grid")} aria-hidden>
        <span />
        <span>{stopLabel}</span>
        <span>{lastLabel}</span>
      </div>
      <div className={cn(grid, "mt-2 rounded-2xl bg-surface-2 px-3 py-3")}>
        <div className="col-span-2 sm:col-span-1">
          <div className="text-sm font-medium">Your plan as it is</div>
        </div>
        <Outcome label={stopLabel} value={stopAt(p.fiAge)} />
        <Outcome label={lastLabel} value={lastsTo(p.runsOutAt)} />
      </div>
      {groups.map((g) => (
        <section key={g.title} className="mt-5">
          <h3 className="mb-2 text-sm font-medium">{g.title}</h3>
          <ul className="space-y-2">
            {g.items.map((s) => {
              const t = scenarioText(s, x)
              return (
                <li key={s.id} className={cn(grid, "rounded-2xl px-3 py-3 ring-1 ring-border")}>
                  <div className="col-span-2 min-w-0 sm:col-span-1">
                    <div className="text-sm font-medium">{t.title}</div>
                    <div className="text-xs leading-snug text-muted-foreground">{t.detail}</div>
                  </div>
                  <Outcome label={stopLabel} value={stopAt(s.fiAge)} change={stopChange(s.fiAge, p.fiAge)} />
                  <Outcome label={lastLabel} value={lastsTo(s.runsOutAt)} change={lastChange(s.runsOutAt, p.runsOutAt, x.untilAge)} />
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </Panel>
  )
}

/** Every year from now until the money runs out (past plan-until while it lasts). */
export function YearTable({ p }: { p: FirePlan }) {
  const [open, setOpen] = useState(true)
  const x = p.inputs
  const ranOut = p.lastsTo !== null
  const last = p.ledger.at(-1)
  const today = (v: number, age: number) => v / (1 + x.inflation) ** (age + 1 - x.age)
  const summary = p.lastsTo === null
    ? <>Lasts past {LEDGER_MAX_AGE}</>
    : p.lastsTo < x.untilAge
      ? <span className="text-loss">Runs out at {p.lastsTo}, {x.untilAge - p.lastsTo} years before {x.untilAge}</span>
      : <>Lasts until {p.lastsTo}</>
  // Same spacing as the app's other tables: flush left and right, the same gap between every column.
  const th = "h-10 px-3 text-right text-xs font-medium text-muted-foreground"
  const td = "px-3 py-2.5 text-right"
  // Phones show 4 columns, wider screens 8: a cell spanning more columns than there are adds empty ones.
  const divider = (label: React.ReactNode, cls?: string) => {
    const c = cn("pt-4 pb-2 pl-0 font-sans text-xs font-medium text-muted-foreground", cls)
    return (
      <tr className="border-b">
        <td colSpan={4} className={cn(c, "sm:hidden")}>{label}</td>
        <td colSpan={8} className={cn(c, "hidden sm:table-cell")}>{label}</td>
      </tr>
    )
  }
  return (
    <section className="glass rounded-[24px] p-5 sm:p-6">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-11 w-full items-center justify-between gap-3 text-left">
        <span className="min-w-0">
          <h2 className="text-base font-semibold tracking-tight">Year by year</h2>
          <span className="block text-xs text-muted-foreground">{summary}, retiring at {x.fiAge}</span>
        </span>
        <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground transition-transform data-[open=true]:rotate-180" data-open={open} />
      </button>
      {open && (
        <>
          <div className="mt-3 max-h-[520px] overflow-auto">
            <table className="w-full table-fixed text-sm">
              <thead className="sticky top-0 z-10 bg-card shadow-[inset_0_-1px_0_var(--border)]">
                <tr>
                  <th className={cn(th, "w-12 pl-0 text-left")}>Age</th>
                  <th className={cn(th, "hidden w-16 text-left sm:table-cell")}>Year</th>
                  <th className={cn(th, "hidden sm:table-cell")}>Start</th>
                  <th className={cn(th, "hidden sm:table-cell")}>Added</th>
                  <th className={cn(th, "hidden sm:table-cell")}>Growth</th>
                  <th className={th}>Taken out</th>
                  <th className={th}>Year end</th>
                  <th className={cn(th, "pr-0")}>Today's ₹</th>
                </tr>
              </thead>
              <tbody className="font-mono tabular-nums">
                {p.ledger.map((r) => {
                  const out = r.phase === "fi" ? r.withdrawal : r.goal - r.unpaid
                  const isLast = ranOut && r === last
                  return (
                    <Fragment key={r.age}>
                      {r.age === x.age && r.phase === "build" && divider(`Saving and investing, until ${x.fiAge}`)}
                      {r.age === x.fiAge && divider(<span className="text-primary">Living off your money, from {x.fiAge}</span>)}
                      {r.age === x.untilAge && divider(`Past your plan (until ${x.untilAge})`)}
                      <tr className={cn("border-b", r.age >= x.untilAge && !isLast && "text-muted-foreground")}>
                        <td className="py-2.5 pr-3 pl-0">{r.age}</td>
                        <td className="hidden px-3 py-2.5 text-muted-foreground sm:table-cell">{p.year + (r.age - x.age)}</td>
                        <td className={cn(td, "hidden sm:table-cell")}>{inrShort(r.start)}</td>
                        <td className={cn(td, "hidden sm:table-cell")}>{r.paidIn ? inrShort(r.paidIn) : "—"}</td>
                        <td className={cn(td, "hidden sm:table-cell", r.growth < -0.5 && "text-loss")}>{Math.abs(r.growth) >= 0.5 ? signed(r.growth, inrShort) : "—"}</td>
                        <td className={cn(td, r.unpaid > 0.5 && "text-loss")}>{out >= 0.5 ? inrShort(out) : "—"}</td>
                        <td className={cn(td, isLast && "text-loss")}>{inrShort(r.balance)}</td>
                        <td className={cn(td, "pr-0 text-muted-foreground")}>{inrShort(today(r.balance, r.age))}</td>
                      </tr>
                    </Fragment>
                  )
                })}
                {ranOut && divider(`Money runs out at ${p.lastsTo}`, "border-0 text-loss")}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs leading-snug text-muted-foreground">
            <span className="hidden sm:inline">Added: SIP, EPF and your other assets' monthly additions. Growth: what the year's returns added. </span>Taken out: one-off costs while saving, then each year's spending.
            Today's ₹: the year-end amount with {pct1(x.inflation)} inflation taken off.
            {ranOut && " Red means that year's spending couldn't be paid in full."}
          </p>
        </>
      )}
    </section>
  )
}

export function AssumptionsPanel({ x }: { x: FireInputs }) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Panel title="What this assumes">
        <ul className="space-y-1.5 text-sm leading-relaxed [&_li]:ml-4 [&_li]:list-disc [&_li]:pl-1">
          <li>Fixed returns every year: {pct1(x.returns.equity)} on equity before you're free and {pct1(x.postReturn)} on everything after.</li>
          <li>Prices rise {pct1(x.inflation)} a year, healthcare {pct1(x.healthInflation)}.</li>
          <li>SIPs go in at the start of each month and rise {pct1(x.stepUp)} a year. So does the EPF contribution.</li>
          <li>EPF and PPF can be withdrawn when you're free (five years of service, PPF matured).</li>
          {x.others.length > 0 && <li>Your other assets earn the return you set every year, and their monthly additions stay the same.</li>}
          <li>The money has to last until you're {x.untilAge}.</li>
        </ul>
      </Panel>
      <Panel title="What this doesn't cover">
        <ul className="space-y-1.5 text-sm leading-relaxed [&_li]:ml-4 [&_li]:list-disc [&_li]:pl-1">
          <li>Tax on withdrawals: capital gains on equity above ₹1.25 lakh a year, and slab tax on debt and FD gains.</li>
          <li>Bad years early on. The stress test gives a rough idea.</li>
          <li>EPF withdrawn before five years of service (taxable), and PPF before it matures.</li>
          <li>Pensions, rent or other income after you stop working.</li>
        </ul>
      </Panel>
    </div>
  )
}

// ─── Stress test ────────────────────────────────────────────────────────────────────────────────────────────────

const stressConfig = { p50: { label: "Middle", color: "var(--primary)" }, band: { label: "Range", color: "var(--primary)" } } satisfies ChartConfig

export function StressPanel({ inputs }: { inputs: FireInputs }) {
  // 1,000 paths take a few tens of milliseconds: worked out after typing settles, not on every key.
  const deferred = useDeferredValue(inputs)
  const r = useMemo(() => stressTest(deferred), [deferred])
  const data = r.bands.map((b) => ({ age: b.age + 1, p50: Math.round(b.p50), band: [Math.round(b.p10), Math.round(b.p90)] as [number, number] }))
  const share = r.success
  return (
    <Panel title="Stress test" aside="Illustrative">
      <p className="text-lg leading-snug">
        In <span className={cn("font-mono text-3xl font-semibold tabular-nums", share >= 0.85 ? "text-gain" : share >= 0.6 ? "text-primary" : "text-loss")}>{Math.round(share * 100)}%</span> of{" "}
        {r.paths.toLocaleString("en-IN")} made-up futures, the money lasts until {inputs.untilAge}.
      </p>
      <p className="mt-2 text-sm text-muted-foreground">
        Each future draws a different return every year: equity swings about 18% a year around {pct1(inputs.returns.equity)}, debt about 2%. EPF, PPF, gold and your
        other assets keep their fixed rates. After {inputs.fiAge} it's {pct1(inputs.postEquity)} equity. Real markets don't follow a formula, so treat this as a feel for the risk, not a forecast.
      </p>
      <ChartContainer config={stressConfig} className="mt-4 aspect-auto h-[240px] w-full">
        <ComposedChart data={data} margin={{ left: 4, right: 8, top: 8, bottom: 0 }}>
          <CartesianGrid vertical={false} strokeDasharray="2 4" />
          <XAxis dataKey="age" tickLine={false} axisLine={false} tickMargin={10} minTickGap={24} />
          <YAxis width={60} tickLine={false} axisLine={false} tickMargin={6} tickFormatter={axisInr} tickCount={4} />
          <ReferenceLine x={inputs.fiAge} stroke="var(--border)" strokeDasharray="3 3" />
          <ChartTooltip
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null
              const d = payload[0]!.payload as (typeof data)[number]
              return (
                <div className="rounded-lg border bg-popover px-3 py-2 text-sm shadow-md">
                  <div className="text-muted-foreground">At {d.age}</div>
                  <div className="font-semibold">{inr(d.p50)} in the middle</div>
                  <div className="text-muted-foreground">{inrShort(d.band[0])} to {inrShort(d.band[1])} in 8 of 10</div>
                </div>
              )
            }}
          />
          <Area dataKey="band" type="monotone" stroke="none" fill="var(--color-band)" fillOpacity={0.16} isAnimationActive={false} />
          <Line dataKey="p50" type="monotone" stroke="var(--color-p50)" strokeWidth={2} dot={false} isAnimationActive={false} />
        </ComposedChart>
      </ChartContainer>
      <p className="mt-2 text-xs text-muted-foreground">The line is the middle future; the shaded band holds 8 in 10 of them.</p>
    </Panel>
  )
}

export type ResultView = "plan" | "stress"

/** The results column: plan or stress test. */
export function FireResults({ p, list, view, onView, onLifestyle, footer }: {
  p: FirePlan
  list: Scenario[]
  view: ResultView
  onView: (v: ResultView) => void
  onLifestyle: (f: number) => void
  footer?: React.ReactNode
}) {
  return (
    <div className="min-w-0 space-y-4">
      <Segmented
        kind="radio"
        label="Results"
        value={view}
        onChange={onView}
        options={[{ id: "plan", label: "Your plan" }, { id: "stress", label: "Stress test" }]}
      />
      {view === "plan" ? (
        <>
          <LifestylePanel p={p} onPick={onLifestyle} />
          <FireHeadline p={p} />
          {footer}
          <CorpusChart p={p} />
          <ScenarioPanel list={list} p={p} />
          <YearTable p={p} />
        </>
      ) : (
        <StressPanel inputs={p.inputs} />
      )}
    </div>
  )
}

