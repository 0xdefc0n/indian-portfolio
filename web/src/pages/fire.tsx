// /fire (plan §21.3, M27): the public FIRE calculator. Prerendered with the starting numbers, then it runs in the
// browser: no request ever carries what's typed, and nothing is stored. "Copy link" puts the inputs in the URL hash,
// which browsers never send to a server.
import { CheckIcon, LinkIcon } from "lucide-react"
import { useEffect, useMemo, useState } from "react"
import { Link } from "wouter"

import { AssumptionsPanel, FireInputsPanel, FireResults, type ResultView } from "@/components/fire-calculator"
import { Panel } from "@/components/panel"
import { PublicShell } from "@/components/public-shell"
import { Button } from "@/components/ui/button"
import { DEFAULTS, type FireInputs, fromHash, plan, sanitize, scenarios, toHash } from "@/lib/fire"
import { FIRE_FAQ, NOT_ADVICE_FIRE } from "@/lib/fire-content"
import { signedInThisLoad } from "@/lib/me"

export function FirePage() {
  const [inputs, setInputs] = useState<FireInputs>(DEFAULTS)
  const [view, setView] = useState<ResultView>("plan")
  const [copied, setCopied] = useState(false)
  // A shared link fills the form. Read after hydration, so the prerendered HTML (the defaults) matches the first render.
  // Also when a link is pasted into this page's address bar (only the hash changes).
  useEffect(() => {
    const fill = () => {
      const from = fromHash(window.location.hash)
      if (from) setInputs(from)
    }
    fill()
    window.addEventListener("hashchange", fill)
    return () => window.removeEventListener("hashchange", fill)
  }, [])
  const x = useMemo(() => sanitize(inputs), [inputs])
  const p = useMemo(() => plan(x), [x])
  const list = useMemo(() => scenarios(x), [x])
  const signedIn = signedInThisLoad()

  const copyLink = async () => {
    const url = `${window.location.origin}${window.location.pathname}${toHash(x)}`
    history.replaceState(null, "", toHash(x))
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      // no clipboard (an old browser, or not allowed): the address bar has the link now
    }
  }

  return (
    <PublicShell>
      <main className="mx-auto max-w-[1240px] px-4 pt-3 pb-12 sm:px-7 sm:pt-6">
        <div className="max-w-3xl pb-6">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">FIRE calculator</h1>
          <p className="mt-3 text-muted-foreground">
            How much you need to stop depending on a salary, and when you'll get there. Built for India: higher inflation, SIPs
            that rise with your pay, EPF and PPF. Everything is worked out in your browser, and nothing you type is sent anywhere.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:items-start">
          <div className="space-y-4 lg:sticky lg:top-4">
            <FireInputsPanel value={x} onChange={setInputs} />
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="outline" className="h-11 rounded-xl px-4" onClick={copyLink}>
                {copied ? <CheckIcon className="size-4" /> : <LinkIcon className="size-4" />}
                {copied ? "Link copied" : "Copy link"}
              </Button>
              <span className="text-xs text-muted-foreground">The link holds your numbers. Only people you send it to see them.</span>
            </div>
          </div>
          <FireResults
            p={p}
            list={list}
            view={view}
            onView={setView}
            onLifestyle={(f) => setInputs({ ...x, lifestyle: f })}
            footer={
              <Panel title="Try it with your real portfolio">
                <p className="text-sm text-muted-foreground">
                  Sign in and PocketFolio fills this in from your family's mutual funds, shares, FDs, EPF, PPF and gold, and the SIPs
                  you're already running. Change any number, and save the plan if you want to come back to it.
                </p>
                <Button className="mt-4 h-11 rounded-xl px-5" asChild>
                  {signedIn ? <Link href="/#fire">Open my FIRE plan</Link> : <Link href="/login" data-ph-capture-attribute-cta="fire">Use my real portfolio</Link>}
                </Button>
              </Panel>
            }
          />
        </div>

        <div className="mt-8 space-y-4">
          <AssumptionsPanel x={x} />
          <Panel title="How it works">
            <div className="space-y-3 text-sm leading-relaxed text-muted-foreground">
              <p>
                <span className="text-foreground">Until you're free,</span> each kind of investment grows at its own rate. Your SIP goes in at the
                start of every month and rises once a year by the step-up. A one-off cost before then comes out of your savings in its year.
              </p>
              <p>
                <span className="text-foreground">The FIRE number</span> is what you need on the day you stop: every year's spending until your
                "plan until" age, rising with inflation (healthcare faster), valued at the return you expect after you stop. The simple rule
                divides your first year's spending by a withdrawal rate instead.
              </p>
              <p>
                <span className="text-foreground">The age you could be free</span> is the first age at which what you'd have covers the FIRE number
                for stopping then. The SIP shown is the smallest one, with your step-up and without, that gets you there by your target age.
              </p>
            </div>
          </Panel>
          <section className="glass rounded-[24px] p-5 sm:p-6" aria-labelledby="fire-faq">
            <h2 id="fire-faq" className="mb-2 text-base font-semibold tracking-tight">Questions</h2>
            <div className="divide-y divide-border">
              {FIRE_FAQ.map((f) => (
                <details key={f.q} className="group py-1">
                  <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
                    {f.q}
                    <span className="text-muted-foreground transition-transform group-open:rotate-45" aria-hidden>+</span>
                  </summary>
                  <p className="pb-3 text-sm leading-relaxed text-muted-foreground">{f.a}</p>
                </details>
              ))}
            </div>
          </section>
          <p className="text-xs text-muted-foreground">{NOT_ADVICE_FIRE}</p>
        </div>
      </main>
    </PublicShell>
  )
}
