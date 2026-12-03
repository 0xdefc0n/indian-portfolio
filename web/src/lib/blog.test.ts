// The blog (plan §21.2, M26): reading posts, keeping drafts out of a build, the compiled HTML, the Article structured
// data and the RSS feed. The built output itself is checked in prerender.test.ts.
import { describe, expect, it } from "vitest"

import { formatDate, includedPosts, type PostMeta, relatedPosts } from "@/lib/blog-meta"
import { compilePost, imageRefs, indexModule, parsePost, readingMinutes } from "@/lib/blog-source"
import { articleJsonLd, blogPages, headTags, rssXml, SITE, sitemapXml } from "@/lib/seo"

const front = (fields: Record<string, string>) =>
  `---\n${Object.entries(fields).map(([k, v]) => `${k}: ${v}`).join("\n")}\n---\n`

const FIELDS = {
  title: "How to download your CAS",
  description: "Where to ask for each statement and how to open it.",
  date: "2026-12-01",
  updated: "2026-12-03",
  draft: "false",
  tags: "[cas, statements]",
}
const BODY = "Intro.\n\n## Where do I get it?\n\nFrom [CAMS](https://www.camsonline.com) or see [the other post](/blog/other-post).\n"
const post = (over: Partial<typeof FIELDS> = {}, body = BODY, slug = "download-cas") => parsePost(slug, front({ ...FIELDS, ...over }) + body)

describe("parsePost", () => {
  it("reads the front matter and the body", () => {
    const p = post()
    expect(p).toMatchObject({ slug: "download-cas", title: FIELDS.title, date: "2026-12-01", updated: "2026-12-03", draft: false, tags: ["cas", "statements"], minutes: 1 })
    expect(p.body.startsWith("Intro.")).toBe(true)
  })

  it("defaults: updated = date, not a draft, no tags; a quoted value may hold a colon", () => {
    const p = parsePost("x", front({ title: '"CAS: the rules"', description: "d", date: "2026-12-01" }) + "Body")
    expect(p).toMatchObject({ title: "CAS: the rules", updated: "2026-12-01", draft: false, tags: [] })
  })

  it.each([
    ["no front matter", "Just text", /no front matter/],
    ["a missing title", front({ description: "d", date: "2026-12-01" }) + "B", /"title" is missing/],
    ["an unknown field", front({ ...FIELDS, author: "x" }) + "B", /unknown front matter field "author"/],
    ["a bad date", front({ ...FIELDS, date: "2026-02-30" }) + "B", /not YYYY-MM-DD/],
    ["updated before date", front({ ...FIELDS, updated: "2026-11-01" }) + "B", /before date/],
    ["draft that isn't true or false", front({ ...FIELDS, draft: "yes" }) + "B", /draft must be/],
    ["tags that aren't a list", front({ ...FIELDS, tags: "cas" }) + "B", /one-line list/],
    ["an H1 in the body", front(FIELDS) + "# Title again\n\nText", /has an H1/],
    ["an empty body", front(FIELDS), /body is empty/],
  ])("fails the build on %s", (_, source, msg) => {
    expect(() => parsePost("x", source)).toThrow(msg)
  })

  it("fails on a file name that isn't a URL slug", () => {
    expect(() => parsePost("My Post", front(FIELDS) + "B")).toThrow(/file name/)
  })

  it("counts reading time at 200 words a minute, links as their text", () => {
    expect(readingMinutes("word ".repeat(401))).toBe(3)
    expect(readingMinutes("[two words](https://example.com/a/very/long/url)")).toBe(1)
  })
})

