// The landing page's words and demo numbers (plan §21.2, M25b; design docs/design/M25_LANDING_SPEC.md). Pure: the page
// renders them, seo.ts turns LANDING_FAQ into FAQPage data, and the prerender tests check they're in the HTML.
// Every person and figure here is made up. Copy rules: say "wealth", state facts plainly, never invent proof points.
import { DEFAULTS, fiAgeAtPace, type FireInputs, fireNumber, requiredSip, sanitize } from "./fire"

export const HEADLINE = "Your whole family's wealth, in one place."

/** NSDL-issued statements aren't read yet (plan §20); a CDSL statement is, NSDL accounts in it included (M26). */
export const HERO_SUB =
  "Upload each person's statement from CAMS, KFintech or CDSL, or a file from their broker. You'll see their mutual funds, shares, deposits and gold together, valued at today's prices. Nobody else in the family has to install anything."
export const HERO_SUB_PHONE =
  "Upload each person's statement from CAMS, KFintech or CDSL, or a file from their broker, and see their funds, shares, deposits and gold together. Nobody else has to install anything."
export const HERO_NOTE = "Sign in with Google or a one-time email link. Nothing to install."

export const DESCRIPTION =
  "See your whole family's mutual funds, shares, FDs, PPF, EPF and gold in one place. Upload each person's CAMS, KFintech or CDSL statement; only you sign in."

// ─── The demo family ─────────────────────────────────────────────────────────────────────────────────────────────

export type DemoMember = { id: string; label: string; who: string; total: number; today: number; xirr: number; classes: readonly number[]; seed: number }

/** Mutual funds, stocks & ETFs, FD/PPF/EPF, gold & silver: the dashboard's asset-class colours. */
export const DEMO_CLASSES = [
  { label: "Mutual funds", color: "var(--cat-large)" },
  { label: "Stocks & ETFs", color: "var(--cat-stocks)" },
  { label: "FD, PPF & EPF", color: "var(--cat-fd)" },
  { label: "Gold & silver", color: "var(--cat-gold)" },
] as const

export const DEMO_FAMILY: readonly DemoMember[] = [
  { id: "all", label: "Everyone", who: "Family wealth", total: 86_40_210, today: 12_480, xirr: 13.2, classes: [52_10_000, 14_80_000, 15_60_000, 3_90_210], seed: 1 },
  { id: "asha", label: "Asha", who: "Asha's wealth", total: 38_15_600, today: 5_920, xirr: 14.1, classes: [24_60_000, 8_20_000, 4_10_000, 1_25_600], seed: 2 },
  { id: "vikram", label: "Vikram", who: "Vikram's wealth", total: 31_62_400, today: 4_880, xirr: 12.6, classes: [19_40_000, 6_60_000, 4_90_400, 72_000], seed: 3 },
  { id: "meera", label: "Meera", who: "Meera's wealth", total: 16_62_210, today: 1_680, xirr: 11.4, classes: [8_10_000, 0, 6_60_000, 1_92_210], seed: 4 },
]

/** A made-up year of values, rising, as an SVG path in a 480 × 96 box: the line and the area under it. */
export function sparkline(seed: number): { line: string; area: string } {
  const pts: string[] = []
  for (let i = 0; i <= 48; i++) {
    const v = 0.18 + (i / 48) * 0.62 + Math.sin(i * 0.55 + seed) * 0.045 + Math.sin(i * 0.19 + seed * 2) * 0.06
    pts.push(`${i ? "L" : "M"}${i * 10} ${(90 - v * 80).toFixed(1)}`)
  }
  const line = pts.join(" ")
  return { line, area: `${line} L480 96 L0 96 Z` }
}

// ─── Sections ────────────────────────────────────────────────────────────────────────────────────────────────────

/** The security strip. Each point is something the code does today; re-check against the code before launch. */
export const SECURITY = [
  { title: "AES-256 encryption", body: "With a separate key for each family.", short: "a key per family", label: "AES-256" },
  { title: "Built for the DPDP Act", body: "India's Digital Personal Data Protection Act, 2023: consent, access and deletion.", short: "built for it", label: "DPDP Act, 2023" },
  { title: "PDFs deleted after reading", body: "Statement passwords are never stored.", short: "passwords not stored", label: "PDFs deleted" },
  { title: "No one else looks", body: "PocketFolio has no screen or tool to view your portfolio.", short: "not even us", label: "No one else looks" },
] as const

