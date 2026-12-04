// The landing page on "/" for signed-out visitors (plan §21.2, M25b). Built from the approved design
// (docs/design/M25_LANDING_SPEC.md): one DOM for desktop and phone, restyled below md where the phone design differs
// (no boxes, swipe rows, a timeline, a switch instead of the table). Prerendered; the demo card and the FIRE teaser
// hydrate and run in the browser only. The words and demo figures are in lib/landing.ts; all of them are made up.
import { ArrowRightIcon, CheckIcon, FileXIcon, KeyRoundIcon, LockIcon, MailXIcon, PlusIcon, ScaleIcon, Trash2Icon, XIcon } from "lucide-react"
import { useMemo, useRef, useState } from "react"
import { Link } from "wouter"

import { PostCard } from "@/components/blog-cards"
import { PublicShell } from "@/components/public-shell"
import { Segmented } from "@/components/ui/segmented"
import { POSTS } from "@/lib/blog"
import { inr, inrShort } from "@/lib/format"
import {
  COMPARE, COMPARE_COLUMNS, DEMO_CLASSES, DEMO_FAMILY, demoCouple, type FactIcon, FACTS, HEADLINE, HERO_NOTE, HERO_SUB, HERO_SUB_PHONE,
  LANDING_FAQ, QUICK_ASSUMPTIONS, QUICK_RANGES, QUICK_START, quickFire, type QuickInputs, SECURITY, sparkline, STEPS,
} from "@/lib/landing"
import { useReveal } from "@/lib/reveal"
import { cn } from "@/lib/utils"

const wrap = "mx-auto w-full max-w-[1240px] px-[22px] sm:px-7"
const section = cn(wrap, "mt-20 md:mt-28")
const h2 = "text-[28px] leading-tight font-semibold tracking-[-0.02em] md:text-4xl"
const lede = "mt-2 text-[15px] text-muted-foreground md:mt-3 md:max-w-[640px] md:text-[17px]"
const goldButton =
  "btn-gold inline-flex min-h-[52px] items-center justify-center gap-2.5 rounded-[14px] px-6 text-base font-semibold hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:min-h-12 md:px-[26px] md:text-[15px]"
const outlineButton =
  "inline-flex min-h-11 items-center justify-center rounded-[14px] px-5 text-[15px] font-medium text-primary focus-visible:outline-2 focus-visible:outline-ring md:min-h-12 md:bg-[var(--glass)] md:px-[22px] md:text-foreground md:ring-1 md:ring-border md:ring-inset md:hover:bg-muted"
/** A glass box on desktop, nothing on the phone (the phone design has far fewer boxes). */
const boxOnDesktop = "max-md:rounded-none max-md:bg-transparent max-md:bg-none max-md:shadow-none max-md:before:hidden max-md:after:hidden"
/** A swipe row on the phone, a grid on desktop. */
const rail = "rail max-md:-mx-[22px] max-md:flex max-md:snap-x max-md:snap-mandatory max-md:gap-3 max-md:overflow-x-auto max-md:px-5 max-md:pt-1 max-md:pb-2 max-md:scroll-px-5"
const railItem = "rail-card max-md:w-[78%] max-md:flex-none max-md:snap-start"

function Glow({ className }: { className: string }) {
  return (
    <div
      aria-hidden
      className={cn("pointer-events-none absolute size-80 rounded-full md:hidden", className)}
      style={{ background: "radial-gradient(circle, color-mix(in srgb, var(--gold) 16%, transparent), transparent 70%)" }}
    />
  )
}

// ─── Hero and the demo family ───────────────────────────────────────────────────────────────────────────────────

