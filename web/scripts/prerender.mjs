// Prerenders the public pages into dist/ after `vite build` and `vite build --ssr` (plan §21.2, M25a).
//   - dist/<page>.html for each PUBLIC_PAGES entry: the page's HTML inside #root, plus its head tags.
//   - dist/index.html (the app shell, served for every app route): marked noindex.
//   - dist/robots.txt, dist/sitemap.xml, dist/llms.txt (M25b) and, once a post is published, dist/blog/feed.xml (M26).
//   - "/" is written to dist/landing.html, which the Worker serves on "/" to visitors without a session (M25b). Its
//     #root carries data-page="/", so the browser renders the landing page there and the app everywhere else.
//   - Unless SITE_ENV=production: every page noindex, robots.txt blocks everything, and _headers adds X-Robots-Tag.
// Fails the build if a page renders without its <h1> or its head tags, so a broken prerender never ships.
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

if (!indexable) {
  const headers = path.join(dist, "_headers")
  const current = await readFile(headers, "utf8")
  await writeFile(headers, `${current.trimEnd()}\n\n# Not production (SITE_ENV unset): nothing is indexed.\n/*\n  X-Robots-Tag: noindex, nofollow\n`)
}

await rm(ssrOut, { recursive: true, force: true })
console.log(`prerender: ${PUBLIC_PAGES.length} pages, ${indexable ? "indexable (production)" : "noindex (not production)"}`)
