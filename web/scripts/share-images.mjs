// Draws the share images (Open Graph and Twitter) for the public pages that aren't blog posts (M25b): public/og/<name>.png,
// 1200 × 630. Blog posts use their covers (scripts/blog-covers.mjs). Same look as the covers: design system v2's dark
// tokens, gold, a glass card, Geist; the drawings use the landing page's demo family and shapes, never real figures.
//
//   PLAYWRIGHT=<path to playwright> CHROME=<chromium executable> node scripts/share-images.mjs [name…]
// Re-run it when a page's title or the demo family changes.
import { mkdirSync, readFileSync } from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"

const web = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..")
const out = path.join(web, "public/og")
const req = createRequire(import.meta.url)
const { chromium } = req(process.env.PLAYWRIGHT ?? "playwright")
const sharp = req("sharp")

const font = (pkg, file) => `data:font/woff2;base64,${readFileSync(path.join(web, "node_modules/@fontsource-variable", pkg, "files", file)).toString("base64")}`
const GEIST = font("geist", "geist-latin-wght-normal.woff2")
const MONO = font("geist-mono", "geist-mono-latin-wght-normal.woff2")
const WORDMARK = readFileSync(path.join(web, "public/brand/wordmark-dark.svg"), "utf8")

// Dark theme tokens (src/index.css .dark)
const T = { bg: "#0B0D12", fg: "#EEEAE1", muted: "#A29D92", primary: "#E2B65E", gold: "#D9A847", gain: "#4FD69C", surface2: "#1A1E27", line: "rgba(255,255,255,.10)", mf: "#8391FF", stocks: "#7FB2E8", fd: "#5FC4B4", au: "#E9D8A6" }

const chip = (x, y, w, label, on = false) =>
  `<rect x="${x}" y="${y}" width="${w}" height="34" rx="17" fill="${on ? T.gold : "rgba(255,255,255,.06)"}" stroke="${on ? "none" : T.line}"/>` +
  `<text x="${x + w / 2}" y="${y + 22}" text-anchor="middle" font-size="15" font-weight="${on ? 600 : 500}" fill="${on ? "#1C1406" : T.fg}">${label}</text>`
const lines = (x, y, n, w, gap = 18) =>
  Array.from({ length: n }, (_, i) => `<rect x="${x}" y="${y + i * gap}" width="${w * (i % 3 === 2 ? 0.6 : i % 2 ? 0.85 : 1)}" height="7" rx="3.5" fill="rgba(255,255,255,.12)"/>`).join("")

/** The landing page's demo sparkline (lib/landing.ts `sparkline`), scaled into a box. */
function spark(x, y, w, h, seed = 1) {
  const pts = Array.from({ length: 49 }, (_, i) => {
    const v = 0.18 + (i / 48) * 0.62 + Math.sin(i * 0.55 + seed) * 0.045 + Math.sin(i * 0.19 + seed * 2) * 0.06
    return [x + (i / 48) * w, y + h - v * h]
  })
  const d = pts.map(([px, py], i) => `${i ? "L" : "M"}${px.toFixed(1)} ${py.toFixed(1)}`).join(" ")
  return `<path d="${d} L${x + w} ${y + h} L${x} ${y + h} Z" fill="${T.gold}" fill-opacity=".12"/><path d="${d}" fill="none" stroke="${T.gold}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`
}

const SHIELD = "M12 2.8l7.2 2.9v5.4c0 4.6-3.1 8.4-7.2 10.1-4.1-1.7-7.2-5.5-7.2-10.1V5.7z"
const shield = (cx, cy, s) => `<g transform="translate(${cx - 12 * s} ${cy - 12 * s}) scale(${s})">
  <circle cx="12" cy="12" r="13" fill="${T.gain}" fill-opacity=".10"/>
  <path d="${SHIELD}" fill="${T.gain}" fill-opacity=".14" stroke="${T.gain}" stroke-width=".9" stroke-linejoin="round"/>
  <path d="M9.9 11.2V9.1a2.1 2.1 0 0 1 4.2 0v2.1" fill="none" stroke="${T.gain}" stroke-width="1.1" stroke-linecap="round"/>
  <rect x="8.3" y="10.8" width="7.4" height="5.8" rx="1.3" fill="${T.gain}"/>
  <path d="M12 12.9v1.6" stroke="${T.bg}" stroke-width="1.1" stroke-linecap="round"/></g>`

