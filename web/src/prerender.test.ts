// The built output (plan §21.2, M25a): each public page is real HTML with its content and metadata, and the app
// shell is noindex. Reads web/dist, so it runs after `npm run build` (CI builds first).
import { describe, expect, it } from "vitest"

import { POSTS } from "@/lib/blog"
import { parsePost } from "@/lib/blog-source"
import { FIRE_FAQ } from "@/lib/fire-content"
import { articleJsonLd, PUBLIC_PAGES, SITE } from "@/lib/seo"

const built = import.meta.glob<string>("../dist/**/*.html", { query: "?raw", import: "default", eager: true })
const file = (name: string) => built[`../dist/${name}`]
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
    const root = html.slice(html.indexOf('<div id="root">'))
    expect(root).toMatch(new RegExp(`<h1[^>]*>${reactText(p.h1).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}</h1>`))
    expect(root.length).toBeGreaterThan(3000) // the whole page, not an empty shell or a skeleton
    expect(html).toContain(`<title>${p.title.replace(/&/g, "&amp;").replace(/"/g, "&quot;")} · PocketFolio</title>`)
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
    expect(root).toContain("Sources") // every post cites its sources
    expect(root).toContain("not investment, tax or legal advice")
    const ld = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map((m) => JSON.parse(m[1]!))
    expect(ld.find((d) => d["@type"] === "Article")).toEqual(JSON.parse(JSON.stringify(articleJsonLd(p))))
    expect(text["../dist/blog/feed.xml"]).toContain(`<link>${SITE.origin}/blog/${slug}</link>`)
    expect(text["../dist/sitemap.xml"]).toContain(`<loc>${SITE.origin}/blog/${slug}</loc>`)
    // Every image the post uses (and its cover) is in the build.
    for (const src of [...html.matchAll(/<img src="(\/blog-img\/[^"]+)"/g)].map((m) => m[1]!)) expect(images).toContain(`../dist${src}`)
    if (p.cover) expect(images).toContain(`../dist${p.cover.og}`)
  })
})
