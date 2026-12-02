// The blog in the browser and the prerender (plan §21.2, M26): the posts this build includes (never drafts, except in
// the dev server) and their HTML, loaded per post. The Markdown is compiled at build time (blog-plugin.ts).
import { loaders, posts } from "virtual:blog"

import type { PostMeta } from "./blog-meta"

export { formatDate, relatedPosts, type PostMeta } from "./blog-meta"

export const POSTS: readonly PostMeta[] = posts

export const postBySlug = (slug: string) => POSTS.find((p) => p.slug === slug)

const html = new Map<string, Promise<string>>()

/** The post's HTML, one request per post however often it's asked for (React's `use` needs the same promise). */
export function postHtml(slug: string): Promise<string> | undefined {
  const load = loaders[slug]
  if (!load) return undefined
  if (!html.has(slug)) html.set(slug, load())
  return html.get(slug)
}