function DemoFamily() {
  const [id, setId] = useState(DEMO_FAMILY[0]!.id)
  const m = DEMO_FAMILY.find((x) => x.id === id) ?? DEMO_FAMILY[0]!
  const spark = useMemo(() => sparkline(m.seed), [m.seed])
  const sum = m.classes.reduce((a, b) => a + b, 0) || 1
  return (
    <div id="demo" className={cn("glass-hero dot-texture rise scroll-mt-24 rounded-[28px] p-7 [animation-delay:.15s]", boxOnDesktop, "max-md:mt-7 max-md:p-0")}>
      <Segmented kind="radio" label="Whose wealth" size="sm" value={id} onChange={setId} options={DEMO_FAMILY.map((x) => ({ id: x.id, label: x.label }))} />
      <div aria-live="polite">
        <p className="mt-5 text-sm text-muted-foreground md:mt-7">{m.who}</p>
        <p className="mt-0.5 font-mono text-[40px] font-medium tracking-[-0.03em] md:mt-1.5 md:text-[46px] md:tracking-[-0.02em]">{inr(m.total)}</p>
        <p className="mt-0.5 text-sm text-gain md:mt-1.5 md:text-[15px]">
          <span className="font-mono">+{inr(m.today)} ({((m.today / m.total) * 100).toFixed(2)}%)</span> today
        </p>
      </div>
      <svg key={m.id} viewBox="0 0 480 96" preserveAspectRatio="none" className="spark-draw mt-2.5 block h-[88px] w-full max-md:-mx-[22px] max-md:w-[calc(100%+44px)] md:mt-[18px] md:h-24" role="img" aria-label="Value over the last year, rising">
        <path d={spark.area} fill="var(--gold)" fillOpacity={0.1} />
        <path d={spark.line} fill="none" stroke="var(--gold)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <ul className="mt-4 grid grid-cols-2 gap-x-5 gap-y-4 md:mt-5 md:gap-3">
        {DEMO_CLASSES.map((c, i) => {
          const v = m.classes[i] ?? 0
          return (
            <li key={c.label} className={cn("glass rounded-2xl px-4 py-3.5", boxOnDesktop, "max-md:p-0")}>
              <p className="flex items-center gap-2 text-[13px] text-muted-foreground">
                <span aria-hidden className="hidden size-2 rounded-full md:inline-block" style={{ background: c.color }} />
                {c.label}
              </p>
              <p className="mt-1 mb-2 font-mono text-[17px] font-medium md:mt-1.5 md:mb-2.5 md:text-lg">{v ? inrShort(v) : "—"}</p>
              <div className="h-1 rounded-full bg-muted md:h-1.5">
                <div className="bar-grow h-full rounded-full transition-[width] duration-900 ease-[cubic-bezier(.2,.7,.2,1)]" style={{ width: `${Math.max(2, Math.round((v / sum) * 100))}%`, background: c.color }} />
              </div>
            </li>
          )
        })}
      </ul>
      <p className="mt-3.5 text-xs text-muted-foreground md:mt-[18px] md:text-[13px]">
        Returns (XIRR) <span className="font-mono text-foreground">{m.xirr.toFixed(1)}%</span> a year · a demo family with made-up figures
      </p>
    </div>
  )
}

function Hero() {
  return (
    <section className={cn(wrap, "relative grid items-center gap-16 pt-5 md:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] md:pt-[72px] max-md:gap-0")}>
      {/* Full-width ambient background, from behind the header to just past the hero (index.css .hero-bg) */}
      <div aria-hidden className="hero-bg pointer-events-none absolute -top-[68px] -bottom-28 left-1/2 -z-10 w-screen -translate-x-1/2 overflow-hidden">
        <div className="hero-dots absolute inset-0" />
        <div className="hero-glow hero-glow-a" />
        <div className="hero-glow hero-glow-b" />
      </div>
      <div className="rise-text relative">
        <h1 className="max-w-[620px] text-[40px] leading-[1.06] font-semibold tracking-[-0.03em] text-balance md:text-[60px] md:leading-[1.04] md:tracking-[-0.025em]">{HEADLINE}</h1>
        <p className="mt-4 hidden max-w-[560px] text-[19px] leading-[1.55] text-muted-foreground md:mt-6 md:block">{HERO_SUB}</p>
        <p className="mt-4 text-[17px] leading-[1.55] text-muted-foreground md:hidden">{HERO_SUB_PHONE}</p>
        <div className="mt-[26px] flex flex-col gap-2.5 md:mt-9 md:flex-row md:flex-wrap md:gap-3">
          <Link href="/login" className={goldButton} data-ph-capture-attribute-cta="hero">
            Get started free
            <ArrowRightIcon className="size-[18px]" aria-hidden />
          </Link>
        </div>
        <p className="mt-3 text-center text-sm text-muted-foreground md:mt-[18px] md:text-left">{HERO_NOTE}</p>
      </div>
      <DemoFamily />
    </section>
  )
}

