// Public-page metadata (plan §21.2, M25a): head tags, robots.txt per environment, the sitemap, structured data.
import { describe, expect, it } from "vitest"

import { headTags, PUBLIC_NAV, PUBLIC_PAGES, robotsTxt, SITE, sitemapXml, structuredData } from "@/lib/seo"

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
    for (const bot of ["*", "OAI-SearchBot", "PerplexityBot", "GPTBot", "Google-Extended"]) expect(r).toContain(`User-agent: ${bot}\nAllow: /\nDisallow: /api/`)
    expect(r).toContain(`Sitemap: ${SITE.origin}/sitemap.xml`)
  })

  it("anything else blocks everything", () => {
    expect(robotsTxt({ indexable: false })).toMatch(/User-agent: \*\nDisallow: \/\n/)
  })
})

describe("pages", () => {
  it("the sitemap lists every public page, once, on the production origin", () => {
    const locs = [...sitemapXml().matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1])
    expect(locs).toEqual(PUBLIC_PAGES.map((p) => `${SITE.origin}${p.path}`))
  })

  it("paths, files and titles are unique, and descriptions fit a search snippet", () => {
    for (const key of ["path", "file", "title"] as const) expect(new Set(PUBLIC_PAGES.map((p) => p[key])).size).toBe(PUBLIC_PAGES.length)
    for (const p of PUBLIC_PAGES) {
      expect(p.description.length).toBeGreaterThan(70)
      expect(p.description.length).toBeLessThanOrEqual(160)
      expect(p.file).toBe(`${p.path.slice(1)}.html`)
    }
  })

  it("the header links no page that isn't built yet", () => {
    for (const l of PUBLIC_NAV.filter((n) => n.live)) expect(PUBLIC_PAGES.some((p) => p.path === l.href)).toBe(true)
  })
})
