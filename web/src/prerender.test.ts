// The built output (plan §21.2, M25a): each public page is real HTML with its content and metadata, and the app
// shell is noindex. Reads web/dist, so it runs after `npm run build` (CI builds first).
import { describe, expect, it } from "vitest"

import { POSTS } from "@/lib/blog"
import { parsePost } from "@/lib/blog-source"
import { FIRE_FAQ } from "@/lib/fire-content"
import { DEMO_FAMILY, HEADLINE, LANDING_FAQ, QUICK_ASSUMPTIONS, SECURITY, STEPS } from "@/lib/landing"
import { articleJsonLd, fullTitle, PUBLIC_PAGES, SITE } from "@/lib/seo"

const built = import.meta.glob<string>("../dist/**/*.html", { query: "?raw", import: "default", eager: true })
const file = (name: string) => built[`../dist/${name}`]
// dist/_headers (M16: security headers and the CSP written by scripts/prerender.mjs).
const headerFiles = import.meta.glob<string>("../dist/_header*", { query: "?raw", import: "default", eager: true })
const text = import.meta.glob<string>("../dist/**/*.xml", { query: "?raw", import: "default", eager: true })
// Every image file name the build ships (names only; the files aren't read).
const images = Object.keys(import.meta.glob("../dist/**/*.{webp,png,jpg}"))
// Every text file the build ships (pages, chunks, styles, feeds), for the "no draft anywhere" check.
const shipped = import.meta.glob<string>("../dist/**/*.{html,js,css,xml,txt,json,webmanifest}", { query: "?raw", import: "default", eager: true })
const sources = import.meta.glob<string>("../content/blog/*.md", { query: "?raw", import: "default", eager: true })
const drafts = Object.entries(sources)
  .filter(([f]) => !f.endsWith("/README.md"))
  .map(([f, src]) => parsePost(f.split("/").pop()!.slice(0, -3), src))
  .filter((p) => p.draft)

// How React writes text into HTML (an apostrophe becomes &#x27;).
const reactText = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;")

