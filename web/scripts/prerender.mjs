// Prerenders the public pages into dist/ after `vite build` and `vite build --ssr` (plan §21.2, M25a).
//   - dist/<page>.html for each PUBLIC_PAGES entry: the page's HTML inside #root, plus its head tags.
//   - dist/index.html (the app shell, served for every app route): marked noindex.
//   - dist/robots.txt, dist/sitemap.xml, dist/llms.txt (M25b) and, once a post is published, dist/blog/feed.xml (M26).
//   - "/" is written to dist/landing.html, which the Worker serves on "/" to visitors without a session (M25b). Its
//     #root carries data-page="/", so the browser renders the landing page there and the app everywhere else.
//   - Unless SITE_ENV=production: every page noindex, robots.txt blocks everything, and _headers adds X-Robots-Tag.
//   - _headers gets the security headers (M16, plan §17 Phase 6), with a CSP that allows each inline script the
//     pages carry by its hash (today only the theme script), so a new inline script fails closed instead of running.
// Fails the build if a page renders without its <h1> or its head tags, so a broken prerender never ships.
import { createHash } from "node:crypto"
import { mkdir, readFile, rm, writeFile } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const dist = path.join(web, "dist")
const ssrOut = path.join(web, "dist-ssr")
const indexable = process.env.SITE_ENV === "production"
// React's production server build (smaller markup, no dev warnings); read when react-dom is first imported below.
process.env.NODE_ENV ??= "production"

const { render, headTags, llmsTxt, PUBLIC_PAGES, robotsTxt, rssXml, sitemapXml } = await import(
  pathToFileURL(path.join(ssrOut, "entry-server.js")).href
)

const shell = await readFile(path.join(dist, "index.html"), "utf8")
const TITLE = /<title>[^<]*<\/title>/
const ROOT = '<div id="root"></div>'
if (!TITLE.test(shell) || !shell.includes(ROOT)) throw new Error("prerender: dist/index.html has no <title> or empty #root")

const fail = (msg) => {
  throw new Error(`prerender: ${msg}`)
}

// How React writes text into HTML, so a title like "Your family's wealth" is found as "Your family&#x27;s wealth".
const reactText = (s) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;")

for (const page of PUBLIC_PAGES) {
  const body = await render(page.path)
  if (!body.includes(`>${reactText(page.h1)}</h1>`)) fail(`${page.path} rendered without its <h1> "${page.h1}"`)
  // A function, so a `$&` or `$1` in the page's text is never read as a replacement pattern.
  const root = page.path === "/" ? '<div id="root" data-page="/">' : '<div id="root">'
  const html = shell.replace(TITLE, () => headTags(page, { indexable })).replace(ROOT, () => `${root}${body}</div>`)
  await mkdir(path.dirname(path.join(dist, page.file)), { recursive: true })
  await writeFile(path.join(dist, page.file), html)
  console.log(`prerender: ${page.path} → dist/${page.file} (${(html.length / 1024).toFixed(1)} KB)`)
}

// The app shell: every route that isn't a public page (the dashboard, members, settings, login) stays out of search.
await writeFile(
  path.join(dist, "index.html"),
  shell.replace(TITLE, (t) => `${t}\n    <meta name="robots" content="noindex, nofollow" />`),
)

await writeFile(path.join(dist, "robots.txt"), robotsTxt({ indexable }))
await writeFile(path.join(dist, "sitemap.xml"), sitemapXml())
await writeFile(path.join(dist, "llms.txt"), llmsTxt())
const feed = rssXml()
if (feed) await writeFile(path.join(dist, "blog", "feed.xml"), feed)

// Security headers for every page and file (M16). The Worker adds its own to /api responses (worker/src/lib/
// security-headers.ts). _headers also applies to the pages the Worker serves through env.ASSETS ("/").
const inlineHashes = new Set()
for (const file of ["index.html", ...PUBLIC_PAGES.map((p) => p.file)]) {
  const html = await readFile(path.join(dist, file), "utf8")
  for (const m of html.matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/g)) {
    const attrs = m[1] ?? ""
    if (/\ssrc=/.test(attrs) || /type="application\/ld\+json"/.test(attrs)) continue // files are 'self'; data isn't run
    inlineHashes.add(`'sha256-${createHash("sha256").update(m[2]).digest("base64")}'`)
  }
}
const TURNSTILE = "https://challenges.cloudflare.com"
// Cloudflare Web Analytics, injected by the zone (owner, 2026-12-02: keep it on): the beacon script and where it reports.
const CF_ANALYTICS = "https://static.cloudflareinsights.com"
const CF_ANALYTICS_REPORT = "https://cloudflareinsights.com"
// Bot Fight Mode's inline "JavaScript Detections" snippet changes on every response, so no hash can allow it: the
// Worker adds a fresh nonce to script-src on every page (worker/src/lib/security-headers.ts), which Cloudflare
// copies onto the script it injects.
const csp = [
  "default-src 'self'",
  `script-src 'self' ${[...inlineHashes].sort().join(" ")} ${TURNSTILE} ${CF_ANALYTICS}`.replace(/\s+/g, " "),
  "style-src 'self' 'unsafe-inline'", // React style attributes and the chart's <style>; no script runs from CSS
  "img-src 'self' data: blob: https://*.googleusercontent.com", // Google profile pictures
  "font-src 'self'",
  `connect-src 'self' ${TURNSTILE} ${CF_ANALYTICS_REPORT}`,
  `frame-src ${TURNSTILE}`,
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "upgrade-insecure-requests",
].join("; ")
// One block per path: Workers Static Assets keeps only the last block for a repeated path (seen with wrangler 4.170),
// so lines are merged into the existing blocks instead of appending new ones.
const headersFile = path.join(dist, "_headers")
const blocks = new Map() // path → header lines
let current = null
for (const line of (await readFile(headersFile, "utf8")).split("\n")) {
  if (/^\S/.test(line) && !line.startsWith("#")) blocks.set((current = line.trim()), blocks.get(line.trim()) ?? [])
  else if (/^\s+\S/.test(line) && current) blocks.get(current).push(line.trim())
}
const add = (p, ...lines) => blocks.set(p, [...(blocks.get(p) ?? []), ...lines])
add(
  "/*",
  `Content-Security-Policy: ${csp}`,
  "Strict-Transport-Security: max-age=31536000; includeSubDomains",
  "X-Content-Type-Options: nosniff",
  "X-Frame-Options: DENY",
  "Referrer-Policy: strict-origin-when-cross-origin",
  "Permissions-Policy: camera=(self), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
  "Cross-Origin-Opener-Policy: same-origin",
)
add("/sw.js", "! Content-Security-Policy") // a service worker's own CSP would limit the requests it makes
if (!indexable) add("/*", "X-Robots-Tag: noindex, nofollow") // not production (SITE_ENV unset): nothing is indexed
const headers = [
  "# Workers Static Assets headers: public/_headers (plan §13A.1) plus the security headers (M16), merged by",
  "# scripts/prerender.mjs. The service worker and the manifest must never be served stale.",
  // "/*" first: a "! Header" line only detaches a header that an earlier block set.
  ...[...blocks].sort(([a], [b]) => (a === "/*" ? -1 : b === "/*" ? 1 : 0)).map(([p, lines]) => [p, ...lines.map((l) => `  ${l}`)].join("\n")),
].join("\n") + "\n"
await writeFile(headersFile, headers)

await rm(ssrOut, { recursive: true, force: true })
console.log(`prerender: ${PUBLIC_PAGES.length} pages, ${indexable ? "indexable (production)" : "noindex (not production)"}`)
