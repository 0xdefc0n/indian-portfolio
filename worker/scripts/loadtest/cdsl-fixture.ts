// Synthetic CDSL eCAS for load tests: fake holder, PAN, account and amounts; real public mutual-fund ISINs so a
// staging rebuild finds NAVs. Encrypted with the PAN as the user password, like a real eCAS.
// The engine parser (engine/engine/parsers/cdsl.py) reads it with pdfplumber's ruled-line table finder, so every
// table cell has drawn borders; the Worker pre-check (src/lib/pdfcheck.ts) finds "CAS ID" and the labelled PAN.
// Runs in plain Node 22 (type stripping) and in workerd.
import { escapeText, makePdf } from '../../test/helpers/pdf-fixture.ts'

// Public AMFI data (worker/test/fixtures/amfi/NAVAll-excerpt.txt, 25-Nov-2026; Parag Parikh from test/global-setup.ts).
const FUNDS = [
  { isin: 'INF789F01XA0', security: 'UTI AMC LTD#UTI MF- UTI NIFTY 50 INDEX FUND-DIRECT PLAN-GROWTH', nav: 181.9059 },
  { isin: 'INF879O01027', security: 'PPFAS AMC LTD#PPFAS MF- PARAG PARIKH FLEXI CAP FUND-DIRECT PLAN-GROWTH', nav: 92.4113 },
  { isin: 'INF846K01EH3', security: 'AXIS AMC LTD#AXIS MF- AXIS MIDCAP FUND-DIRECT PLAN-GROWTH', nav: 144.71 },
  { isin: 'INF179K01XD8', security: 'HDFC AMC LTD#HDFC MF- HDFC CORPORATE BOND FUND-DIRECT PLAN-GROWTH', nav: 35.3178 },
  { isin: 'INF200KA1YR4', security: 'SBI FUNDS MANAGEMENT LTD#SBI MF- SBI CORPORATE BOND FUND-DIRECT PLAN-GROWTH', nav: 17.1191 },
] as const

const PERIOD_FROM = '01-11-2026'
const PERIOD_TO = '30-11-2026'
const DP_ID = '12099900'
const DP_NAME = 'LOADTEST SECURITIES LIMITED'
const PAGE_H = 842

/** mulberry32: small deterministic PRNG. */
function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Indian digit grouping of an integer count of 10^-decimals units: (12345678, 2) -> '1,23,456.78'. */
function inr(scaled: number, decimals: number): string {
  const s = String(Math.round(scaled)).padStart(decimals + 1, '0')
  const int = s.slice(0, s.length - decimals)
  const frac = s.slice(s.length - decimals)
  const last3 = int.slice(-3)
  const rest = int.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',')
  return (rest ? `${rest},${last3}` : last3) + (decimals ? `.${frac}` : '')
}

