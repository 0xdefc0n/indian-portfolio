// Public-page metadata (plan §21.2, M25a): head tags, robots.txt per environment, the sitemap, structured data.
import { describe, expect, it } from "vitest"

import { LEGAL, NOTICE_VERSION } from "@/lib/legal"
import { headTags, llmsTxt, PUBLIC_NAV, PUBLIC_PAGES, robotsTxt, SITE, sitemapXml, structuredData } from "@/lib/seo"

const page = PUBLIC_PAGES.find((p) => p.path === "/privacy")!

describe("headTags", () => {
  it("has the title, description, canonical, Open Graph and Twitter tags", () => {
    const h = headTags(page, { indexable: true })
    expect(h).toContain("<title>Privacy policy · PocketFolio</title>")
    expect(h).toContain(`<link rel="canonical" href="${SITE.origin}/privacy" />`)
    for (const tag of ['name="description"', 'property="og:title"', 'property="og:description"', 'property="og:url"', 'property="og:image"', 'name="twitter:card"'])
      expect(h).toContain(tag)
    expect(h).toContain('content="index, follow"')
  })

  it("is noindex outside production", () => {
    expect(headTags(page, { indexable: false })).toContain('<meta name="robots" content="noindex, nofollow" />')
  })

  it("escapes text, and no JSON-LD string can close its <script>", () => {
    const h = headTags({ ...page, title: 'A "quote" & <b>', description: "</script><script>alert(1)" }, { indexable: true })
    expect(h).toContain("A &quot;quote&quot; &amp; &lt;b&gt;")
    expect(h).not.toContain("</script><script>alert")
  })

  it("carries Organization and WebSite structured data that parses", () => {
    const blocks = [...headTags(page, { indexable: true }).matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)]
    const types = blocks.map((m) => JSON.parse(m[1])["@type"])
    expect(types).toEqual(["Organization", "WebSite"])
    for (const d of structuredData()) {
      expect(d["@context"]).toBe("https://schema.org")
      expect(d.url).toBe(`${SITE.origin}/`)
    }
  })
})

describe("robots.txt", () => {
  it("production: crawlable, the API not, AI search and training bots allowed (owner, 2026-11-29)", () => {
    const r = robotsTxt({ indexable: true })
    for (const bot of ["*", "OAI-SearchBot", "Claude-SearchBot", "PerplexityBot", "GPTBot", "ClaudeBot", "Google-Extended"]) expect(r).toContain(`User-agent: ${bot}\nAllow: /\nDisallow: /api/`)
    expect(r).toContain(`Sitemap: ${SITE.origin}/sitemap.xml`)
  })

  it("anything else blocks everything", () => {
    expect(robotsTxt({ indexable: false })).toMatch(/User-agent: \*\nDisallow: \/\n/)
  })
})

describe("the landing page (M25b)", () => {
  const home = PUBLIC_PAGES.find((p) => p.path === "/")!

  it("leads its title with the name, has its own share image and SoftwareApplication + FAQPage data", () => {
    const h = headTags(home, { indexable: true })
    expect(h).toContain("<title>PocketFolio: Family mutual fund and portfolio tracker for India</title>")
    expect(h).toContain(`<link rel="canonical" href="${SITE.origin}/" />`)
    expect(h).toContain(`<meta property="og:image" content="${SITE.origin}/og/home.png" />`)
    const types = [...h.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map((m) => JSON.parse(m[1]!)["@type"])
    expect(types).toEqual(["Organization", "WebSite", "SoftwareApplication", "FAQPage"])
  })

  it("/fire describes its calculator as a free WebApplication, then its FAQ (M25b audit)", () => {
    const fire = PUBLIC_PAGES.find((p) => p.path === "/fire")!
    const ld = [...headTags(fire, { indexable: true }).matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map((m) => JSON.parse(m[1]!))
    expect(ld.map((d) => d["@type"])).toEqual(["Organization", "WebSite", "WebApplication", "FAQPage"])
    expect(ld[2]).toMatchObject({ url: `${SITE.origin}/fire`, offers: { price: "0", priceCurrency: "INR" }, isAccessibleForFree: true })
    expect(ld[2]).not.toHaveProperty("aggregateRating")
  })

  it("every public page has its own 1200 × 630 share image", () => {
    for (const p of PUBLIC_PAGES) expect(p.image, p.path).toMatchObject({ width: 1200, height: 630 })
    expect(new Set(PUBLIC_PAGES.map((p) => p.image!.path)).size).toBe(PUBLIC_PAGES.length)
  })

  it("llms.txt names the site and links every page on the production origin", () => {
    const t = llmsTxt()
    expect(t.startsWith("# PocketFolio\n\n> ")).toBe(true)
    for (const p of PUBLIC_PAGES) expect(t).toContain(`](${SITE.origin}${p.path}): ${p.description}`)
  })
})

describe("pages", () => {
  it("the sitemap lists every public page, once, on the production origin", () => {
    const locs = [...sitemapXml().matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1])
    expect(locs).toEqual(PUBLIC_PAGES.map((p) => `${SITE.origin}${p.path}`))
  })

  it("the policy pages' <lastmod> is the effective date they show (M25b audit)", () => {
    expect(new Date(`${LEGAL.effective} UTC`).toISOString().slice(0, 10)).toBe(NOTICE_VERSION)
    for (const path of ["/privacy", "/terms", "/security"])
      expect(sitemapXml()).toContain(`<loc>${SITE.origin}${path}</loc><lastmod>${NOTICE_VERSION}</lastmod>`)
  })

  it("paths, files and titles are unique, and descriptions fit a search snippet", () => {
    for (const key of ["path", "file", "title"] as const) expect(new Set(PUBLIC_PAGES.map((p) => p[key])).size).toBe(PUBLIC_PAGES.length)
    for (const p of PUBLIC_PAGES) {
      expect(p.description.length).toBeGreaterThan(70)
      expect(p.description.length).toBeLessThanOrEqual(160)
      // "/" is landing.html, which the Worker serves on "/" (worker/src/lib/home.ts LANDING_PATH).
      expect(p.file).toBe(p.path === "/" ? "landing.html" : `${p.path.slice(1)}.html`)
    }
  })

  it("the header links no page that isn't built yet", () => {
    for (const l of PUBLIC_NAV.filter((n) => n.live)) expect(PUBLIC_PAGES.some((p) => p.path === l.href)).toBe(true)
  })
})
