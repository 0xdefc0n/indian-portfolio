// The FIRE calculator's screens (plan §21.3, M27), shared by the public /fire page and the signed-in FIRE tab. All the
// maths is in lib/fire.ts and runs here, in the browser: nothing typed is sent anywhere. Design system v2 (plan §13):
// glass panels, the gold accent, existing gain/loss colours; no new colours or components.
import { ChevronDownIcon, PlusIcon, Trash2Icon } from "lucide-react"
import { useDeferredValue, useId, useMemo, useState } from "react"
import { Area, CartesianGrid, ComposedChart, Line, ReferenceLine, XAxis, YAxis } from "recharts"

import { Panel } from "@/components/panel"
import { Button } from "@/components/ui/button"
import { type ChartConfig, ChartContainer, ChartTooltip } from "@/components/ui/chart"
import { Input } from "@/components/ui/input"
import { Segmented } from "@/components/ui/segmented"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
  type Band, BUCKETS, type Bucket, EDUCATION_INFLATION, type FireInputs, type FirePlan, MAX_GOALS, type Scenario,
  stressTest, SWR_BANDS,
} from "@/lib/fire"
import { inr, inrShort } from "@/lib/format"
import { cn } from "@/lib/utils"

const pct1 = (v: number) => `${(Math.round(v * 1000) / 10).toLocaleString("en-IN")}%`

// ─── Inputs ─────────────────────────────────────────────────────────────────────────────────────────────────────

type Kind = "inr" | "pct" | "age"
const shown = (v: number, kind: Kind) => (kind === "pct" ? String(Math.round(v * 10_000) / 100) : String(Math.round(v)))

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
          onFocus={() => setTyping(shown(value, kind))}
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

          <fieldset>
            <legend className="mb-1 text-sm font-medium">Big one-off costs</legend>
            <p className="mb-3 text-xs text-muted-foreground">A child's education, a wedding, a home. Before you're free they come out of your savings; after, out of the FIRE number.</p>
            <div className="space-y-4">
              {goals.map((g, i) => (
                <div key={i} className="rounded-2xl p-3 ring-1 ring-border">
                  <div className="mb-3 flex items-center gap-2">
                    <label className="sr-only" htmlFor={`goal-${i}`}>Goal name</label>
                    <Input id={`goal-${i}`} value={g.name} maxLength={40} onChange={(e) => setGoal(i, { name: e.target.value })} className="h-11 flex-1 rounded-xl" />
                    <Button type="button" variant="ghost" size="icon" className="size-11 rounded-xl" aria-label={`Remove ${g.name}`} onClick={() => set("goals", goals.filter((_, j) => j !== i))}>
                      <Trash2Icon className="size-4" />
                    </Button>
                  </div>
                  <div className="grid grid-cols-3 gap-x-3">
                    <Field label="At your age" kind="age" value={g.age} min={value.age} max={value.untilAge - 1} onChange={(v) => setGoal(i, { age: Math.round(v) })} />
                    <Field label="Cost today" kind="inr" value={g.amount} min={0} onChange={(v) => setGoal(i, { amount: v })} />
                    <Field label="Its inflation" kind="pct" value={g.inflation} min={0} max={0.3} onChange={(v) => setGoal(i, { inflation: v })} />
                  </div>
                </div>
              ))}
              {goals.length < MAX_GOALS && (
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 rounded-xl"
                  onClick={() => set("goals", [...goals, { name: "Child's education", age: Math.min(value.age + 10, value.untilAge - 1), amount: 20_00_000, inflation: EDUCATION_INFLATION }])}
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
  ok: { label: "likely enough", cls: "text-gain" },
  grey: { label: "a grey area", cls: "text-primary" },
  high: { label: "likely not enough", cls: "text-loss" },
}

function Stat({ label, value, detail, className }: { label: string; value: React.ReactNode; detail?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("min-w-0", className)}>
      <div className="eyebrow">{label}</div>
      <div className="mt-1 font-mono text-xl font-semibold tracking-tight tabular-nums">{value}</div>
      {detail && <div className="mt-0.5 text-xs leading-snug text-muted-foreground">{detail}</div>}
    </div>
  )
}