// Approximate Helvetica advance widths (1/1000 em), enough to wrap text inside cells.
function textWidth(s: string, size: number): number {
  let w = 0
  for (const c of s) {
    if (/[0-9#$]/.test(c)) w += 556
    else if (/[ .,:/!|il]/.test(c)) w += 278
    else if (/[-()rtfj]/.test(c)) w += 333
    else if (c === 'I') w += 278
    else if (/[MW]/.test(c)) w += 944
    else if (/[mw]/.test(c)) w += 833
    else if (/[A-Z]/.test(c)) w += 722
    else w += 556
  }
  return (w * size) / 1000
}

function wrap(text: string, width: number, size: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(' ').filter(Boolean)) {
    const next = line ? `${line} ${word}` : word
    if (line && textWidth(next, size) > width) {
      lines.push(line)
      line = word
    } else line = next
  }
  if (line) lines.push(line)
  return lines
}

const n = (x: number) => +x.toFixed(2)
const text = (x: number, y: number, size: number, s: string) =>
  `BT /F1 ${size} Tf 1 0 0 1 ${n(x)} ${n(y)} Tm (${escapeText(s)}) Tj ET`
const line = (x1: number, y1: number, x2: number, y2: number) => `${n(x1)} ${n(y1)} m ${n(x2)} ${n(y2)} l S`

/** A ruled table (every cell bordered) with its top-left corner at (x, top). Returns the operators and its bottom y. */
function table(x: number, top: number, widths: number[], rows: string[][], size: number) {
  const pad = 2.5
  const leading = size * 1.25
  const ops: string[] = ['0.5 w']
  let y = top
  const ys = [y]
  for (const row of rows) {
    const cells = row.map((c, i) => wrap(c, widths[i]! - 2 * pad, size))
    const h = Math.max(...cells.map((l) => l.length)) * leading + 2 * pad
    let cx = x
    cells.forEach((lines, i) => {
      lines.forEach((l, k) => ops.push(text(cx + pad, y - pad - size - k * leading, size, l)))
      cx += widths[i]!
    })
    y -= h
    ys.push(y)
  }
  const right = x + widths.reduce((a, b) => a + b, 0)
  for (const yy of ys) ops.push(line(x, yy, right, yy))
  let cx = x
  for (const w of [0, ...widths]) {
    cx += w
    ops.push(line(cx, top, cx, y))
  }
  return { ops, bottom: y }
}

export type CdslStatementOptions = { pan: string; holder: string; seed: number }

/** A password-protected (user password = the PAN) synthetic CDSL eCAS with one demat account and 3–5 MF holdings. */
export function makeCdslStatement(opts: CdslStatementOptions): Uint8Array {
  const { pan, holder, seed } = opts
  const rand = rng(seed)
  const clientId = String(10_000_000 + Math.floor(rand() * 90_000_000))
  const boId = DP_ID + clientId
  const casId = `LT${String(Math.floor(rand() * 1e8)).padStart(8, '0')}`

  // Pick 3–5 funds (deterministic shuffle), with units in thousandths and NAVs in ten-thousandths.
  const pool = FUNDS.map((f) => ({ f, k: rand() })).sort((a, b) => a.k - b.k).map((x) => x.f)
  const count = 3 + Math.floor(rand() * 3)
  const holdings = pool.slice(0, count).map((f) => {
    const milliUnits = Math.round((20 + rand() * 4980) * 1000)
    const navE4 = Math.round(f.nav * 10_000)
    const paise = Math.round((milliUnits * navE4) / 100_000) // units x NAV, to the paisa
    return { ...f, milliUnits, navE4, paise }
  })
  const totalPaise = holdings.reduce((a, h) => a + h.paise, 0)
  const total = inr(totalPaise, 2)

  // Page 1: summary, account table, monthly valuation.
  const p1: string[] = []
  let y = PAGE_H - 50
  const say = (s: string, size = 9, dy = 14) => {
    p1.push(text(36, y, size, s))
    y -= dy
  }
  say('CONSOLIDATED ACCOUNT STATEMENT', 12, 18)
  say(`CAS ID: ${casId}`)
  say(`STATEMENT FOR THE PERIOD FROM ${PERIOD_FROM} TO ${PERIOD_TO}`)
  say(`In the single name of ${holder} (PAN : ${pan})`)
  say('LOAD TEST ADDRESS LINE 1, EXAMPLE CITY 000000', 9, 22)
  say('YOUR CONSOLIDATED PORTFOLIO VALUE', 10, 16)
  say(`Total Portfolio Value ${total}`, 9, 22)
  say('Summary of value of holdings of demat accounts', 9, 8)
  const acct = table(36, y, [120, 260, 60, 83], [
    ['Account Type', 'Account Details', 'No. of ISINs', 'Value in Rs.'],
    ['CDSL Demat Account', `${DP_NAME} DP Id: ${DP_ID} Client Id : ${clientId}`, String(count), total],
    ['Total', '', '', total],
  ], 8)
  p1.push(...acct.ops)
  y = acct.bottom - 24
  say('Consolidated portfolio valuation for the last six months', 9, 8)
  const months = ['Jun 2026', 'Jul 2026', 'Aug 2026', 'Sep 2026', 'Oct 2026', 'Nov 2026']
  const valuation = months.map((m, i) => [m, inr(i === 5 ? totalPaise : totalPaise * (0.9 + rand() * 0.15), 2)])
  p1.push(...table(36, y, [120, 140], [['Month Year', 'Portfolio Valuation (in Rs.)'], ...valuation], 8).ops)

  // Page 2: the account's holdings, below its "BO ID" header.
  const p2: string[] = []
  y = PAGE_H - 50
  const say2 = (s: string, size = 9, dy = 14) => {
    p2.push(text(36, y, size, s))
    y -= dy
  }
  say2('CONSOLIDATED ACCOUNT STATEMENT', 12, 22)
  say2('CDSL Demat Account', 10, 14)
  say2(`DP Name : ${DP_NAME} BO ID : ${boId}`, 9, 14)
  say2(`HOLDING STATEMENT AS ON ${PERIOD_TO}`, 9, 8)
  const dash = '--'
  const rows = holdings.map((h) => {
    const units = inr(h.milliUnits, 3)
    return [h.isin, h.security, units, dash, dash, dash, units, inr(h.navE4, 4), inr(h.paise, 2)]
  })
  const header = ['ISIN', 'Security', 'Current Bal', 'Frozen Bal', 'Pledged Bal', 'Pledge Setup Bal', 'Free Bal', 'Market Price / NAV', 'Value in Rs.']
  p2.push(...table(14, y, [60, 151, 52, 46, 46, 50, 52, 50, 60], [header, ...rows], 6.5).ops)

  return makePdf([{ content: p1.join('\n') }, { content: p2.join('\n') }], { userPassword: pan })
}