/** A policy page: a document with a small shield on it. */
const policy = (badge) => `
  <rect x="70" y="40" width="240" height="310" rx="18" fill="${T.surface2}" stroke="${T.line}"/>
  <rect x="96" y="70" width="${badge.length * 10 + 28}" height="26" rx="6" fill="${T.gold}"/>
  <text x="${96 + (badge.length * 10 + 28) / 2}" y="88" text-anchor="middle" font-size="13" font-weight="700" fill="#1C1406">${badge}</text>
  ${lines(96, 120, 10, 188)}
  ${shield(300, 300, 4.6)}`

/** One drawing per page, in a 400 × 400 box. */
const PAGES = {
  home: {
    label: "For Indian families",
    title: "Your whole family's wealth, in one place.",
    site: "pocketfolio.in",
    art: () => `
      ${chip(20, 24, 104, "Everyone", true)}${chip(132, 24, 72, "Asha")}${chip(212, 24, 84, "Vikram")}${chip(304, 24, 76, "Meera")}
      <text x="20" y="96" font-size="16" fill="${T.muted}">Family wealth</text>
      <text x="20" y="140" font-family="GeistMono" font-size="40" font-weight="500" fill="${T.fg}">₹86,40,210</text>
      <text x="20" y="168" font-size="16" fill="${T.gain}"><tspan font-family="GeistMono">+₹12,480 (0.14%)</tspan> today</text>
      ${spark(20, 184, 360, 74)}
      ${[["Mutual funds", "₹52.1L", T.mf, 0.6], ["Stocks & ETFs", "₹14.8L", T.stocks, 0.17], ["FD, PPF & EPF", "₹15.6L", T.fd, 0.18], ["Gold & silver", "₹3.9L", T.au, 0.05]].map(([l, v, c, f], i) => {
        const x = 20 + (i % 2) * 186
        const y = 282 + Math.floor(i / 2) * 60
        return `<text x="${x}" y="${y}" font-size="13" fill="${T.muted}">${l}</text>
          <text x="${x}" y="${y + 22}" font-family="GeistMono" font-size="17" font-weight="500" fill="${T.fg}">${v}</text>
          <rect x="${x}" y="${y + 32}" width="170" height="5" rx="2.5" fill="rgba(255,255,255,.07)"/><rect x="${x}" y="${y + 32}" width="${Math.max(6, 170 * f)}" height="5" rx="2.5" fill="${c}"/>`
      }).join("")}`,
  },
  fire: {
    label: "Free calculator",
    title: "FIRE calculator for India",
    site: "pocketfolio.in/fire",
    art: () => `
      <text x="20" y="44" font-size="17" fill="${T.muted}">Financially free at</text>
      <text x="20" y="130" font-family="GeistMono" font-size="96" font-weight="500" fill="${T.primary}">55</text>
      <text x="160" y="128" font-size="17" fill="${T.muted}">in 21 years</text>
      <text x="20" y="176" font-size="17" fill="${T.muted}">FIRE number <tspan font-family="GeistMono" fill="${T.fg}">₹3.00Cr</tspan> in today's money</text>
      ${[["Your age", 0.32], ["Monthly expenses", 0.22], ["Invested today", 0.14], ["Monthly SIP", 0.17]].map(([l, f], i) => {
        const y = 222 + i * 44
        return `<text x="20" y="${y}" font-size="14" fill="${T.muted}">${l}</text>
          <rect x="20" y="${y + 12}" width="360" height="6" rx="3" fill="rgba(255,255,255,.08)"/>
          <rect x="20" y="${y + 12}" width="${360 * f}" height="6" rx="3" fill="${T.gold}"/>
          <circle cx="${20 + 360 * f}" cy="${y + 15}" r="9" fill="${T.gold}" stroke="${T.bg}" stroke-width="3"/>`
      }).join("")}`,
  },
  blog: {
    label: "Guides",
    title: "Plain guides for Indian families",
    site: "pocketfolio.in/blog",
    art: () => `
      ${[0, 1, 2].map((i) => `<rect x="${44 + i * 22}" y="${40 + i * 30}" width="260" height="300" rx="18" fill="${T.surface2}" stroke="${i === 2 ? T.primary : T.line}" stroke-opacity="${i === 2 ? 0.55 : 1}"/>`).join("")}
      <rect x="112" y="124" width="76" height="26" rx="6" fill="${T.gold}"/><text x="150" y="142" text-anchor="middle" font-size="13" font-weight="700" fill="#1C1406">GUIDE</text>
      ${lines(112, 172, 8, 196)}
      ${chip(60, 362, 96, "CAMS")}${chip(164, 362, 80, "CDSL")}${chip(252, 362, 96, "Family")}`,
  },
  privacy: { label: "Your data", title: "Privacy policy", site: "pocketfolio.in/privacy", art: () => policy("PRIVACY") },
  terms: { label: "The rules", title: "Terms of use", site: "pocketfolio.in/terms", art: () => policy("TERMS") },
  security: {
    label: "Security",
    title: "How we protect your family's data",
    site: "pocketfolio.in/security",
    art: () => `
      ${shield(200, 150, 9)}
      ${[["AES-256, a key per family", 300], ["PDFs deleted after reading", 336], ["Passwords never stored", 372]].map(([t, y]) => `
        <path d="M44 ${y - 6} l7 7 l13 -13" fill="none" stroke="${T.gain}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
        <text x="80" y="${y}" font-size="18" fill="${T.fg}">${t}</text>`).join("")}`,
  },
}