describe.skipIf(!file("index.html"))("prerendered pages (web/dist)", () => {
  it.each(PUBLIC_PAGES.map((p) => [p.path, p] as const))("%s has its content, title, canonical and structured data", (_, p) => {
    const html = file(p.file)
    expect(html).toBeDefined()
    const root = html.slice(html.indexOf('<div id="root"'))
    expect(root).toMatch(new RegExp(`<h1[^>]*>${reactText(p.h1).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}</h1>`))
    expect(root.length).toBeGreaterThan(3000) // the whole page, not an empty shell or a skeleton
    // Every Suspense boundary is written in place: no skeleton with the text in a hidden block that a script swaps in
    // (crawlers that don't run JavaScript would see an empty page).
    expect(html).not.toContain('<template id="B:')
    expect(html).not.toContain('data-slot="skeleton"')
    expect(html).toContain(`<title>${fullTitle(p).replace(/&/g, "&amp;").replace(/"/g, "&quot;")}</title>`)
    // Its own share image, in the build at 1200 × 630.
    const og = /<meta property="og:image" content="([^"]+)"/.exec(html)![1]!.replace(SITE.origin, "")
    expect(images).toContain(`../dist${og}`)
    expect(html).toContain('<meta property="og:image:width" content="1200" />')
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image" />')
    // Every structured-data block parses and names its type and context.
    for (const m of html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)) {
      const d = JSON.parse(m[1]!)
      expect(d["@context"]).toBe("https://schema.org")
      expect(typeof d["@type"]).toBe("string")
    }
    expect(html).toContain(`<link rel="canonical" href="${SITE.origin}${p.path}" />`)
    expect(html).toContain('"@type":"Organization"')
    expect(html.match(/<title>/g)).toHaveLength(1)
    expect(html.match(/name="robots"/g)).toHaveLength(1)
  })

  it("/fire has the calculator with its starting result, the method, the FAQ and FAQPage data (M27)", () => {
    const html = file("fire.html")!
    const root = html.slice(html.indexOf('<div id="root">'))
    for (const t of ["Your numbers", "Monthly household spending today", "You could be free at", "FIRE number at 50", "How it works", "Use my real portfolio"]) {
      expect(root).toContain(t)
    }
    for (const f of FIRE_FAQ) expect(root).toContain(f.q)
    expect(html).toContain('"@type":"FAQPage"')
    expect(html).toContain(`"name":"${FIRE_FAQ[0]!.q}"`)
    expect(html).toContain('<meta name="description" content="Work out your FIRE number')
    expect(text["../dist/sitemap.xml"]).toContain(`<loc>${SITE.origin}/fire</loc>`)
  })

  it("/ is the landing page: every section's text, the demo family, the FIRE teaser, the FAQ and its data (M25b)", () => {
    const html = file("landing.html")!
    expect(html).toContain('<div id="root" data-page="/">')
    const root = html.slice(html.indexOf('<div id="root"'))
    const t = (s: string) => expect(root, s).toContain(reactText(s))
    t(HEADLINE)
    for (const s of ["Get started free", "Your family&#x27;s data stays locked to your family", "How it works", "What you&#x27;ll see",
      "When can you stop working?", "What happens to your data", "Questions", "See your family&#x27;s wealth in one place"]) expect(root).toContain(s)
    for (const s of SECURITY) t(s.title)
    for (const s of STEPS) t(s.title)
    for (const m of DEMO_FAMILY) t(m.label)
    t(QUICK_ASSUMPTIONS)
    expect(root).toContain('href="/login"')
    expect(root).not.toContain("See a demo family") // owner, 2026-12-02: one button, "Get started free"
    expect(root).toContain('href="/fire"')
    // Every FAQ answer is in the HTML (an open <details> or a closed one), not only the questions.
    for (const f of LANDING_FAQ) {
      t(f.q)
      t(f.a)
    }
    expect(root).not.toMatch(/minor/i) // FAQ 11 left out (owner, 2026-12-02)
    expect(root).not.toMatch(/NSDL or CDSL|CAMS, KFintech, NSDL/) // NSDL-issued statements aren't read yet
    const ld = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map((m) => JSON.parse(m[1]!))
    const faq = ld.find((d) => d["@type"] === "FAQPage")
    expect(faq.mainEntity.map((q: { name: string }) => q.name)).toEqual(LANDING_FAQ.map((f) => f.q))
    expect(faq.mainEntity.map((q: { acceptedAnswer: { text: string } }) => q.acceptedAnswer.text)).toEqual(LANDING_FAQ.map((f) => f.a))
    const app = ld.find((d) => d["@type"] === "SoftwareApplication")
    expect(app.offers).toEqual({ "@type": "Offer", price: "0", priceCurrency: "INR" })
    expect(app.aggregateRating).toBeUndefined() // no invented ratings
    expect(html).toContain(`<link rel="canonical" href="${SITE.origin}/" />`)
    expect(text["../dist/sitemap.xml"]).toContain(`<loc>${SITE.origin}/</loc>`)
  })

  it("the landing page shows the newest published posts, and only those (M25b)", () => {
    const html = file("landing.html")!
    const section = html.slice(html.indexOf('<section id="blog"'), html.indexOf("</section>", html.indexOf('<section id="blog"')))
    expect(section.length).toBeGreaterThan(100)
    for (const p of POSTS.slice(0, 3)) expect(section).toContain(`href="/blog/${p.slug}"`)
    for (const p of POSTS.slice(3)) expect(section).not.toContain(`href="/blog/${p.slug}"`)
  })

  it("llms.txt lists every public page (M25b)", () => {
    const llms = shipped["../dist/llms.txt"]!
    expect(llms).toMatch(/^# PocketFolio\n\n> /)
    for (const p of PUBLIC_PAGES) expect(llms).toContain(`(${SITE.origin}${p.path})`)
  })

  it("the app shell (every app route) is noindex and has an empty #root", () => {
    const shell = file("index.html")
    expect(shell).toContain('<meta name="robots" content="noindex, nofollow" />')
    expect(shell).toContain('<div id="root"></div>')
  })

  it("no draft post leaves any trace in the build: no page, chunk, sitemap entry, feed item or link (M26)", () => {
    expect(Object.keys(shipped).length).toBeGreaterThan(10)
    for (const d of drafts) {
      expect(images.filter((f) => f.includes(d.slug)), `${d.slug} has images in the build`).toEqual([])
      for (const [f, content] of Object.entries(shipped)) {
        expect(f, `${d.slug} has a file`).not.toContain(d.slug)
        expect(content.includes(`/blog/${d.slug}`), `${f} mentions /blog/${d.slug}`).toBe(false)
        expect(content.includes(d.title) || content.includes(reactText(d.title)), `${f} has the title of draft ${d.slug}`).toBe(false)
        expect(content.includes(d.description), `${f} has the description of draft ${d.slug}`).toBe(false)
      }
    }
  })

  it("/blog and the feed exist only once a post is published", () => {
    expect(file("blog.html") !== undefined).toBe(POSTS.length > 0)
    expect(text["../dist/blog/feed.xml"] !== undefined).toBe(POSTS.length > 0)
  })

  it.skipIf(POSTS.length === 0).each(POSTS.map((p) => [p.slug, p] as const))("published post %s: its text, Article data, feed and sitemap", (slug, p) => {
    const html = file(`blog/${slug}.html`)!
    const root = html.slice(html.indexOf('<div id="root">'))
    expect(root).toMatch(/By (<!-- -->)?the PocketFolio team/)
    // The body is inside <main>, where crawlers look for the content (M25b audit), with every heading and its sources.
    const main = html.slice(html.indexOf("<main"), html.indexOf("</main>")).replace(/&#39;/g, "&#x27;") // marked's apostrophe
    for (const h of [...parsePost(slug, sources[`../content/blog/${slug}.md`]!).body.matchAll(/^## (.+)$/gm)].map((m) => m[1]!))
      expect(main, h).toContain(reactText(h))
    expect(main).toContain("Sources") // every post cites its sources
    expect(root).toContain("not investment, tax or legal advice")
    const ld = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map((m) => JSON.parse(m[1]!))
    expect(ld.find((d) => d["@type"] === "Article")).toEqual(JSON.parse(JSON.stringify(articleJsonLd(p))))
    expect(text["../dist/blog/feed.xml"]).toContain(`<link>${SITE.origin}/blog/${slug}</link>`)
    expect(text["../dist/sitemap.xml"]).toContain(`<loc>${SITE.origin}/blog/${slug}</loc>`)
    // Every image the post uses (and its cover) is in the build.
    for (const src of [...html.matchAll(/<img src="(\/blog-img\/[^"]+)"/g)].map((m) => m[1]!)) expect(images).toContain(`../dist${src}`)
    if (p.cover) expect(images).toContain(`../dist${p.cover.og}`)
  })

  it("security headers: every page's inline scripts are allowed by hash, and nothing else is (M16)", async () => {
    const sha256 = async (t: string) => btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))))
    const headers = Object.values(headerFiles)[0]!
    // A repeated path replaces the earlier block instead of merging with it (Workers Static Assets).
    const paths = headers.split("\n").filter((l) => /^\S/.test(l) && !l.startsWith("#"))
    expect(new Set(paths).size).toBe(paths.length)
    const csp = headers.match(/^ {2}Content-Security-Policy: (.+)$/m)?.[1] ?? ""
    expect(csp).toContain("default-src 'self'")
    expect(csp).toContain("frame-ancestors 'none'")
    expect(csp).toContain("object-src 'none'")
    expect(csp).not.toMatch(/script-src[^;]*'unsafe-(inline|eval)'/)
    // Cloudflare Web Analytics stays on (owner): its script and its reporting endpoint
    expect(csp).toMatch(/script-src[^;]*https:\/\/static\.cloudflareinsights\.com/)
    expect(csp).toMatch(/connect-src[^;]*https:\/\/cloudflareinsights\.com/)
    for (const h of ["Strict-Transport-Security", "X-Content-Type-Options: nosniff", "X-Frame-Options: DENY", "Referrer-Policy"]) expect(headers).toContain(h)
    const allowed = new Set([...csp.matchAll(/'sha256-([^']+)'/g)].map((m) => m[1]))
    for (const [name, html] of Object.entries(built)) {
      for (const m of html.matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/g)) {
        const attrs = m[1] ?? ""
        if (/\ssrc=/.test(attrs) || /type="application\/ld\+json"/.test(attrs)) continue
        expect(allowed.has(await sha256(m[2]!)), `${name}: inline script not in the CSP`).toBe(true)
      }
    }
  })
})
