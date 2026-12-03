// Blog posts from Markdown (plan §21.2, M26). Pure: no DOM and no Node APIs, so the build (blog-plugin.ts, which
// reads web/content/blog/*.md) and the tests share it. Runs only at build time and in the dev server: the browser gets
// the compiled HTML, never this module or the Markdown parser.
import { Marked, type Tokens } from "marked"

import type { PostImage, PostMeta } from "./blog-meta.ts"

export type PostSource = PostMeta & { body: string }

const DATE = /^\d{4}-\d{2}-\d{2}$/
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const KEYS = new Set(["title", "description", "date", "updated", "draft", "tags"])

const validDate = (d: string) => DATE.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().startsWith(d)

/**
 * Reads one post. `slug` is the file name without `.md`. Throws (and so fails the build) on anything malformed:
 * a missing or unknown field, a bad date, an H1 in the body (the page renders the title as the H1).
 */
export function parsePost(slug: string, source: string): PostSource {
  const fail = (msg: string): never => {
    throw new Error(`blog: ${slug}.md: ${msg}`)
  }
  if (!SLUG.test(slug)) fail("the file name must be lowercase words joined by hyphens")
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(source)
  if (!m) fail("no front matter (--- … ---) at the top")
  const fields = new Map<string, string>()
  for (const line of m![1]!.split(/\r?\n/)) {
    if (!line.trim()) continue
    const kv = /^([a-z]+):\s*(.*)$/.exec(line)
    if (!kv) fail(`front matter line not understood: "${line}"`)
    const [, key, raw] = kv!
    if (!KEYS.has(key!)) fail(`unknown front matter field "${key}"`)
    if (fields.has(key!)) fail(`"${key}" is set twice`)
    fields.set(key!, unquote(raw!.trim()))
  }
  const need = (key: string) => fields.get(key) || fail(`"${key}" is missing`)
  const title = need("title")
  const description = need("description")
  const date = need("date")
  const updated = fields.get("updated") || date
  if (!validDate(date)) fail(`date "${date}" is not YYYY-MM-DD`)
  if (!validDate(updated)) fail(`updated "${updated}" is not YYYY-MM-DD`)
  if (updated < date) fail("updated is before date")
  const draftRaw = fields.get("draft") ?? "false"
  if (draftRaw !== "true" && draftRaw !== "false") fail(`draft must be true or false, not "${draftRaw}"`)
  const tagsRaw = fields.get("tags") ?? "[]"
  const tl = /^\[(.*)\]$/.exec(tagsRaw)
  if (!tl) fail("tags must be a one-line list: [a, b]")
  const tags = tl![1]!.split(",").map((t) => t.trim()).filter(Boolean)
  if (tags.some((t) => !SLUG.test(t))) fail("tags must be lowercase words joined by hyphens")
  const body = m![2]!.trim()
  if (/^#\s/m.test(body.replace(/```[\s\S]*?```/g, ""))) fail("the body has an H1 (# …); the title is the H1, so start at ##")
  if (!body) fail("the body is empty")
  return { slug, title, description, date, updated, draft: draftRaw === "true", tags, minutes: readingMinutes(body), body }
}

const unquote = (s: string) => (/^"(.*)"$/.exec(s)?.[1] ?? s).replace(/\\"/g, '"')

export function readingMinutes(markdown: string) {
  const words = markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1") // a link counts as its text, not its URL
    .split(/\s+/)
    .filter((w) => /[\p{L}\p{N}]/u.test(w)).length
  return Math.max(1, Math.ceil(words / 200))
}

export const metaOf = ({ body: _body, ...meta }: PostSource): PostMeta => meta

export const headingId = (text: string) =>
  text
    .toLowerCase()
    .replace(/<[^>]+>/g, "")
    .replace(/&[a-z#0-9]+;/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "") || "section"

/**
 * The post's HTML. `published` is the set of post slugs in this build: a link to any other `/blog/<slug>` (a draft,
 * or a typo) becomes its plain text, so a published page never points at a draft or a 404 (M26).
 */
export function compilePost(post: PostSource, published: ReadonlySet<string>, images: ReadonlyMap<string, PostImage> = new Map()): string {
  const ids = new Map<string, number>()
  const img = (href: string, alt: string) => {
    const i = images.get(href)
    if (!i) throw new Error(`blog: ${post.slug}.md: image "${href}" isn't in content/blog/${post.slug}/`)
    if (!alt.trim()) throw new Error(`blog: ${post.slug}.md: image "${href}" has no alt text`)
    return `<img src="${i.src}" alt="${escapeAttr(alt)}" width="${i.width}" height="${i.height}" loading="lazy" decoding="async">`
  }
  const marked = new Marked({
    gfm: true,
    renderer: {
      heading({ tokens, depth }: Tokens.Heading) {
        const inner = this.parser.parseInline(tokens)
        const base = headingId(inner)
        const n = ids.get(base) ?? 0
        ids.set(base, n + 1)
        const id = n ? `${base}-${n + 1}` : base
        return `<h${depth} id="${id}">${inner}</h${depth}>\n`
      },
      link({ href, title, tokens }: Tokens.Link) {
        const text = this.parser.parseInline(tokens)
        const blog = /^\/blog\/([^/#?]+)/.exec(href)
        if (blog && !published.has(blog[1]!)) return text
        const t = title ? ` title="${escapeAttr(title)}"` : ""
        // Another site opens in a new tab, so the reader keeps their place in the post.
        const ext = /^https?:\/\//i.test(href) ? ' target="_blank" rel="noopener noreferrer"' : ""
        return `<a href="${escapeAttr(href)}"${t}${ext}>${text}</a>`
      },
      paragraph({ tokens }: Tokens.Paragraph) {
        // An image on its own line is a figure; its title ("…" after the file name) is the caption.
        const only = tokens.filter((t) => !(t.type === "text" && !t.raw.trim()))
        if (only.length === 1 && only[0]!.type === "image") {
          const t = only[0] as Tokens.Image
          const caption = t.title ? `<figcaption>${escapeText(t.title)}</figcaption>` : ""
          // A tap opens the full-size image, so a phone can zoom into a screenshot's small print.
          return `<figure><a href="${images.get(t.href)?.src ?? ""}">${img(t.href, t.text)}</a>${caption}</figure>\n`
        }
        return `<p>${this.parser.parseInline(tokens)}</p>\n`
      },
      image({ href, text }: Tokens.Image) {
        return img(href, text)
      },
      html() {
        return "" // no raw HTML in posts: Markdown only
      },
    },
  })
  const html = marked.parse(post.body, { async: false })
  // Tables scroll sideways on a phone instead of stretching the page (360 px).
  return html.replace(/<table>/g, '<div class="table-scroll"><table>').replace(/<\/table>/g, "</table></div>")
}

/** Image files a post uses (`![alt](name.png)`), all relative to content/blog/<slug>/. */
export function imageRefs(body: string): string[] {
  const refs = new Set<string>()
  new Marked().walkTokens(new Marked({ gfm: true }).lexer(body), (t) => {
    if (t.type === "image") refs.add((t as Tokens.Image).href)
  })
  for (const r of refs) if (!/^[a-z0-9][a-z0-9-]*\.(png|jpe?g|webp)$/.test(r)) throw new Error(`blog: image "${r}": use a file name in the post's own folder (lowercase, hyphens, .png/.jpg/.webp)`)
  return [...refs]
}

const escapeText = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")

const escapeAttr = (s: string) => s.replace(/&(?!amp;|lt;|gt;|quot;|#)/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;")

export const POST_MODULE = "virtual:blog-post/"

/** The `virtual:blog` module's code for the posts a build includes (blog-plugin.ts): metadata and lazy loaders. */
export function indexModule(posts: readonly PostSource[]) {
  const loaders = posts.map((p) => `  ${JSON.stringify(p.slug)}: () => import(${JSON.stringify(POST_MODULE + p.slug)}).then((m) => m.default),`)
  return [
    `export const posts = ${JSON.stringify(posts.map(metaOf))}`,
    `export const loaders = {\n${loaders.join("\n")}\n}`,
  ].join("\n")
}
