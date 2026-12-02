// The blog's virtual module (blog-plugin.ts, M26).
declare module "virtual:blog" {
  import type { PostMeta } from "@/lib/blog-meta"

  /** The posts in this build, newest first. Drafts only in the dev server. */
  export const posts: PostMeta[]
  /** Each post's compiled HTML, in its own chunk. */
  export const loaders: Record<string, () => Promise<string>>
}
