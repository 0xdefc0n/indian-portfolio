// The built output (plan §21.2, M25a): each public page is real HTML with its content and metadata, and the app
// shell is noindex. Reads web/dist, so it runs after `npm run build` (CI builds first).
import { describe, expect, it } from "vitest"

import { FIRE_FAQ } from "@/lib/fire-content"
import { PUBLIC_PAGES, SITE } from "@/lib/seo"

const built = import.meta.glob<string>("../dist/*.html", { query: "?raw", import: "default", eager: true })
const file = (name: string) => built[`../dist/${name}`]
const text = import.meta.glob<string>("../dist/*.xml", { query: "?raw", import: "default", eager: true })

describe.skipIf(!file("index.html"))("prerendered pages (web/dist)", () => {
  it.each(PUBLIC_PAGES.map((p) => [p.path, p] as const))("%s has its content, title, canonical and structured data", (_, p) => {
    const html = file(p.file)
    expect(html).toBeDefined()
    const root = html.slice(html.indexOf('<div id="root">'))
    expect(root).toMatch(new RegExp(`<h1[^>]*>${p.h1}</h1>`))
    expect(root.length).toBeGreaterThan(3000) // the whole page, not an empty shell or a skeleton
    expect(html).toContain(`<title>${p.title} · PocketFolio</title>`)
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

  it("the app shell (every app route) is noindex and has an empty #root", () => {
    const shell = file("index.html")
    expect(shell).toContain('<meta name="robots" content="noindex, nofollow" />')
    expect(shell).toContain('<div id="root"></div>')
  })
})
