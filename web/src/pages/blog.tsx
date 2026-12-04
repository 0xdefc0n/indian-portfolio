// /blog and /blog/<slug> (plan §21.2, M26). Prerendered from web/content/blog/*.md with the public layout; a post's
// HTML is compiled at build time and loaded in its own chunk. Drafts exist only in the dev server (`npm run dev`), with
// a "Draft" note, so the owner can review a post in the real page before it goes live.
import { Suspense, use } from "react"
import { Link } from "wouter"

import { PostDate, PostGrid } from "@/components/blog-cards"
import { PublicShell } from "@/components/public-shell"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { formatDate, POSTS, postBySlug, postHtml, relatedPosts } from "@/lib/blog"
import { signedInThisLoad } from "@/lib/me"
import { BLOG } from "@/lib/seo"

const NOT_ADVICE_POST =
  "General information only, not investment, tax or legal advice. Rules change: check the official sources linked above before you act."

const backLink = "inline-flex min-h-11 items-center text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"

export function BlogIndexPage() {
  return (
    <PublicShell>
      <main className="mx-auto max-w-[1240px] px-4 pt-3 pb-12 sm:px-7 sm:pt-6">
        <div className="max-w-3xl pb-6">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{BLOG.h1}</h1>
          <p className="mt-3 text-muted-foreground">
            Guides for families who look after their money together: getting each person's statements, seeing everything
            in one place, and making sense of returns. Every guide links to the official sources it relies on.
          </p>
        </div>
        {POSTS.length > 0 ? <PostGrid posts={POSTS} eagerFirst /> : <p className="text-muted-foreground">No posts yet.</p>}
        <p className="mt-8 text-sm">
          <a href={BLOG.feed} className={backLink}>RSS feed</a>
        </p>
      </main>
    </PublicShell>
  )
}

/** Typography for the compiled Markdown, from the design system's tokens (no new colours or fonts). */
const PROSE = [
  "text-[15px] leading-7 sm:text-base sm:leading-7",
  "[&_h2]:mt-10 [&_h2]:mb-3 [&_h2]:scroll-mt-6 [&_h2]:text-xl [&_h2]:leading-snug [&_h2]:font-semibold [&_h2]:tracking-tight [&_h2]:text-balance",
  "[&_h3]:mt-7 [&_h3]:mb-2 [&_h3]:scroll-mt-6 [&_h3]:text-base [&_h3]:font-semibold",
  "[&_p]:my-4",
  "[&_ul]:my-4 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:my-4 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:my-1.5 [&_li]:pl-1 [&_li>p]:my-1",
  "[&_a]:text-primary [&_a]:underline [&_a]:decoration-primary/40 [&_a]:underline-offset-4 [&_a:hover]:decoration-primary [&_a]:[overflow-wrap:anywhere]",
  "[&_strong]:font-semibold",
  "[&_blockquote]:my-5 [&_blockquote]:border-l-2 [&_blockquote]:border-primary/60 [&_blockquote]:pl-4 [&_blockquote]:text-muted-foreground",
  "[&_code]:rounded [&_code]:bg-surface-2 [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[0.9em]",
  "[&_pre]:my-5 [&_pre]:overflow-x-auto [&_pre]:rounded-xl [&_pre]:bg-surface-2 [&_pre]:p-4 [&_pre]:ring-1 [&_pre]:ring-border [&_pre_code]:bg-transparent [&_pre_code]:p-0",
  "[&_.table-scroll]:my-5 [&_.table-scroll]:overflow-x-auto [&_.table-scroll]:rounded-xl [&_.table-scroll]:ring-1 [&_.table-scroll]:ring-border",
  "[&_table]:w-full [&_table]:min-w-[34rem] [&_td_a]:[overflow-wrap:normal] [&_table]:border-collapse [&_table]:text-sm [&_th]:bg-surface-2 [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:align-bottom [&_th]:font-semibold [&_td]:border-t [&_td]:border-border [&_td]:px-3 [&_td]:py-2 [&_td]:align-top",
  "[&_hr]:my-8 [&_hr]:border-border",
  "[&_figure]:my-7 [&_figure_a]:block [&_figure_a]:no-underline [&_img]:mx-auto [&_img]:h-auto [&_img]:max-w-full [&_img]:rounded-xl [&_img]:ring-1 [&_img]:ring-border",
  "[&_figcaption]:mt-2.5 [&_figcaption]:text-center [&_figcaption]:text-sm [&_figcaption]:leading-6 [&_figcaption]:text-muted-foreground",
].join(" ")