const html = (p, art) => `<!doctype html><html><head><meta charset="utf-8"><style>
  @font-face { font-family: Geist; src: url(${GEIST}) format("woff2"); font-weight: 100 900; }
  @font-face { font-family: GeistMono; src: url(${MONO}) format("woff2"); font-weight: 100 900; }
  * { margin: 0; box-sizing: border-box; }
  body { width: 1200px; height: 630px; overflow: hidden; background: ${T.bg}; color: ${T.fg}; font-family: Geist, sans-serif; position: relative; }
  .dots { position: absolute; inset: 0; background-image: radial-gradient(rgba(255,255,255,.05) 1px, transparent 1px); background-size: 22px 22px; }
  .glow { position: absolute; width: 760px; height: 760px; right: -220px; top: -330px; background: radial-gradient(closest-side, rgba(217,168,71,.20), transparent); }
  .left { position: absolute; left: 72px; top: 64px; bottom: 60px; width: 570px; display: flex; flex-direction: column; }
  .mark svg { height: 36px; width: auto; display: block; }
  .label { margin-top: auto; color: ${T.primary}; font-size: 22px; font-weight: 500; }
  h1 { margin-top: 14px; font-size: 60px; line-height: 1.06; font-weight: 600; letter-spacing: -0.025em; text-wrap: balance; }
  .site { margin-top: 30px; color: ${T.muted}; font-size: 20px; }
  .card { position: absolute; right: 64px; top: 95px; width: 440px; height: 440px; border-radius: 32px; background: rgba(255,255,255,.035);
          box-shadow: inset 0 0 0 1px rgba(255,255,255,.08), inset 0 1px 0 rgba(255,255,255,.05), 0 50px 100px -50px rgba(0,0,0,.6); }
  .card::after { content: ""; position: absolute; left: 40px; right: 40px; top: 0; height: 1px; background: linear-gradient(90deg, transparent, rgba(226,182,94,.75), transparent); }
  .card svg { position: absolute; left: 20px; top: 20px; }
  text { font-family: Geist, sans-serif; }
</style></head><body>
  <div class="dots"></div><div class="glow"></div>
  <div class="left">
    <div class="mark">${WORDMARK}</div>
    <div class="label">${p.label}</div>
    <h1>${p.title.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</h1>
    <div class="site">${p.site}</div>
  </div>
  <div class="card"><svg width="400" height="400" viewBox="0 0 400 400">${art}</svg></div>
</body></html>`

const only = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.CHROME })
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 })
for (const [name, p] of Object.entries(PAGES)) {
  if (only.length && !only.includes(name)) continue
  await page.setContent(html(p, p.art()), { waitUntil: "load" })
  await page.evaluate(() => document.fonts.ready)
  const png = await page.screenshot()
  await sharp(png).png({ compressionLevel: 9, palette: true, quality: 90 }).toFile(path.join(out, `${name}.png`))
  console.log(`share image: ${name}`)
}
await browser.close()
