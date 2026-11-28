// The built output (plan §21.2, M25a): each public page is real HTML with its content and metadata, and the app
// shell is noindex. Reads web/dist, so it runs after `npm run build` (CI builds first).
import { describe, expect, it } from "vitest"

import { PUBLIC_PAGES, SITE } from "@/lib/seo"

const built = import.meta.glob<string>("../dist/*.html", { query: "?raw", import: "default", eager: true })
const file = (name: string) => built[`../dist/${name}`]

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

  it("the app shell (every app route) is noindex and has an empty #root", () => {
    const shell = file("index.html")
    expect(shell).toContain('<meta name="robots" content="noindex, nofollow" />')
    expect(shell).toContain('<div id="root"></div>')
  })
})