// ─── Security strip ─────────────────────────────────────────────────────────────────────────────────────────────

const SHIELD = "M12 2.8l7.2 2.9v5.4c0 4.6-3.1 8.4-7.2 10.1-4.1-1.7-7.2-5.5-7.2-10.1V5.7z"

function Shield() {
  return (
    <div className="play-on-view reveal relative flex size-[68px] items-center justify-center md:size-28">
      <div aria-hidden className="shield-glow absolute -inset-3.5 rounded-full md:-inset-[18px]" style={{ background: "radial-gradient(circle, color-mix(in srgb, var(--gain) 26%, transparent), transparent 68%)" }} />
      <svg viewBox="0 0 24 24" fill="none" role="img" aria-label="A shield with a lock" className="relative size-16 md:size-[104px]">
        <path d={SHIELD} fill="var(--gain)" fillOpacity={0.12} stroke="var(--gain)" strokeWidth={1.15} strokeLinejoin="round" />
        <path className="shield-scan" pathLength={64} d={SHIELD} stroke="var(--foreground)" strokeWidth={1.45} strokeLinecap="round" strokeLinejoin="round" />
        <path className="shield-shackle" d="M9.9 11.2V9.1a2.1 2.1 0 0 1 4.2 0v2.1" stroke="var(--gain)" strokeWidth={1.35} strokeLinecap="round" />
        <rect x="8.3" y="10.8" width="7.4" height="5.8" rx="1.3" fill="var(--gain)" />
        <path d="M12 12.9v1.6" stroke="var(--background)" strokeWidth={1.35} strokeLinecap="round" />
      </svg>
    </div>
  )
}

function SecurityStrip() {
  return (
    <section aria-labelledby="secure" className={cn(wrap, "mt-11 md:mt-24")}>
      <div className={cn("glass rise grid grid-cols-[68px_minmax(0,1fr)] items-center gap-x-4 rounded-[28px] px-9 py-8 [animation-delay:.3s] md:grid-cols-[auto_minmax(0,1fr)] md:gap-x-9", boxOnDesktop, "max-md:p-0")}>
        <div className="md:row-span-3"><Shield /></div>
        <h2 id="secure" className="text-[21px] leading-tight font-semibold tracking-[-0.02em] md:text-[26px]">Your family's data stays locked to your family</h2>
        <ul className="col-span-2 mt-[18px] grid grid-cols-2 gap-x-4 gap-y-3.5 md:col-span-1 md:col-start-2 md:mt-[22px] md:grid-cols-4 md:gap-6">
          {SECURITY.map((s) => (
            <li key={s.title} className="flex gap-2 text-sm leading-snug md:block">
              <CheckIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-gain md:hidden" strokeWidth={2.4} />
              <span>
                <span className="flex items-center gap-2 font-semibold md:text-[15px]">
                  <CheckIcon aria-hidden className="hidden size-4 text-gain md:block" strokeWidth={2.2} />
                  <span className="md:hidden">{s.label}</span>
                  <span className="hidden md:inline">{s.title}</span>
                </span>
                <span className="block text-muted-foreground md:mt-1.5 md:leading-normal">
                  <span className="md:hidden">{s.short}</span>
                  <span className="hidden md:inline">{s.body}</span>
                </span>
              </span>
            </li>
          ))}
        </ul>
        <p className="col-span-2 mt-4 text-sm md:col-span-1 md:col-start-2 md:mt-5">
          <Link href="/security" className="inline-flex min-h-11 items-center text-primary underline-offset-4 hover:underline">How we protect your data</Link>
        </p>
      </div>
    </section>
  )
}

// ─── How it works, what you'll see, the comparison ──────────────────────────────────────────────────────────────

