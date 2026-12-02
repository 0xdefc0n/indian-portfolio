// Post cards for /blog, a post's "Keep reading" list, and the landing page's "From the blog" section (M25b reuses
// LatestPosts). Design system v2 (plan §13): glass cards with the lift hover, no new colours.
import { Link } from "wouter"

import { formatDate, POSTS, type PostMeta } from "@/lib/blog"
import { cn } from "@/lib/utils"

export function PostDate({ post }: { post: PostMeta }) {
  return (
    <>
      <time dateTime={post.date}>{formatDate(post.date)}</time> · {post.minutes} min read
    </>
  )
}

/** eager: the first card at the top of /blog, which is the page's largest paint (M25b audit); the rest load lazily. */
export function PostCard({ post, heading: H = "h2", eager = false }: { post: PostMeta; heading?: "h2" | "h3"; eager?: boolean }) {
  return (
    <Link
      href={`/blog/${post.slug}`}
      className="glass lift flex h-full flex-col overflow-hidden rounded-[24px] focus-visible:outline-2 focus-visible:outline-ring"
    >
      {post.cover && (
        <img src={post.cover.src} width={post.cover.width} height={post.cover.height} alt="" loading={eager ? "eager" : "lazy"} fetchPriority={eager ? "high" : undefined} decoding="async" className="aspect-[40/21] h-auto w-full object-cover" />
      )}
      <div className="flex flex-1 flex-col p-5 sm:p-6">
        <p className="text-xs text-muted-foreground">
          <PostDate post={post} />
          {post.draft && <span className="ml-2 rounded-md bg-surface-2 px-1.5 py-0.5 ring-1 ring-border">Draft</span>}
        </p>
        <H className="mt-2 text-lg leading-snug font-semibold tracking-tight text-balance">{post.title}</H>
        <p className="mt-2 line-clamp-3 text-sm text-muted-foreground">{post.description}</p>
      </div>
    </Link>
  )
}

export function PostGrid({ posts, heading, className, eagerFirst = false }: { posts: readonly PostMeta[]; heading?: "h2" | "h3"; className?: string; eagerFirst?: boolean }) {
  return (
    <ul className={cn("grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3", className)}>
      {posts.map((p, i) => (
        <li key={p.slug}>
          <PostCard post={p} heading={heading} eager={eagerFirst && i === 0} />
        </li>
      ))}
    </ul>
  )
}

/** The newest published posts (never drafts in a build). Renders nothing until there is one. */
export function LatestPosts({ count = 3, title = "From the blog" }: { count?: number; title?: string }) {
  const latest = POSTS.slice(0, count)
  if (latest.length === 0) return null
  return (
    <section aria-labelledby="latest-posts">
      <div className="mb-4 flex items-baseline justify-between gap-4">
        <h2 id="latest-posts" className="text-xl font-semibold tracking-tight">{title}</h2>
        <Link href="/blog" className="inline-flex min-h-11 items-center text-sm text-primary underline-offset-4 hover:underline">
          All posts
        </Link>
      </div>
      <PostGrid posts={latest} heading="h3" />
    </section>
  )
}
