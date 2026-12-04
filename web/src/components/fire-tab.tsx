// The signed-in FIRE tab (plan §21.3, M27): the same calculator as /fire, filled in from the portfolio already in the
// browser (snapshot holdings and SIPs, manual assets). The user types the rest. "Save" keeps only their own inputs
// and any portfolio number they typed over, sealed with the household key (/api/fire); never holdings.
import { useEffect, useMemo, useState } from "react"
import { toast } from "sonner"

import { AssumptionsPanel, FireInputsPanel, FireResults, type PortfolioSource, type ResultView } from "@/components/fire-calculator"
import { Panel } from "@/components/panel"
import { Button } from "@/components/ui/button"
import { track } from "@/lib/analytics"
import { api, type SavedFirePlan, SignedOut } from "@/lib/api"
import { type Buckets, DEFAULTS, type FireInputs, plan, sanitize, scenarios } from "@/lib/fire"
import { NOT_ADVICE_FIRE } from "@/lib/fire-content"
import { equityShare, type HoldingLike, type ManualLike, prefill, type SipLike } from "@/lib/fire-portfolio"

type Overrides = SavedFirePlan["overrides"]
const NO_OVERRIDES: Overrides = { invested: null, sip: null, epfMonthly: null }
const STEP_UPS = [0, 0.05, 0.15]

/** The user's own inputs: everything except the numbers the portfolio fills in. */
const own = (x: FireInputs): SavedFirePlan["inputs"] => {
  const { invested: _i, sip: _s, epfMonthly: _e, ...rest } = x
  return rest
}

/** `whose`: "your", "the family's" or "Asha's". */
export function FireTab({ holdings, manual, sips, whose }: { holdings: HoldingLike[]; manual: ManualLike[]; sips: SipLike[]; whose: string }) {
  const filled = useMemo(() => prefill(holdings, manual, sips), [holdings, manual, sips])
  const [mine, setMine] = useState<SavedFirePlan["inputs"]>(() => own(DEFAULTS))
  const [overrides, setOverrides] = useState<Overrides>(NO_OVERRIDES)
  const [saved, setSaved] = useState<{ at: number | null; text: string } | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [view, setView] = useState<ResultView>("plan")

  useEffect(() => {
    api.firePlan().then(
      (r) => {
        if (r.plan) {
          const inputs = own(sanitize({ ...DEFAULTS, ...r.plan.inputs }))
          const o = { ...NO_OVERRIDES, ...r.plan.overrides }
          setMine(inputs)
          setOverrides(o)
          setSaved({ at: r.updated_at, text: JSON.stringify({ inputs, overrides: o }) })
        }
        setLoaded(true)
      },
      (e: Error) => {
        if (!(e instanceof SignedOut)) toast.error("Couldn't load your saved plan. You can still use the calculator.")
        setLoaded(true)
      },
    )
  }, [])

  const x = useMemo(
    () => sanitize({
      ...DEFAULTS,
      ...mine,
      invested: overrides.invested ?? filled.invested,
      sip: overrides.sip ?? filled.sip,
      epfMonthly: overrides.epfMonthly ?? filled.epfMonthly,
    }),
    [mine, overrides, filled],
  )
  const p = useMemo(() => plan(x), [x])
  const list = useMemo(() => scenarios(x, { stepUps: STEP_UPS }), [x])

  const onChange = (next: FireInputs) => {
    setMine(own(next))
    setOverrides((o) => ({
      invested: o.invested ? next.invested : sameBuckets(next.invested, filled.invested) ? null : next.invested,
      sip: o.sip !== null || next.sip !== filled.sip ? next.sip : null,
      epfMonthly: o.epfMonthly !== null || next.epfMonthly !== filled.epfMonthly ? next.epfMonthly : null,
    }))
  }
  const source: PortfolioSource = {
    invested: overrides.invested === null,
    sip: overrides.sip === null,
    epfMonthly: overrides.epfMonthly === null,
    label: `from ${whose} portfolio`,
    onReset: () => setOverrides(NO_OVERRIDES),
  }

  const current = JSON.stringify({ inputs: mine, overrides })
  const dirty = loaded && current !== (saved?.text ?? JSON.stringify({ inputs: own(DEFAULTS), overrides: NO_OVERRIDES }))
  const save = async () => {
    setBusy(true)
    try {
      const r = await api.saveFirePlan({ v: 1, inputs: mine, overrides })
      setSaved({ at: r.updated_at, text: current })
      track("fire_plan_saved")
      toast.success("Plan saved")
    } catch (e) {
      if (!(e instanceof SignedOut)) toast.error("Couldn't save the plan. Try again.")
    } finally {
      setBusy(false)
    }
  }
  const remove = async () => {
    setBusy(true)
    try {
      await api.deleteFirePlan()
      setSaved(null)
      setMine(own(DEFAULTS))
      setOverrides(NO_OVERRIDES)
      toast.success("Saved plan deleted")
    } catch (e) {
      if (!(e instanceof SignedOut)) toast.error("Couldn't delete the plan. Try again.")
    } finally {
      setBusy(false)
    }
  }

  const eq = equityShare(x.invested)
  const nothing = filled.counts.holdings + filled.counts.manual === 0

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:items-start">
        <div className="space-y-4 lg:sticky lg:top-4">
          <FireInputsPanel value={x} onChange={onChange} split source={source} />
          <div className="flex flex-wrap items-center gap-3">
            <Button className="h-11 rounded-xl px-5" disabled={!loaded || busy || !dirty} onClick={save}>
              {saved ? "Save changes" : "Save plan"}
            </Button>
            {saved && (
              <Button variant="outline" className="h-11 rounded-xl px-4" disabled={busy} onClick={remove}>
                Delete saved plan
              </Button>
            )}
            <span className="text-xs text-muted-foreground">
              {saved?.at ? `Saved ${new Date(saved.at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}. ` : ""}
              Only your own numbers are saved, encrypted with your family's key.
            </span>
          </div>
        </div>
        <FireResults
          p={p}
          list={list}
          view={view}
          onView={setView}
          onLifestyle={(f) => onChange({ ...x, lifestyle: f })}
          footer={
            <Panel title="Your mix">
              {nothing ? (
                <p className="text-sm text-muted-foreground">Nothing in the portfolio yet, so the numbers start at zero. Upload a statement, or type your own.</p>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Equity is <span className="font-mono text-foreground tabular-nums">{Math.round(eq * 100)}%</span> of what you could sell today
                  (hybrid funds count as 65% equity). The stress test assumes{" "}
                  <span className="font-mono text-foreground tabular-nums">{Math.round(x.postEquity * 100)}%</span> after you're free
                  {eq > x.postEquity + 0.1 ? ", so most early retirees would move some of it into debt by then." : "."}
                  {filled.counts.sips > 0 &&
                    (filled.counts.sips === 1
                      ? " The monthly SIP is the one SIP running in your statements."
                      : ` The monthly SIP adds up the ${filled.counts.sips} SIPs running in your statements.`)}
                </p>
              )}
            </Panel>
          }
        />
      </div>
      <AssumptionsPanel x={x} />
      <p className="text-xs text-muted-foreground">{NOT_ADVICE_FIRE}</p>
    </div>
  )
}

const sameBuckets = (a: Buckets, b: Buckets) => (Object.keys(a) as (keyof Buckets)[]).every((k) => Math.abs(a[k] - b[k]) < 0.5)
