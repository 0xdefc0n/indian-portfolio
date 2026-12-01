// Draws each blog post's cover (M26): content/blog/<slug>/cover.png, 2400 × 1260 (1200 × 630 at 2×). The cover is shown
// on the post and its card, and is the share image. Design system v2 only (plan §13): the dark theme's tokens, gold,
// a glass card, Geist; the drawings use made-up shapes, never real figures.
//
//   PLAYWRIGHT=<path to playwright> CHROME=<chromium executable> node scripts/blog-covers.mjs [slug…]
// Re-run it when a post's title changes. Drafts get covers too (they stay out of builds with their post).
import { mkdirSync, readdirSync, readFileSync } from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"

const web = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..")
const dir = path.join(web, "content/blog")
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? "playwright")

const font = (pkg, file) => `data:font/woff2;base64,${readFileSync(path.join(web, "node_modules/@fontsource-variable", pkg, "files", file)).toString("base64")}`
const GEIST = font("geist", "geist-latin-wght-normal.woff2")
const MONO = font("geist-mono", "geist-mono-latin-wght-normal.woff2")
const WORDMARK = readFileSync(path.join(web, "public/brand/wordmark-dark.svg"), "utf8")

// Dark theme tokens (src/index.css .dark)
const T = { bg: "#0B0D12", fg: "#EEEAE1", muted: "#A29D92", primary: "#E2B65E", gold: "#D9A847", goldHi: "#EBC679", gain: "#4FD69C", surface2: "#1A1E27", stocks: "#6CB8FF", teal: "#3FD8B0", line: "rgba(255,255,255,.10)" }

const chip = (x, y, w, label, on = false) =>
  `<rect x="${x}" y="${y}" width="${w}" height="34" rx="17" fill="${on ? T.gold : "rgba(255,255,255,.06)"}" stroke="${on ? "none" : T.line}"/>` +
  `<text x="${x + w / 2}" y="${y + 22}" text-anchor="middle" font-size="15" font-weight="${on ? 600 : 500}" fill="${on ? "#1C1406" : T.fg}">${label}</text>`
const lines = (x, y, n, w, gap = 18) =>
  Array.from({ length: n }, (_, i) => `<rect x="${x}" y="${y + i * gap}" width="${w * (i % 3 === 2 ? 0.6 : i % 2 ? 0.85 : 1)}" height="7" rx="3.5" fill="rgba(255,255,255,.12)"/>`).join("")