export const STEPS = [
  {
    title: "Get each person's statement",
    body: "Download one from CAMS, KFintech or CDSL with their PAN and email, or a holdings file from their broker. The statements are free and come as password-protected PDFs.",
    short: "A free statement from CAMS, KFintech or CDSL, or a holdings file from their broker.",
    link: { href: "/blog/download-mutual-fund-statement-cams-kfintech", label: "How to get your statement" },
  },
  {
    title: "Upload it here",
    body: "Add each statement under the right person. PocketFolio reads the figures it needs, keeps them encrypted, and deletes the PDF.",
    short: "Under the right person. We keep the figures, encrypted, and delete the PDF.",
  },
  {
    title: "See everyone together",
    body: "The whole family's funds, shares, deposits and gold in one view, valued every day. Add a newer statement whenever you like.",
    short: "Valued every day. Add a newer statement whenever you like.",
  },
] as const

/** PocketFolio first (owner, 2026-12-02). */
export const COMPARE_COLUMNS = ["PocketFolio", "A spreadsheet", "Other apps"] as const

/**
 * Desktop: one table. Phone: a switch between the three columns, with a fuller line for each. Each cell is [good?,
 * table text, phone line]. Every PocketFolio cell is something the app does today; "other apps" are the family
 * features the blog compares (MF Central and Groww: each person signs up with their PAN and an OTP).
 */
export const COMPARE: readonly { need: string; cells: readonly [boolean, string, string][] }[] = [
  {
    need: "Nobody else has to install anything or sign up",
    cells: [[true, "Yes", "Only you sign in"], [true, "Yes", "But someone keeps it up to date"], [false, "No", "Each person needs an account"]],
  },
  {
    need: "No PAN to type in, no OTP to share",
    cells: [[true, "Read from statement", "The PAN is read from each statement"], [true, "Yes", "Nothing to share"], [false, "Each person gives a PAN and an OTP", "Each person signs up with a PAN and an OTP"]],
  },
  {
    need: "Works without a demat account",
    cells: [[true, "Yes", "A CAMS or KFintech statement is enough for funds"], [true, "Yes", "Yes"], [false, "Broker apps need one with them", "Broker apps need an account with them"]],
  },
  {
    need: "Prices and returns update on their own",
    cells: [[true, "Yes, every day", "Every day"], [false, "No", "You type them in"], [true, "Yes", "Yes"]],
  },
  {
    need: "Funds, shares, deposits and gold in one view",
    cells: [[true, "Yes", "All of them, together"], [false, "If you type them in", "Only what you type in"], [false, "Often split across apps", "Often split across apps"]],
  },
  {
    need: "Doesn't read your email or SMS",
    cells: [[true, "Never", "Never"], [true, "Yes", "It reads nothing"], [false, "Some do", "Some do"]],
  },
]

export type FactIcon = "file" | "lock" | "trash" | "mail" | "key" | "scale"

export const FACTS: readonly { icon: FactIcon; title: string; body: string; short: string }[] = [
  { icon: "file", title: "Your PDF isn't kept", body: "We read the figures we need and delete the file. The password is used once and not stored.", short: "We keep the figures and delete the file." },
  { icon: "lock", title: "Encrypted with your family's own key", body: "AES-256, with a key made for your household. A copy of our database alone can't be read.", short: "AES-256 encryption, a key per household." },
  { icon: "trash", title: "Download or delete, any time", body: "Settings gives you everything we hold. Deleting your account destroys the key, so nothing can be read again.", short: "Deleting destroys the key for good." },
  { icon: "mail", title: "No inbox, SMS or bank access", body: "You upload statements yourself. We never ask to read your email or messages.", short: "You upload statements yourself." },
  { icon: "key", title: "Only you get in", body: "Sign in with Google or a one-time email link. Every new device is shown to you in Settings.", short: "Every new device shows in Settings." },
  { icon: "scale", title: "Not a broker, distributor or adviser", body: "No commissions, no ads, no fund recommendations. Analytics only.", short: "No commissions, ads or recommendations." },
]

/**
 * The FAQ, shown as an accordion and sent as FAQPage data. The approved board had 11; the minors' folios question is
 * left out (owner, 2026-12-02: unconfirmed). Answer 2 follows the rules M26 checked (CDSL: PAN in capitals).
 */