function HowItWorks() {
  return (
    <section aria-labelledby="how" className={section}>
      <h2 id="how" className={cn(h2, "reveal")}>How it works</h2>
      <div className="relative mt-7 md:mt-9">
        <div aria-hidden className="draw-line absolute top-4 bottom-4 left-[15px] w-px md:hidden" style={{ background: "linear-gradient(var(--hairline), transparent)" }} />
        <ol className="relative grid gap-7 md:grid-cols-3 md:gap-5">
          {STEPS.map((s, i) => (
            <li key={s.title} className={cn("glass lift reveal relative rounded-[24px] p-7", boxOnDesktop, "max-md:p-0 max-md:pl-[50px]")}>
              <span
                aria-hidden
                className={cn(
                  "absolute top-0 left-0 flex size-[31px] items-center justify-center rounded-full font-mono text-[13px] md:hidden",
                  i === 0 ? "btn-gold" : "bg-background text-primary ring-1 ring-[var(--hairline)] ring-inset",
                )}
              >
                {i + 1}
              </span>
              <p aria-hidden className="hidden font-mono text-sm text-primary md:block">{String(i + 1).padStart(2, "0")}</p>
              <h3 className="mt-1 text-lg font-semibold md:mt-3.5 md:text-xl">{s.title}</h3>
              <p className="mt-1.5 text-[15px] leading-relaxed text-muted-foreground md:mt-2.5">
                <span className="md:hidden">{s.short}</span>
                <span className="hidden md:inline">{s.body}</span>
              </p>
              {"link" in s && (
                <p className="mt-1 text-[15px] md:mt-4">
                  <Link href={s.link.href} className="inline-flex min-h-11 items-center text-primary underline-offset-4 hover:underline">{s.link.label}</Link>
                </p>
              )}
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

function Feature({ title, body, short, className, children }: { title: string; body: string; short?: string; className: string; children?: React.ReactNode }) {
  return (
    <li className={cn("glass lift reveal flex flex-col rounded-[22px] p-7 max-md:min-h-[180px] max-md:p-5 md:rounded-[24px]", railItem, className)}>
      <h3 className="text-[17px] font-semibold md:text-xl">{title}</h3>
      <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground md:mt-2.5 md:text-[15px]">
        {short ? (
          <>
            <span className="md:hidden">{short}</span>
            <span className="hidden md:inline">{body}</span>
          </>
        ) : body}
      </p>
      {children && <div className="mt-auto pt-3.5 md:pt-[22px]">{children}</div>}
    </li>
  )
}

function WhatYoullSee() {
  const family = DEMO_FAMILY[0]!
  return (
    <section aria-labelledby="see" className={section}>
      <h2 id="see" className={cn(h2, "reveal")}>What you'll see</h2>
      <p className={cn(lede, "reveal")}>For each person, and for the family as a whole.</p>
      <ul className={cn("mt-5 md:mt-9 md:grid md:grid-cols-6 md:gap-5", rail)}>
        <Feature title="Today's value and change" body="Updated with each day's fund NAVs and share prices." short="With each day's NAVs and share prices." className="md:col-span-3">
          <p className="font-mono text-2xl font-medium md:text-[30px]">{inr(family.total)}</p>
          <p className="mt-0.5 font-mono text-[13px] text-gain md:mt-1 md:text-sm">+{inr(family.today)} ({((family.today / family.total) * 100).toFixed(2)}%) today</p>
        </Feature>
        <Feature title="Returns that count every SIP" body="XIRR for every fund, every person and the whole family, from each instalment's own date." short="XIRR per fund, per person, and for everyone." className="md:col-span-3">
          <div className="flex gap-[18px] md:gap-7">
            {DEMO_FAMILY.slice(0, 3).map((m) => (
              <div key={m.id} className={m.id === "vikram" ? "max-md:hidden" : undefined}>
                <p className="text-xs text-muted-foreground md:text-[13px]">{m.id === "all" ? "Family" : m.label}</p>
                <p className="mt-0.5 font-mono text-xl font-medium md:mt-1 md:text-2xl">{m.xirr.toFixed(1)}%</p>
              </div>
            ))}
          </div>
        </Feature>
        <Feature title="A score against the index" body="Equity funds and shares scored 0 to 100 against their benchmark." className="md:col-span-2" />
        <Feature title="The shares inside your funds" body="See which companies you own through several funds at once." short="Which companies you own through several funds at once." className="md:col-span-2" />
        <Feature title="Every kind of asset" body="Mutual funds, shares and ETFs, FD, PPF, EPF, gold and silver." className="md:col-span-2" />
      </ul>
    </section>
  )
}

/** A green tick for what works, a red cross for what doesn't (the gain and loss tokens). */
function Mark({ yes }: { yes: boolean }) {
  return yes ? (
    <CheckIcon role="img" aria-label="Yes" className="size-[18px] shrink-0 text-gain" strokeWidth={2.3} />
  ) : (
    <XIcon role="img" aria-label="No" className="size-[18px] shrink-0 text-loss" strokeWidth={2.3} />
  )
}

function Compare() {
  const [col, setCol] = useState<"0" | "1" | "2">("0")
  const labels = ["PocketFolio", "Spreadsheet", "Other apps"]
  const last = COMPARE.length - 1
  return (
    <section aria-labelledby="why" className={section}>
      <h2 id="why" className={cn(h2, "reveal max-w-[760px]")}>Why not a spreadsheet, or an app everyone has to join?</h2>
      {/* Desktop: the table. The PocketFolio column is lit (index.css .pf-col), fading in as the rows arrive. */}
      <div className="glass reveal mt-9 hidden overflow-x-auto rounded-[24px] px-7 py-5 md:block">
        <table className="w-full border-separate border-spacing-0 text-[15px]">
          <thead>
            <tr>
              <th scope="col" className="py-[18px] text-left font-medium"><span className="sr-only">What you need</span></th>
              {COMPARE_COLUMNS.map((c, i) => (
                <th
                  key={c}
                  scope="col"
                  className={cn("px-4 py-[18px] text-left", i === 0 ? "pf-col pf-col-top w-[24%] text-base font-semibold text-primary" : "w-[21%] font-medium text-muted-foreground")}
                >
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {COMPARE.map((r, ri) => (
              <tr key={r.need} className="reveal">
                <th scope="row" className="border-t border-border py-[18px] pr-4 text-left font-normal">{r.need}</th>
                {r.cells.map(([yes, text], i) => (
                  <td key={i} className={cn("border-t border-border px-4 py-[18px] text-muted-foreground", i === 0 && "pf-col", i === 0 && ri === last && "pf-col-bottom")}>
                    <span className="inline-flex items-center gap-2">
                      <Mark yes={yes} />
                      <span className={i === 0 ? "font-medium text-foreground" : undefined}>{text}</span>
                    </span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* Phone: one list, with a switch between the three; PocketFolio's list is lit the same way */}
      <div className="md:hidden">
        <Segmented
          kind="radio"
          label="Compare with"
          value={col}
          onChange={setCol}
          className="reveal mt-[22px] flex w-full [&>button]:flex-1"
          options={labels.map((l, i) => ({ id: String(i) as "0" | "1" | "2", label: l }))}
        />
        <ul className={cn("reveal mt-3 rounded-2xl px-4 transition-[background-color,box-shadow] duration-500 ease-out", col === "0" && "pf-list")}>
          {COMPARE.map((r) => {
            const [yes, , line] = r.cells[Number(col)]!
            return (
              <li key={r.need} className="flex items-start gap-3 border-b border-border py-4 last:border-b-0">
                <span className="mt-px"><Mark yes={yes} /></span>
                <span className="flex-1 text-[15px] leading-snug">
                  {r.need}
                  <span className="mt-0.5 block text-[13px] text-muted-foreground">{line}</span>
                </span>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}

// ─── FIRE teaser ────────────────────────────────────────────────────────────────────────────────────────────────

function Slider({ label, value, shown, range, onChange }: { label: string; value: number; shown: string; range: { min: number; max: number; step: number }; onChange: (v: number) => void }) {
  return (
    <label className="block">
      <span className="flex justify-between text-[13px] text-muted-foreground md:text-sm">
        {label} <span className="font-mono text-foreground">{shown}</span>
      </span>
      <input
        type="range"
        min={range.min}
        max={range.max}
        step={range.step}
        value={value}
        aria-valuetext={shown}
        onChange={(e) => onChange(Number(e.target.value))}
        className="range h-8 w-full md:h-7"
        style={{ "--fill": `${((value - range.min) / (range.max - range.min)) * 100}%` } as React.CSSProperties}
      />
    </label>
  )
}

/** This calendar year, read once (the prerender and the page agree except across New Year, as on /fire). */
const YEAR = new Date().getFullYear()

function FireTeaser() {
  const [q, setQ] = useState<QuickInputs>(QUICK_START)
  const r = useMemo(() => quickFire(q, YEAR), [q])
  const couple = useMemo(() => demoCouple(YEAR), [])
  const set = (k: keyof QuickInputs) => (v: number) => setQ((x) => ({ ...x, [k]: v }))
  const years = r.fiAge === null ? null : r.fiAge - q.age
  const when = years === null ? "Not before 90 at this pace" : years === 0 ? "You're there already" : `in ${r.fiYear}, ${years} ${years === 1 ? "year" : "years"} from now`
  return (
    <section id="fire" aria-labelledby="fire-h" className={cn(wrap, "mt-20 scroll-mt-24 max-md:px-3 md:mt-28")}>
      <h2 id="fire-h" className={cn(h2, "reveal max-md:sr-only")}>When can you stop working?</h2>
      <p className={cn(lede, "reveal hidden md:block")}>A quick FIRE estimate. Move the sliders; nothing you enter leaves this page.</p>
      <div className="grid gap-5 md:mt-9 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div className="glass-hero dot-texture reveal flex flex-col overflow-hidden rounded-[26px] px-5 pt-[26px] pb-[22px] md:rounded-[24px] md:bg-[var(--glass)] md:bg-none md:p-8 md:before:hidden md:after:hidden">
          <p aria-hidden className="text-[26px] font-semibold tracking-[-0.02em] md:hidden">When can you stop working?</p>
          <p className="mt-2 text-sm leading-normal text-muted-foreground md:hidden">Move the sliders. Nothing you enter leaves this page.</p>
          <div aria-live="polite" className="mt-[22px] md:order-2 md:mt-8 md:grid md:grid-cols-2 md:gap-6 md:border-t md:border-border md:pt-6">
            <div className="flex items-baseline gap-2.5 md:block">
              <p className="hidden text-sm text-muted-foreground md:block">Financially free at</p>
              <p className="font-mono text-[52px] leading-none font-medium tracking-[-0.03em] text-primary md:mt-1.5 md:text-[34px] md:leading-tight md:tracking-normal">{r.fiAge ?? "—"}</p>
              <p className="text-sm leading-snug text-muted-foreground md:mt-1">{r.fiAge === null ? when : <><span className="md:hidden">the age you could stop, </span>{when}</>}</p>
            </div>
            <div>
              <p className="hidden text-sm text-muted-foreground md:block">Your FIRE number</p>
              <p className="mt-2 text-sm text-muted-foreground md:mt-1.5 md:text-[34px] md:leading-tight md:font-medium md:text-foreground">
                <span className="md:hidden">FIRE number </span>
                <span className="font-mono text-foreground">{inrShort(r.fireToday)}</span>
                <span className="md:hidden"> in today's money</span>
              </p>
              <p className="mt-1 hidden text-sm text-muted-foreground md:block">in today's money</p>
            </div>
          </div>
          <div className="mt-[22px] grid gap-3.5 md:order-1 md:mt-0 md:grid-cols-2 md:gap-x-8 md:gap-y-6">
            <Slider label="Your age" value={q.age} shown={String(q.age)} range={QUICK_RANGES.age} onChange={set("age")} />
            <Slider label="Monthly expenses" value={q.expenses} shown={inr(q.expenses)} range={QUICK_RANGES.expenses} onChange={set("expenses")} />
            <Slider label="Invested today" value={q.invested} shown={inrShort(q.invested)} range={QUICK_RANGES.invested} onChange={set("invested")} />
            <Slider label="Monthly SIP" value={q.sip} shown={inr(q.sip)} range={QUICK_RANGES.sip} onChange={set("sip")} />
          </div>
          <p className="mt-3.5 text-xs leading-normal text-muted-foreground md:order-3 md:mt-5 md:text-[13px]">{QUICK_ASSUMPTIONS}</p>
        </div>

        {/* Desktop: the signed-in card */}
        <div className="glass-hero reveal hidden flex-col rounded-[24px] p-8 md:flex">
          <h3 className="text-[22px] font-semibold">Signed in, it uses your real portfolio</h3>
          <p className="mt-2.5 text-[15px] leading-relaxed text-muted-foreground">Your invested total and SIPs come from your statements, so the plan stays current.</p>
          {couple && (
            <div className="glass mt-6 rounded-[18px] p-5">
              <p className="text-sm text-muted-foreground">Asha and Vikram, the demo family, at today's pace</p>
              <p className="mt-1.5 text-[26px] font-medium">
                Free in <span className="font-mono text-primary">{couple.fiYear}</span>, at {couple.fiAge}
              </p>
              <p className="mt-2 text-sm text-muted-foreground">
                Add <span className="font-mono text-foreground">{inr(couple.extraSip)}</span> a month to SIPs to make it <span className="font-mono text-foreground">{couple.soonerYear}</span>.
              </p>
            </div>
          )}
          <ul className="mt-5 list-disc pl-[18px] text-[15px] leading-[1.9] text-muted-foreground">
            <li>The year you get there at today's pace</li>
            <li>The SIP you'd need for the age you want</li>
            <li>What changes if returns or inflation do</li>
          </ul>
          <div className="mt-auto pt-6">
            <Link href="/fire" className={outlineButton}>Open the FIRE calculator</Link>
          </div>
        </div>
        {/* Phone: the same, as a sentence */}
        <div className="reveal px-2.5 pt-1.5 md:hidden">
          <p className="text-[15px] leading-relaxed text-muted-foreground">Signed in, it uses your real portfolio. For the demo family:</p>
          {couple && (
            <p className="mt-2 text-[21px] leading-snug font-medium">
              Asha and Vikram are free in <span className="font-mono text-primary">{couple.fiYear}</span>, at {couple.fiAge}. Another{" "}
              <span className="font-mono">{inr(couple.extraSip)}</span> a month makes it <span className="font-mono text-primary">{couple.soonerYear}</span>.
            </p>
          )}
          <Link href="/fire" className="mt-1.5 inline-flex min-h-11 items-center gap-1.5 text-[15px] text-primary">
            Open the FIRE calculator <ArrowRightIcon aria-hidden className="size-4" />
          </Link>
        </div>
      </div>
    </section>
  )
}

// ─── Data, blog, questions, closing ─────────────────────────────────────────────────────────────────────────────

const FACT_ICON: Record<FactIcon, React.ComponentType<{ className?: string; "aria-hidden"?: boolean; strokeWidth?: number }>> = {
  file: FileXIcon, lock: LockIcon, trash: Trash2Icon, mail: MailXIcon, key: KeyRoundIcon, scale: ScaleIcon,
}

function DataFacts() {
  return (
    <section aria-labelledby="data" className={section}>
      <h2 id="data" className={cn(h2, "reveal")}>What happens to your data</h2>
      <p className={cn(lede, "reveal hidden md:block")}>
        Each of these is a promise the code keeps, and the <Link href="/security" className="text-primary underline underline-offset-4">security page</Link> explains how.
      </p>
      <ul className="mt-5 grid md:mt-9 md:grid-cols-2 md:gap-x-5 md:gap-y-4">
        {FACTS.map((f) => {
          const Icon = FACT_ICON[f.icon]
          return (
            <li key={f.title} className={cn("glass reveal flex items-start gap-3.5 rounded-[24px] px-6 py-[22px] md:gap-4", boxOnDesktop, "max-md:px-0 max-md:py-3.5")}>
              <span className="reveal-pop flex shrink-0 items-center justify-center text-primary md:size-10 md:rounded-xl md:bg-[color-mix(in_srgb,var(--primary)_14%,transparent)]">
                <Icon aria-hidden className="size-[22px] md:size-5" strokeWidth={1.8} />
              </span>
              <div>
                <h3 className="text-base font-semibold md:text-[17px]">{f.title}</h3>
                <p className="mt-0.5 text-sm leading-normal text-muted-foreground md:mt-1.5 md:text-[15px]">
                  <span className="md:hidden">{f.short}</span>
                  <span className="hidden md:inline">{f.body}</span>
                </p>
              </div>
            </li>
          )
        })}
      </ul>
      <Link href="/security" className="reveal inline-flex min-h-11 items-center text-[15px] text-primary md:hidden">How we keep these promises</Link>
    </section>
  )
}

/** The newest published posts. Drafts never reach a build, so they can't appear here. */
function FromTheBlog() {
  const latest = POSTS.slice(0, 3)
  if (latest.length === 0) return null
  return (
    <section id="blog" aria-labelledby="blog-h" className={section}>
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="blog-h" className={cn(h2, "reveal")}>From the blog</h2>
        <Link href="/blog" className="inline-flex min-h-11 items-center text-[15px] text-primary underline-offset-4 hover:underline">All posts</Link>
      </div>
      <ul className={cn("mt-3.5 md:mt-7 md:grid md:grid-cols-3 md:gap-5", rail)}>
        {latest.map((p) => (
          <li key={p.slug} className={cn("reveal", railItem)}>
            <PostCard post={p} heading="h3" />
          </li>
        ))}
      </ul>
    </section>
  )
}

function Questions() {
  return (
    <section aria-labelledby="faq" className={cn(section, "max-w-[880px]")}>
      <h2 id="faq" className={cn(h2, "reveal")}>Questions</h2>
      <div className="mt-2.5 md:mt-6">
        {LANDING_FAQ.map((f, i) => (
          // One open at a time: opening a question closes the one before (the shared `name`; no script).
          <details key={f.q} name="landing-faq" open={i === 0} className="group reveal border-b border-border">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3.5 py-3.5 hover:text-primary focus-visible:outline-2 focus-visible:outline-ring md:min-h-[60px] md:gap-4 md:px-1 md:py-4 [&::-webkit-details-marker]:hidden">
              <h3 className="text-base leading-snug font-medium md:text-[17px]">{f.q}</h3>
              <PlusIcon aria-hidden className="size-[18px] shrink-0 transition-transform duration-500 group-open:rotate-45" strokeWidth={2} />
            </summary>
            <p className="pr-[22px] pb-[18px] text-[15px] leading-relaxed text-muted-foreground md:pr-10 md:pb-[22px] md:pl-1 md:text-base">{f.a}</p>
          </details>
        ))}
      </div>
    </section>
  )
}

function Closing() {
  return (
    <section aria-labelledby="closing" className={cn(wrap, "relative mt-[88px] md:mt-28")}>
      <Glow className="top-5 left-9" />
      <div className={cn("glass-hero dot-texture reveal relative rounded-[28px] px-12 py-16 text-center", boxOnDesktop, "max-md:p-0")}>
        <h2 id="closing" className="mx-auto max-w-[720px] text-[30px] leading-tight font-semibold tracking-[-0.02em] md:text-[40px]">See your family's wealth in one place</h2>
        <p className="mx-auto mt-3 max-w-[560px] text-base leading-normal text-muted-foreground md:mt-3.5 md:text-[17px]">Free forever, for the whole family. Start with one statement and add the others when you have them.</p>
        <div className="mt-6 flex flex-col justify-center gap-1.5 md:mt-8 md:flex-row md:flex-wrap md:gap-3">
          <Link href="/login" className={goldButton} data-ph-capture-attribute-cta="bottom">Get started free</Link>
        </div>
      </div>
    </section>
  )
}

export function LandingPage() {
  const main = useRef<HTMLElement>(null)
  useReveal(main)
  return (
    <PublicShell stickyOnPhone phoneNav={false}>
      <main ref={main} className="overflow-x-clip pb-14 md:pb-24">
        <Hero />
        <SecurityStrip />
        <HowItWorks />
        <WhatYoullSee />
        <Compare />
        <FireTeaser />
        <DataFacts />
        <FromTheBlog />
        <Questions />
        <Closing />
      </main>
    </PublicShell>
  )
}