/** One drawing per post, in a 400 × 400 box. Shapes only; any numbers are the posts' own made-up examples. */
const ART = {
  "cas-statement-download-password": () => `
    <rect x="70" y="40" width="220" height="290" rx="18" fill="${T.surface2}" stroke="${T.line}"/>
    <rect x="96" y="70" width="64" height="26" rx="6" fill="${T.gold}"/><text x="128" y="88" text-anchor="middle" font-size="13" font-weight="700" fill="#1C1406">PDF</text>
    ${lines(96, 120, 8, 168)}
    <rect x="150" y="230" width="210" height="120" rx="20" fill="#13161D" stroke="${T.primary}" stroke-opacity=".55"/>
    <path d="M196 280 v-14 a19 19 0 0 1 38 0 v14" fill="none" stroke="${T.primary}" stroke-width="5"/>
    <rect x="186" y="278" width="58" height="44" rx="9" fill="${T.primary}"/>
    <text x="300" y="298" text-anchor="middle" font-family="GeistMono" font-size="20" letter-spacing="2" fill="${T.fg}">••••••</text>
    ${chip(20, 362, 80, "CAMS")}${chip(108, 362, 96, "KFintech")}${chip(212, 362, 76, "NSDL")}${chip(296, 362, 76, "CDSL")}`,
  "track-family-mutual-funds-one-place": () => `
    ${chip(20, 30, 104, "Everyone", true)}${chip(132, 30, 72, "Asha")}${chip(212, 30, 84, "Vikram")}${chip(304, 30, 76, "Meera")}
    ${[["Asha", [0.42, 0.22, 0.12, 0.06]], ["Vikram", [0.2, 0.28, 0.1, 0.02]], ["Meera", [0.18, 0, 0.14, 0.06]]].map(([n, parts], i) => {
      const y = 138 + i * 74
      let x = 20
      const segs = parts.map((f, j) => {
        const w = 360 * f
        const r = w > 0 ? `<rect x="${x}" y="${y}" width="${Math.max(w - 3, 0)}" height="16" rx="4" fill="${[T.primary, T.stocks, T.teal, "#E9D8A6"][j]}"/>` : ""
        x += w
        return r
      })
      return `<text x="20" y="${126 + i * 74}" font-size="16" fill="${T.muted}">${n}</text>
      <rect x="20" y="${y}" width="360" height="16" rx="4" fill="rgba(255,255,255,.06)"/>${segs.join("")}`
    }).join("")}
    <rect x="20" y="344" width="360" height="1" fill="${T.line}"/>
    ${[["Funds", T.primary], ["Stocks", T.stocks], ["FD · PPF · EPF", T.teal], ["Gold", "#E9D8A6"]].map(([l, c], i) => `<circle cx="${28 + [0, 82, 172, 312][i]}" cy="372" r="6" fill="${c}"/><text x="${40 + [0, 82, 172, 312][i]}" y="377" font-size="14" fill="${T.muted}">${l}</text>`).join("")}`,
  "cams-kfintech-nsdl-cdsl-cas-difference": () => `
    <rect x="30" y="50" width="200" height="270" rx="18" fill="${T.surface2}" stroke="${T.line}"/>
    <text x="54" y="88" font-size="18" font-weight="600" fill="${T.fg}">CAS</text><text x="54" y="110" font-size="13" fill="${T.muted}">CAMS · KFintech</text>
    ${lines(54, 136, 3, 150)}
    <rect x="170" y="90" width="200" height="270" rx="18" fill="#13161D" stroke="${T.line}"/>
    <text x="194" y="128" font-size="18" font-weight="600" fill="${T.fg}">eCAS</text><text x="194" y="150" font-size="13" fill="${T.muted}">NSDL · CDSL</text>
    ${lines(194, 176, 2, 150)}
    <rect x="44" y="224" width="312" height="40" rx="10" fill="${T.primary}" fill-opacity=".14" stroke="${T.primary}" stroke-width="2"/>
    <rect x="60" y="240" width="140" height="8" rx="4" fill="${T.primary}"/><text x="336" y="250" text-anchor="end" font-size="14" font-weight="600" fill="${T.primary}">×2</text>
    ${lines(194, 290, 3, 150)}`,
  "xirr-sip-family": () => {
    const pts = Array.from({ length: 12 }, (_, i) => [40 + i * 30, 300 - i * 14 - Math.round(10 * Math.sin(i * 1.3))])
    return `
    ${[100, 170, 240, 310].map((y) => `<rect x="30" y="${y}" width="350" height="1" fill="${T.line}"/>`).join("")}
    <path d="M${pts.map((p) => p.join(" ")).join(" L")}" fill="none" stroke="${T.primary}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
    ${pts.map(([x]) => `<rect x="${x - 7}" y="338" width="14" height="${22}" rx="3" fill="${T.stocks}" fill-opacity=".7"/>`).join("")}
    <circle cx="${pts[11][0]}" cy="${pts[11][1]}" r="8" fill="${T.primary}"/>
    <rect x="236" y="40" width="144" height="56" rx="14" fill="#13161D" stroke="${T.primary}" stroke-opacity=".6"/>
    <text x="252" y="64" font-size="13" fill="${T.muted}">XIRR</text><text x="252" y="86" font-family="GeistMono" font-size="20" font-weight="600" fill="${T.fg}">10.15%</text>
    <text x="30" y="390" font-size="13" fill="${T.muted}">Monthly SIP instalments</text>`
  },
  "mutual-fund-overlap": () => `
    <circle cx="150" cy="160" r="105" fill="${T.primary}" fill-opacity=".16" stroke="${T.primary}" stroke-width="2.5"/>
    <circle cx="250" cy="160" r="105" fill="${T.stocks}" fill-opacity=".16" stroke="${T.stocks}" stroke-width="2.5"/>
    <circle cx="200" cy="245" r="105" fill="${T.teal}" fill-opacity=".14" stroke="${T.teal}" stroke-width="2.5"/>
    <text x="110" y="120" font-size="15" fill="${T.muted}">Fund A</text><text x="258" y="120" font-size="15" fill="${T.muted}">Fund B</text><text x="174" y="318" font-size="15" fill="${T.muted}">Fund C</text>
    <circle cx="200" cy="190" r="22" fill="${T.gold}"/><text x="200" y="196" text-anchor="middle" font-size="15" font-weight="700" fill="#1C1406">P</text>`,
  "mutual-fund-benchmark-scorecard": () => {
    const fund = "40 300 C90 280 120 230 170 220 S240 160 290 150 S350 100 370 90"
    const index = "40 300 C90 290 120 260 170 250 S240 200 290 190 S350 150 370 140"
    return `
    ${[120, 190, 260, 330].map((y) => `<rect x="30" y="${y}" width="350" height="1" fill="${T.line}"/>`).join("")}
    <path d="M${index}" fill="none" stroke="${T.muted}" stroke-width="3" stroke-dasharray="8 8"/>
    <path d="M${fund}" fill="none" stroke="${T.primary}" stroke-width="4" stroke-linecap="round"/>
    <text x="34" y="368" font-size="14" fill="${T.primary}">— Fund</text><text x="120" y="368" font-size="14" fill="${T.muted}">- - Index (TRI)</text>
    <circle cx="300" cy="50" r="40" fill="none" stroke="rgba(255,255,255,.1)" stroke-width="8"/>
    <circle cx="300" cy="50" r="40" fill="none" stroke="${T.primary}" stroke-width="8" stroke-linecap="round" stroke-dasharray="${(2 * Math.PI * 40 * 0.68).toFixed(1)} 999" transform="rotate(-90 300 50)"/>
    <text x="300" y="57" text-anchor="middle" font-family="GeistMono" font-size="20" font-weight="600" fill="${T.fg}">68</text>`
  },
  "find-parents-mutual-funds-shares": () => `
    <rect x="40" y="20" width="320" height="360" rx="20" fill="${T.surface2}" stroke="${T.line}"/>
    ${["PAN and old emails", "Detailed CAS", "MITRA search", "NSDL / CDSL", "Bank statements", "IEPF"].map((l, i) => `
      <rect x="66" y="${52 + i * 54}" width="26" height="26" rx="7" fill="${i < 4 ? T.gold : "none"}" stroke="${i < 4 ? "none" : T.muted}" stroke-width="2"/>
      ${i < 4 ? `<path d="M${72} ${66 + i * 54} l6 6 l11 -12" fill="none" stroke="#1C1406" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>` : ""}
      <text x="108" y="${71 + i * 54}" font-size="17" fill="${i < 4 ? T.fg : T.muted}">${l}</text>`).join("")}`,
  "fire-number-india": () => `
    ${[90, 170, 250, 330].map((y) => `<rect x="30" y="${y}" width="350" height="1" fill="${T.line}"/>`).join("")}
    <path d="M40 330 C110 320 160 270 210 160 C230 120 245 100 260 98 C300 100 340 150 370 230" fill="none" stroke="${T.primary}" stroke-width="4" stroke-linecap="round"/>
    <path d="M40 330 C110 322 160 285 210 200 C230 170 245 156 260 154 C300 165 330 250 352 330" fill="none" stroke="${T.muted}" stroke-width="3" stroke-dasharray="8 8"/>
    <rect x="258" y="40" width="2" height="58" fill="${T.primary}"/><path d="M260 40 h34 l-8 10 l8 10 h-34 z" fill="${T.gold}"/>
    <text x="40" y="372" font-size="14" fill="${T.primary}">— 31× (year by year)</text><text x="210" y="372" font-size="14" fill="${T.muted}">- - 25×</text>`,
}

const html = (post, art) => `<!doctype html><html><head><meta charset="utf-8"><style>
  @font-face { font-family: Geist; src: url(${GEIST}) format("woff2"); font-weight: 100 900; }
  @font-face { font-family: GeistMono; src: url(${MONO}) format("woff2"); font-weight: 100 900; }
  * { margin: 0; box-sizing: border-box; }
  body { width: 1200px; height: 630px; overflow: hidden; background: ${T.bg}; color: ${T.fg}; font-family: Geist, sans-serif; position: relative; }
  .dots { position: absolute; inset: 0; background-image: radial-gradient(rgba(255,255,255,.05) 1px, transparent 1px); background-size: 22px 22px; }
  .glow { position: absolute; width: 760px; height: 760px; right: -220px; top: -330px; background: radial-gradient(closest-side, rgba(217,168,71,.20), transparent); }
  .left { position: absolute; left: 72px; top: 64px; bottom: 60px; width: 610px; display: flex; flex-direction: column; }
  .mark svg { height: 36px; width: auto; display: block; }
  .label { margin-top: auto; color: ${T.primary}; font-size: 22px; font-weight: 500; }
  h1 { margin-top: 14px; font-size: 56px; line-height: 1.08; font-weight: 600; letter-spacing: -0.025em; text-wrap: balance; }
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
    <div class="label">${post.label}</div>
    <h1 id="t">${post.title.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</h1>
    <div class="site">pocketfolio.in/blog</div>
  </div>
  <div class="card"><svg width="400" height="400" viewBox="0 0 400 400">${art}</svg></div>
</body></html>`

const LABEL = { statements: "Statements", cas: "Statements", family: "Family wealth", xirr: "Returns", returns: "Returns", overlap: "Fund overlap", benchmark: "Benchmarks", inheritance: "Family wealth", fire: "FIRE and retirement" }

const only = process.argv.slice(2)
const posts = readdirSync(dir)
  .filter((f) => f.endsWith(".md") && f !== "README.md")
  .map((f) => {
    const src = readFileSync(path.join(dir, f), "utf8")
    const field = (k) => (new RegExp(`^${k}:\\s*(.*)$`, "m").exec(src)?.[1] ?? "").trim().replace(/^"(.*)"$/, "$1")
    const tags = field("tags").replace(/[[\]]/g, "").split(",").map((t) => t.trim())
    return { slug: f.slice(0, -3), title: field("title"), label: LABEL[tags[0]] ?? "Guides" }
  })
  .filter((p) => !only.length || only.includes(p.slug))

const browser = await chromium.launch({ executablePath: process.env.CHROME })
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 2 })
for (const post of posts) {
  const art = ART[post.slug]
  if (!art) {
    console.log(`skip ${post.slug}: no drawing in ART`)
    continue
  }
  await page.setContent(html(post, art()), { waitUntil: "load" })
  await page.evaluate(() => document.fonts.ready)
  // Long titles step down until they fit in four lines.
  await page.evaluate(() => {
    const t = document.getElementById("t")
    for (let size = 56; size > 38 && t.getBoundingClientRect().height > 4 * size * 1.08 + 2; size -= 2) t.style.fontSize = `${size - 2}px`
  })
  mkdirSync(path.join(dir, post.slug), { recursive: true })
  await page.screenshot({ path: path.join(dir, post.slug, "cover.png") })
  console.log(`cover: ${post.slug}`)
}
await browser.close()