function PostBody({ html }: { html: Promise<string> }) {
  return <div className={PROSE} dangerouslySetInnerHTML={{ __html: use(html) }} />
}

function PostCta() {
  const signedIn = signedInThisLoad()
  return (
    <section className="glass-hero mt-10 rounded-[28px] p-6 sm:p-8" aria-labelledby="post-cta">
      <h2 id="post-cta" className="text-xl font-semibold tracking-tight">See your family's wealth in one place</h2>
      <p className="mt-2 max-w-xl text-sm text-muted-foreground">
        Upload each person's statement from CAMS, KFintech or CDSL, or a holdings file from their broker. PocketFolio
        shows their mutual funds and shares together, at today's prices. Nobody else in the family has to sign up.
      </p>
      <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button className="h-11 rounded-xl px-5" asChild>
          {signedIn ? <Link href="/">Open your portfolio</Link> : <Link href="/login" data-ph-capture-attribute-cta="blog">Get started free</Link>}
        </Button>
        <Link href="/security" className="inline-flex min-h-11 items-center text-sm text-primary underline-offset-4 hover:underline">
          How your data is kept private
        </Link>
      </div>
    </section>
  )
}

export function BlogPostPage({ params }: { params: { slug: string } }) {
  const post = postBySlug(params.slug)
  const html = post && postHtml(post.slug)
  if (!post || !html)
    return (
      <PublicShell>
        <main className="mx-auto mt-16 max-w-md px-4 text-center">
          <h1 className="text-2xl font-semibold tracking-tight">Post not found</h1>
          <Link href="/blog" className="mt-4 inline-block py-2 text-primary underline-offset-4 hover:underline">See all posts</Link>
        </main>
      </PublicShell>
    )
  const related = relatedPosts(post, POSTS)
  return (
    <PublicShell>
      <main className="mx-auto max-w-[1240px] px-4 pt-1 pb-12 sm:px-7 sm:pt-4">
        <article className="mx-auto max-w-[720px]">
          <nav aria-label="Breadcrumb">
            <Link href="/blog" className={backLink}>← Blog</Link>
          </nav>
          {post.draft && (
            <p className="mt-2 rounded-xl bg-surface-2 p-3 text-sm ring-1 ring-border" role="note">
              Draft. Only the dev server shows it; it goes live when <code>draft: false</code> is set after review.
            </p>
          )}
          <header className="mt-2 pb-2">
            <h1 className="text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-4xl">{post.title}</h1>
            <p className="mt-3 text-muted-foreground">{post.description}</p>
            <p className="mt-3 text-sm text-muted-foreground">
              By {BLOG.author} · <PostDate post={post} />
              {post.updated !== post.date && (
                <>
                  {" "}· Updated <time dateTime={post.updated}>{formatDate(post.updated)}</time>
                </>
              )}
            </p>
          </header>
          {post.cover && (
            <img
              src={post.cover.src}
              width={post.cover.width}
              height={post.cover.height}
              alt=""
              fetchPriority="high"
              className="mt-5 mb-2 h-auto w-full rounded-[24px] ring-1 ring-border"
            />
          )}
          <Suspense fallback={<Skeleton className="mt-6 h-96 rounded-[24px]" />}>
            <PostBody html={html} />
          </Suspense>
          <p className="mt-8 border-t border-border pt-4 text-sm text-muted-foreground">{NOT_ADVICE_POST}</p>
          <PostCta />
        </article>
        {related.length > 0 && (
          <section aria-labelledby="keep-reading" className="mt-12">
            <h2 id="keep-reading" className="mb-4 text-xl font-semibold tracking-tight">Keep reading</h2>
            <PostGrid posts={related} heading="h3" />
          </section>
        )}
      </main>
    </PublicShell>
  )
}