describe("drafts never reach a build", () => {
  const live = post()
  const draft = post({ draft: "true", title: "Secret draft title" }, "Draft body text.", "draft-post")

  it("includedPosts leaves drafts out unless it's the dev server", () => {
    expect(includedPosts([live, draft], { drafts: false }).map((p) => p.slug)).toEqual(["download-cas"])
    expect(includedPosts([live, draft], { drafts: true }).map((p) => p.slug).sort()).toEqual(["download-cas", "draft-post"])
  })

  it("the virtual:blog module has no trace of a draft", () => {
    const code = indexModule(includedPosts([live, draft], { drafts: false }))
    expect(code).toContain("download-cas")
    expect(code).not.toContain("draft-post")
    expect(code).not.toContain("Secret draft title")
  })

  it("a link to a draft (or any unknown post) becomes plain text; other links stay", () => {
    const html = compilePost(live, new Set(["download-cas"]))
    expect(html).not.toContain("/blog/other-post")
    expect(html).toContain("see the other post.")
    expect(html).toContain('<a href="https://www.camsonline.com" target="_blank" rel="noopener noreferrer">CAMS</a>')
    expect(compilePost(live, new Set(["download-cas", "other-post"]))).toContain('<a href="/blog/other-post">the other post</a>')
  })

  it("links to other sites open in a new tab; links within PocketFolio don't", () => {
    const html = compilePost(post({}, "[CDSL](https://www.cdslindia.com/CAS/LoginCAS.aspx), [FAQ](/blog/x#faq) and [security](/security)."), new Set(["x"]))
    expect(html).toContain('<a href="https://www.cdslindia.com/CAS/LoginCAS.aspx" target="_blank" rel="noopener noreferrer">CDSL</a>')
    expect(html).toContain('<a href="/blog/x#faq">FAQ</a>')
    expect(html).toContain('<a href="/security">security</a>')
  })
})

describe("compilePost", () => {
  it("gives headings ids, unique within the post", () => {
    const html = compilePost(post({}, "## Who's it for?\n\nA\n\n## Who's it for?\n\nB"), new Set())
    expect(html).toContain('<h2 id="whos-it-for">')
    expect(html).toContain('<h2 id="whos-it-for-2">')
  })

  it("wraps tables so they scroll on a phone, and drops raw HTML", () => {
    const html = compilePost(post({}, "| a | b |\n|---|---|\n| 1 | 2 |\n\n<script>alert(1)</script>\n\n<div>x</div>"), new Set())
    expect(html).toContain('<div class="table-scroll"><table>')
    expect(html).toContain("</table></div>")
    expect(html).not.toContain("<script")
    expect(html).not.toContain("<div>x")
  })
})