const ageText = (a: number | null, until: number) => (a === null ? `not before ${until}` : String(a))

/** The headline and the key numbers. */
export function FireHeadline({ p }: { p: FirePlan }) {
  const x = p.inputs
  const short = p.gap > 0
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
      <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3">
        <Stat label={`FIRE number at ${x.fiAge}`} value={inrShort(p.fireNumber)} detail={`${inrShort(p.fireNumberToday)} in today's money · ${p.multiple.toFixed(0)}× a year's spending`} />
        <Stat
          label={`You'd have at ${x.fiAge}`}
          value={inrShort(p.projected)}
          detail={<span className={short ? "text-loss" : "text-gain"}>{short ? `${inrShort(p.gap)} short` : `${inrShort(-p.gap)} to spare`}</span>}
        />
        <Stat
          label={`SIP to be free at ${x.fiAge}`}
          value={p.requiredSip === null ? "—" : p.requiredSip === 0 ? "None needed" : `${inr(p.requiredSip)}/mo`}
          detail={p.requiredSip ? `rising ${pct1(x.stepUp)} a year · ${p.requiredSipFlat === null ? "—" : inr(p.requiredSipFlat)} without the step-up` : undefined}
        />
        <Stat
          label="First year's withdrawal"
          value={pct1(p.withdrawalRate)}
          detail={<span className={BAND[p.band].cls}>{BAND[p.band].label} (under {pct1(SWR_BANDS.ok)} is the target)</span>}
        />
        <Stat label={`Retiring at ${x.fiAge}, money lasts`} value={p.runsOutAt === null ? `past ${x.untilAge}` : `to ${p.runsOutAt}`} detail={p.runsOutAt === null ? undefined : <span className="text-loss">{x.untilAge - p.runsOutAt} years short</span>} />
        <Stat
          label="Progress today"
          value={pct1(Math.min(p.progress, 9.99))}
          detail={
            <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-surface-2" aria-hidden>
              <span className="block h-full rounded-full bg-primary" style={{ width: `${Math.min(100, p.progress * 100)}%` }} />
            </span>
          }
        />
      </div>
      {p.unpaidGoals > 0 && (
        <p className="mt-5 text-sm text-loss">Your savings can't cover all of your one-off costs before then ({inrShort(p.unpaidGoals)} short).</p>
      )}
    </section>
  )
}

export function LifestylePanel({ p, onPick }: { p: FirePlan; onPick: (factor: number) => void }) {
  return (
    <Panel title="Lean, regular or fat" aside="The same plan at 70%, 100% and 150% of your spending">
      <div className="grid grid-cols-3 gap-2">
        {p.lifestyles.map((l) => {
          const on = l.factor === p.inputs.lifestyle
          return (
            <button
              key={l.id}
              type="button"
              onClick={() => onPick(l.factor)}
              aria-pressed={on}
              className={cn(
                "lift min-h-11 rounded-2xl p-3 text-left ring-1 ring-border focus-visible:outline-2 focus-visible:outline-ring",
                on && "ring-primary",
              )}
            >
              <div className={cn("text-sm font-medium", on && "text-primary")}>{l.label}</div>
              <div className="mt-1 font-mono text-base font-semibold tabular-nums">{inrShort(l.fireNumber)}</div>
              <div className="text-xs text-muted-foreground">free at {ageText(l.fiAge, p.inputs.untilAge)}</div>
            </button>
          )
        })}
      </div>
    </Panel>
  )
}

const chartConfig = {
  balance: { label: "Your money", color: "var(--primary)" },
  needed: { label: "Needed", color: "var(--muted-foreground)" },
} satisfies ChartConfig