export const LANDING_FAQ: readonly { q: string; a: string }[] = [
  {
    q: "Which statement do I upload? Do I need all of them?",
    a: "Any of them works. A statement from CAMS or KFintech lists your mutual funds. A CDSL statement also lists the shares and ETFs in your demat accounts, at CDSL and at NSDL. A holdings file from Zerodha, Groww or Dhan works too. Upload whichever you have for each person; if a fund is on two statements, it's counted once.",
  },
  {
    q: "What's the password for my statement PDF?",
    a: "A CDSL statement opens with the first holder's PAN in capital letters. For CAMS and KFintech, it's the password you chose on their form. PocketFolio asks for it once, uses it only to open the file, and doesn't keep it.",
  },
  {
    q: "Does each family member need an account or an OTP?",
    a: "No. One person signs in and adds everyone's statements. Your parents never need to install an app, sign up or share an OTP.",
  },
  {
    q: "Will funds be counted twice if I upload a CAMS statement and a CDSL statement?",
    a: "No. Holdings that appear on more than one statement are matched and counted once.",
  },
  {
    q: "Do you keep my PDF? Who can see my data? Can I delete everything?",
    a: "The PDF is read and then deleted. What we keep is encrypted with a key made for your family alone, and nobody at PocketFolio looks at portfolios. Settings lets you download everything or delete your account, which destroys the key.",
  },
  {
    q: "Is it free? How do you make money?",
    a: "PocketFolio is free to use today. Later, some extra features may become paid; we will say which before that happens. We don't earn from selling funds, showing ads or sharing your data.",
  },
  {
    q: "Do you read my email or SMS, or link my bank?",
    a: "No. You upload statements yourself. There is no inbox, SMS or bank access.",
  },
  {
    q: "Can I add shares from more than one broker, and FD, PPF, EPF or gold?",
    a: "Yes. Holdings files from Zerodha, Groww and Dhan can be added alongside your statements, and FDs, PPF, EPF, gold, silver and gold bonds are added by hand.",
  },
  {
    q: "How is XIRR calculated, and why does it differ from my app?",
    a: "XIRR takes the date and amount of every purchase and redemption, so each SIP instalment counts for exactly as long as it was invested. Apps often show a simple return instead, or only the funds bought through them.",
  },
  {
    q: "Do you give investment advice?",
    a: "No. PocketFolio shows analytics only. It is not registered with SEBI as an investment adviser and never recommends a fund or share.",
  },
]

// ─── The FIRE teaser (M27's calculator, four inputs) ─────────────────────────────────────────────────────────────

export type QuickInputs = { age: number; expenses: number; invested: number; sip: number }

export const QUICK_START: QuickInputs = { age: 34, expenses: 80_000, invested: 40_00_000, sip: 50_000 }

export const QUICK_RANGES = {
  age: { min: 22, max: 60, step: 1 },
  expenses: { min: 20_000, max: 3_00_000, step: 5_000 },
  invested: { min: 0, max: 3_00_00_000, step: 2_50_000 },
  sip: { min: 0, max: 3_00_000, step: 5_000 },
} as const

/** The full calculator's starting assumptions, so the teaser and /fire agree; the footnote states them. */
const quickInputs = (q: QuickInputs): FireInputs =>
  sanitize({ ...DEFAULTS, age: q.age, expenses: q.expenses, sip: q.sip, invested: { equity: q.invested, debt: 0, epf: 0, ppf: 0, gold: 0 } })

export const QUICK_ASSUMPTIONS = (() => {
  const d = DEFAULTS
  const p = (r: number) => `${Math.round(r * 1000) / 10}%`
  return `Same maths as the full calculator: ${p(d.returns.equity)} a year before you stop and ${p(d.postReturn)} after, ${p(d.inflation)} inflation, a SIP that rises ${p(d.stepUp)} a year, and money that lasts to ${d.untilAge}. A rough estimate, not investment advice.`
})()

export type QuickResult = {
  /** The earliest age the money covers the plan; null if not before plan-until. */
  fiAge: number | null
  fiYear: number | null
  /** The FIRE number for stopping then (or at 60 when never), in today's ₹. */
  fireToday: number
}

export function quickFire(q: QuickInputs, year: number): QuickResult {
  const inp = quickInputs(q)
  const fi = fiAgeAtPace(inp)
  const at = fi ?? Math.min(Math.max(60, inp.age), inp.untilAge - 1)
  return {
    fiAge: fi,
    fiYear: fi === null ? null : year + (fi - inp.age),
    fireToday: fireNumber(inp, at) / (1 + inp.inflation) ** (at - inp.age),
  }
}

/**
 * "Signed in, it uses your real portfolio": the demo couple worked out with the same maths. Asha (38) and Vikram's
 * invested wealth is the demo family's minus Meera's; they spend ₹1.1 L a month and run ₹60,000 of SIPs.
 */
export function demoCouple(year: number): { fiAge: number; fiYear: number; extraSip: number; soonerYear: number } | null {
  const age = 38
  const invested = DEMO_FAMILY[1]!.total + DEMO_FAMILY[2]!.total
  const sip = 60_000
  const inp = quickInputs({ age, expenses: 1_10_000, invested, sip })
  const fi = fiAgeAtPace(inp)
  if (fi === null || fi - 3 <= age) return null
  const need = requiredSip({ ...inp, fiAge: fi - 3 })
  if (need === null) return null
  return { fiAge: fi, fiYear: year + (fi - age), extraSip: Math.ceil((need - sip) / 1000) * 1000, soonerYear: year + (fi - 3 - age) }
}