describe("images", () => {
  const IMG = new Map([["form.png", { src: "/blog-img/download-cas/form-ab12cd34.webp", width: 640, height: 360 }]])

  it("an image on its own line is a figure with its title as the caption, lazy and with its size", () => {
    const html = compilePost(post({}, 'Text.\n\n![The CAMS form](form.png "CAMS\'s form, 1 December 2026")\n\nMore.'), new Set(), IMG)
    expect(html).toContain('<figure><a href="/blog-img/download-cas/form-ab12cd34.webp"><img src="/blog-img/download-cas/form-ab12cd34.webp" alt="The CAMS form" width="640" height="360" loading="lazy" decoding="async"></a><figcaption>CAMS\'s form, 1 December 2026</figcaption></figure>')
  })

  it("fails the build on a missing image, missing alt text, or anything but a file in the post's folder", () => {
    expect(() => compilePost(post({}, "![x](gone.png)"), new Set(), IMG)).toThrow(/isn't in content\/blog\/download-cas/)
    expect(() => compilePost(post({}, "![](form.png)"), new Set(), IMG)).toThrow(/no alt text/)
    expect(() => imageRefs("![x](https://example.com/a.png)")).toThrow(/post's own folder/)
    expect(() => imageRefs("![x](../other/a.png)")).toThrow(/post's own folder/)
    expect(imageRefs("![a](one.png) and ![b](two-2.webp)\n\n![a again](one.png)")).toEqual(["one.png", "two-2.webp"])
  })

  it("a post's cover is its share image: og:image with its size, a large Twitter card, the Article's image", () => {
    const meta = { ...post(), body: undefined, cover: { src: "/blog-img/download-cas/cover-1.webp", width: 720, height: 378, og: "/blog-img/download-cas/cover-2.png" } }
    const page = blogPages([meta])[1]!
    const h = headTags(page, { indexable: true })
    expect(h).toContain('<meta property="og:image" content="https://pocketfolio.in/blog-img/download-cas/cover-2.png" />')
    expect(h).toContain('<meta property="og:image:width" content="1200" />')
    expect(h).toContain('<meta name="twitter:card" content="summary_large_image" />')
    expect(articleJsonLd(meta).image).toEqual(["https://pocketfolio.in/blog-img/download-cas/cover-2.png"])
  })
})

describe("post lists", () => {
  const m = (slug: string, date: string, tags: string[]): PostMeta => ({ slug, title: slug, description: "", date, updated: date, draft: false, tags, minutes: 1 })
  const all = [m("a", "2026-12-01", ["cas", "family"]), m("b", "2026-12-05", ["fire"]), m("c", "2026-11-01", ["cas"]), m("d", "2026-12-02", ["family", "cas"])]

  it("newest first", () => {
    expect(includedPosts(all, { drafts: false }).map((p) => p.slug)).toEqual(["b", "d", "a", "c"])
  })

  it("related: most shared tags, then newest, never itself", () => {
    expect(relatedPosts(all[0]!, all).map((p) => p.slug)).toEqual(["d", "c", "b"])
    expect(relatedPosts(all[0]!, all, 1).map((p) => p.slug)).toEqual(["d"])
  })

  it("formats dates the same everywhere", () => {
    expect(formatDate("2026-12-01")).toBe("1 December 2026")
    expect(formatDate("2027-01-31")).toBe("31 January 2027")
  })
})

describe("blog metadata", () => {
  const p = post()
  const meta = { ...p, body: undefined }

  it("Article structured data has what Google's Article guidelines ask for", () => {
    const a = articleJsonLd(meta)
    expect(a["@type"]).toBe("Article")
    expect(a.headline).toBe(FIELDS.title)
    expect(a.headline.length).toBeLessThanOrEqual(110)
    expect(a.datePublished).toBe("2026-12-01")
    expect(a.dateModified).toBe("2026-12-03")
    expect(a.author).toMatchObject({ "@type": "Organization", name: SITE.name, url: `${SITE.origin}/` })
    expect(a.publisher["@id"]).toBe(`${SITE.origin}/#organization`)
    expect(a.image[0]).toMatch(/^https:\/\/pocketfolio\.in\//)
    expect(a.mainEntityOfPage["@id"]).toBe(`${SITE.origin}/blog/download-cas`)
  })

  it("no posts: no /blog page, no feed", () => {
    expect(blogPages([])).toEqual([])
    expect(rssXml([])).toBeNull()
  })

  it("a post page: article Open Graph tags, the feed link, Article + BreadcrumbList data, lastmod in the sitemap", () => {
    const pages = blogPages([meta])
    expect(pages.map((x) => x.path)).toEqual(["/blog", "/blog/download-cas"])
    expect(pages[1]!.file).toBe("blog/download-cas.html")
    const h = headTags(pages[1]!, { indexable: true })
    expect(h).toContain('<meta property="og:type" content="article" />')
    expect(h).toContain('<meta property="article:published_time" content="2026-12-01" />')
    expect(h).toContain('<link rel="alternate" type="application/rss+xml" title="PocketFolio blog" href="https://pocketfolio.in/blog/feed.xml" />')
    const types = [...h.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map((x) => JSON.parse(x[1]!)["@type"])
    expect(types).toEqual(["Organization", "WebSite", "Article", "BreadcrumbList"])
    expect(sitemapXml(pages)).toContain("<loc>https://pocketfolio.in/blog/download-cas</loc><lastmod>2026-12-03</lastmod>")
  })

  it("RSS 2.0 feed with escaped text", () => {
    const rss = rssXml([{ ...meta, title: "Tom & Jerry's <CAS>" }])!
    expect(rss).toContain('<rss version="2.0"')
    expect(rss).toContain("<title>Tom &amp; Jerry&apos;s &lt;CAS&gt;</title>")
    expect(rss).toContain("<link>https://pocketfolio.in/blog/download-cas</link>")
    expect(rss).toContain("<pubDate>Mon, 30 Nov 2026 18:30:00 +0000</pubDate>")
  })
})
