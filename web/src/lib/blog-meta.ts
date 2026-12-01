// Blog post metadata helpers (plan §21.2, M26). Pure and dependency-free, so the browser can use them without pulling
// in the Markdown parser (that stays in blog-source.ts, build time only).

export type PostMeta = {
  slug: string
  title: string
  description: string
  /** YYYY-MM-DD: first published. */
  date: string
  /** YYYY-MM-DD: last real change (the sitemap's lastmod and the Article's dateModified). */
  updated: string
  /** A draft is never in a build: not the pages, the sitemap, the feed or any list (M26). Only `vite` dev shows it. */
  draft: boolean
  tags: string[]
  /** Reading time, at 200 words a minute. */
  minutes: number
  /** content/blog/<slug>/cover.png, if there is one: shown on the post and its card, and the share image. */
  cover?: PostImage & { og: string }
}

/** A processed image: its URL and its display size (half its pixels: images are made at 2× for sharp screens). */
export type PostImage = { src: string; width: number; height: number }

/** The posts a build includes, newest first. Drafts only when `drafts` (the dev server). */
export function includedPosts<T extends PostMeta>(all: readonly T[], { drafts }: { drafts: boolean }): T[] {
  return all.filter((p) => drafts || !p.draft).sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug))
}

/** Up to `n` other posts, most shared tags first, then newest. */
export function relatedPosts<T extends PostMeta>(post: PostMeta, all: readonly T[], n = 3): T[] {
  const shared = (p: PostMeta) => p.tags.filter((t) => post.tags.includes(t)).length
  return all
    .filter((p) => p.slug !== post.slug)
    .map((p) => ({ p, s: shared(p) }))
    .sort((a, b) => b.s - a.s || b.p.date.localeCompare(a.p.date))
    .slice(0, n)
    .map((x) => x.p)
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]

/** "1 December 2026". Same on the server and in every browser (no Intl), so hydration always matches. */
export function formatDate(d: string) {
  const [y, m, day] = d.split("-").map(Number)
  return `${day} ${MONTHS[m! - 1]} ${y}`
}