export function CorpusChart({ p }: { p: FirePlan }) {
  const needed = new Map(p.needed.map((n) => [n.age, n.value]))
  const data = p.rows.map((r) => ({ age: r.age + 1, balance: Math.round(r.balance), needed: needed.has(r.age + 1) ? Math.round(needed.get(r.age + 1)!) : null }))
  data.unshift({ age: p.inputs.age, balance: Math.round(BUCKETS.reduce((s, k) => s + p.inputs.invested[k], 0)), needed: null })
  // the corpus needed at FI age itself
  const atFi = data.find((d) => d.age === p.inputs.fiAge)
  if (atFi) atFi.needed = Math.round(p.fireNumber)
  return (
    <Panel title="Your money over the years" aside={<span><span className="text-primary">━</span> projected · <span>┅</span> needed after {p.inputs.fiAge}</span>}>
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
          <YAxis width={60} tickLine={false} axisLine={false} tickMargin={6} tickFormatter={(v: number) => inrShort(v)} tickCount={4} />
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

export function ScenarioPanel({ list, p }: { list: Scenario[]; p: FirePlan }) {
  return (
    <Panel title="What if" aside="Free at · money lasts, retiring at your target">
      <ul className="grid gap-2 sm:grid-cols-2">
        {list.map((s) => {
          const later = (s.fiAge ?? 999) > (p.fiAge ?? 999)
          return (
            <li key={s.id} className="flex min-h-11 items-center justify-between gap-3 rounded-2xl px-3 py-2.5 ring-1 ring-border">
              <span className="text-sm">{s.label}</span>
              <span className="text-right font-mono text-sm tabular-nums">
                <span className={later ? "text-loss" : (s.fiAge ?? 999) < (p.fiAge ?? 999) ? "text-gain" : undefined}>{ageText(s.fiAge, p.inputs.untilAge)}</span>
                <span className="text-muted-foreground"> · </span>
                <span className={s.runsOutAt === null ? undefined : "text-loss"}>{s.runsOutAt === null ? `past ${p.inputs.untilAge}` : `to ${s.runsOutAt}`}</span>
              </span>
            </li>
          )
        })}
      </ul>
    </Panel>
  )
}

export function YearTable({ p }: { p: FirePlan }) {
  const [open, setOpen] = useState(false)
  return (
    <section className="glass rounded-[24px] p-5 sm:p-6">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-11 w-full items-center justify-between text-left">
        <h2 className="text-base font-semibold tracking-tight">Year by year</h2>
        <ChevronDownIcon className={cn("size-4 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="mt-3 max-h-[480px] overflow-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Age</TableHead>
                <TableHead className="text-right">Paid in</TableHead>
                <TableHead className="text-right">One-off</TableHead>
                <TableHead className="text-right">Taken out</TableHead>
                <TableHead className="text-right">Year end</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="font-mono tabular-nums">
              {p.rows.map((r) => (
                <TableRow key={r.age} className={r.age === p.inputs.fiAge ? "bg-surface-2" : undefined}>
                  <TableCell>{r.age}</TableCell>
                  <TableCell className="text-right">{r.paidIn ? inrShort(r.paidIn) : "—"}</TableCell>
                  <TableCell className="text-right">{r.goal ? inrShort(r.goal) : "—"}</TableCell>
                  <TableCell className={cn("text-right", r.unpaid > 0.5 && "text-loss")}>{r.withdrawal ? inrShort(r.withdrawal) : "—"}</TableCell>
                  <TableCell className="text-right">{inrShort(r.balance)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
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
        Each future draws a different return every year: equity swings about 18% a year around {pct1(inputs.returns.equity)}, debt about 2%. EPF, PPF and gold keep
        their fixed rates. After {inputs.fiAge} it's {pct1(inputs.postEquity)} equity. Real markets don't follow a formula, so treat this as a feel for the risk, not a forecast.
      </p>
      <ChartContainer config={stressConfig} className="mt-4 aspect-auto h-[240px] w-full">
        <ComposedChart data={data} margin={{ left: 4, right: 8, top: 8, bottom: 0 }}>
          <CartesianGrid vertical={false} strokeDasharray="2 4" />
          <XAxis dataKey="age" tickLine={false} axisLine={false} tickMargin={10} minTickGap={24} />
          <YAxis width={60} tickLine={false} axisLine={false} tickMargin={6} tickFormatter={(v: number) => inrShort(v)} tickCount={4} />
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
          <FireHeadline p={p} />
          {footer}
          <CorpusChart p={p} />
          <ScenarioPanel list={list} p={p} />
          <LifestylePanel p={p} onPick={onLifestyle} />
          <YearTable p={p} />
        </>
      ) : (
        <StressPanel inputs={p.inputs} />
      )}
    </div>
  )
}

