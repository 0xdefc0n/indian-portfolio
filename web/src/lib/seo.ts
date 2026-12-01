// Public pages and their metadata (plan §21.2, M25a). One list drives the prerender (scripts/prerender.mjs), the
// sitemap, robots.txt and the document title on client-side navigation, so a page added here is everywhere at once.
// M27 (/fire), M26 (/blog/*) and M25b (/) add their routes to PUBLIC_PAGES. Pure: no DOM, imported by Node too.
import { POSTS, type PostMeta } from "./blog"
import { FIRE_FAQ } from "./fire-content"

export const SITE = {
  name: "PocketFolio",
  /** Canonical URLs always point at production; staging is never indexable (`indexable` below). */
  origin: "https://pocketfolio.in",
  logo: "/icons/icon-512.png",
  /** Until M25b generates one image per page. */
  image: "/icons/icon-512.png",
  locale: "en_IN",
} as const

const abs = (path: string) => new URL(path, SITE.origin).href

export type PublicPage = {
  path: string
  /** The <title>, without the site name (added by `fullTitle`). */
  title: string
  description: string
  /** The file the prerender writes in dist/: `privacy.html` serves /privacy (Workers Static Assets, auto-trailing-slash). */
  file: string
  /** The page's own <h1>, which the prerender checks is in the HTML. */
  h1: string
  /** Structured data of its own, after Organization and WebSite. */
  jsonLd?: () => object[]
  /** A blog post: og:type article with its dates (M26). */
  article?: { published: string; modified: string }
  /** YYYY-MM-DD for the sitemap's <lastmod>. */
  lastmod?: string
  /** Links the blog's RSS feed from the head (M26). */
  feed?: boolean
  /** Its own share image (a post's cover, M26), instead of the site's. */
  image?: { path: string; width: number; height: number; alt: string }
}

/** FAQPage structured data from the questions shown on the page. */
export const faqPage = (faq: readonly { q: string; a: string }[]) => ({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
})

export const BLOG = {
  title: "Blog",
  h1: "Blog",
  description:
    "Plain guides for Indian families: getting your CAS statements, keeping everyone's mutual funds and shares in one place, XIRR, fund overlap and FIRE.",
  feed: "/blog/feed.xml",
  author: "the PocketFolio team",
} as const

const postUrl = (slug: string) => abs(`/blog/${slug}`)

/** Article structured data for a post (M26). Author and publisher are PocketFolio (owner, 2026-12-01). */
export function articleJsonLd(post: PostMeta) {
  const url = postUrl(post.slug)
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    "@id": `${url}#article`,
    headline: post.title,
    description: post.description,
    datePublished: post.date,
    dateModified: post.updated,
    author: { "@type": "Organization", "@id": `${SITE.origin}/#organization`, name: SITE.name, url: abs("/") },
    publisher: { "@id": `${SITE.origin}/#organization` },
    image: [abs(post.cover?.og ?? SITE.image)],
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    url,
    inLanguage: "en-IN",
    ...(post.tags.length > 0 && { keywords: post.tags.join(", ") }),
  }
}

const breadcrumbs = (items: { name: string; path: string }[]) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, item: abs(it.path) })),
})

/** /blog and one page per post; nothing at all until a post is published (M26). */
export function blogPages(posts: readonly PostMeta[] = POSTS): PublicPage[] {
  if (posts.length === 0) return []
  return [
    {
      path: "/blog",
      file: "blog.html",
      h1: BLOG.h1,
      title: BLOG.title,
      description: BLOG.description,
      feed: true,
      lastmod: posts.map((p) => p.updated).sort().at(-1),
      jsonLd: () => [
        {
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: `${SITE.name} blog`,
          url: abs("/blog"),
          mainEntity: {
            "@type": "ItemList",
            itemListElement: posts.map((p, i) => ({ "@type": "ListItem", position: i + 1, url: postUrl(p.slug), name: p.title })),
          },
        },
      ],
    },
    ...posts.map((p) => ({
      path: `/blog/${p.slug}`,
      file: `blog/${p.slug}.html`,
      h1: p.title,
      title: p.title,
      description: p.description,
      article: { published: p.date, modified: p.updated },
      ...(p.cover && { image: { path: p.cover.og, width: 1200, height: 630, alt: p.title } }),
      lastmod: p.updated,
      feed: true,
      jsonLd: () => [
        articleJsonLd(p),
        breadcrumbs([{ name: "Home", path: "/" }, { name: "Blog", path: "/blog" }, { name: p.title, path: `/blog/${p.slug}` }]),
      ],
    })),
  ]
}

export const PUBLIC_PAGES: readonly PublicPage[] = [
  {
    path: "/fire",
    file: "fire.html",
    h1: "FIRE calculator",
    title: "FIRE calculator for India",
    description:
      "Work out your FIRE number, the age you could stop working and the SIP you need, with Indian inflation and step-up SIPs. Nothing you type leaves your browser.",
    jsonLd: () => [faqPage(FIRE_FAQ)],
  },
  {
    path: "/privacy",
    file: "privacy.html",
    h1: "Privacy policy",
    title: "Privacy policy",
    description:
      "What PocketFolio keeps about your family, why, how it's encrypted, and how to download or delete it, in line with India's DPDP Act, 2023.",
  },
  {
    path: "/terms",
    file: "terms.html",
    h1: "Terms of use",
    title: "Terms of use",
    description:
      "The terms for using PocketFolio: who can use it, what the figures mean, fair use, and why it isn't investment advice.",
  },
  {
    path: "/security",
    file: "security.html",
    h1: "Security",
    title: "Security",
    description:
      "How PocketFolio protects your family's data: AES-256 encryption with a key per family, statement PDFs deleted after reading, and deletion for good.",
  },
  ...blogPages(),
]

/**
 * The public header's links. `live` turns a link on once its route exists, so the header never points at a page
 * that isn't built yet (M27 turns on FIRE, M26 turns on Blog).
 */
export const PUBLIC_NAV = [
  { href: "/fire", label: "FIRE calculator", live: true },
  { href: "/blog", label: "Blog", live: POSTS.length > 0 },
] as const

export const publicPage = (path: string) => PUBLIC_PAGES.find((p) => p.path === path)

export const fullTitle = (page: Pick<PublicPage, "title">) => `${page.title} · ${SITE.name}`

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")

/** JSON inside <script>: `<` is escaped so no string can close the tag. */
const jsonScript = (data: unknown) =>
  `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>`

/** Structured data on every public page. M25b adds SoftwareApplication and FAQPage on the landing page. */
export function structuredData() {
  return [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      "@id": `${SITE.origin}/#organization`,
      name: SITE.name,
      url: abs("/"),
      logo: abs(SITE.logo),
    },
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      "@id": `${SITE.origin}/#website`,
      name: SITE.name,
      url: abs("/"),
      inLanguage: "en-IN",
      publisher: { "@id": `${SITE.origin}/#organization` },
    },
  ]
}

/** Everything that goes into a public page's <head>, after the shell's charset, viewport and icons. */
export function headTags(page: PublicPage, { indexable }: { indexable: boolean }) {
  const title = fullTitle(page)
  const url = abs(page.path)
  return [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(page.description)}" />`,
    `<meta name="robots" content="${indexable ? "index, follow" : "noindex, nofollow"}" />`,
    `<link rel="canonical" href="${url}" />`,
    `<meta property="og:type" content="${page.article ? "article" : "website"}" />`,
    ...(page.article
      ? [
          `<meta property="article:published_time" content="${page.article.published}" />`,
          `<meta property="article:modified_time" content="${page.article.modified}" />`,
        ]
      : []),
    `<meta property="og:site_name" content="${SITE.name}" />`,
    `<meta property="og:locale" content="${SITE.locale}" />`,
    `<meta property="og:title" content="${esc(title)}" />`,
    `<meta property="og:description" content="${esc(page.description)}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:image" content="${abs(page.image?.path ?? SITE.image)}" />`,
    ...(page.image
      ? [
          `<meta property="og:image:width" content="${page.image.width}" />`,
          `<meta property="og:image:height" content="${page.image.height}" />`,
          `<meta property="og:image:alt" content="${esc(page.image.alt)}" />`,
        ]
      : []),
    `<meta name="twitter:card" content="${page.image ? "summary_large_image" : "summary"}" />`,
    `<meta name="twitter:title" content="${esc(title)}" />`,
    `<meta name="twitter:description" content="${esc(page.description)}" />`,
    `<meta name="twitter:image" content="${abs(page.image?.path ?? SITE.image)}" />`,
    ...(page.feed ? [`<link rel="alternate" type="application/rss+xml" title="${SITE.name} blog" href="${abs(BLOG.feed)}" />`] : []),
    ...[...structuredData(), ...(page.jsonLd?.() ?? [])].map(jsonScript),
  ].join("\n    ")
}

/**
 * robots.txt. Production: everything public may be crawled, including the AI search bots (OAI-SearchBot,
 * PerplexityBot) and the AI training bots (GPTBot, Google-Extended): owner, 2026-11-29, M25a. Every other build
 * (staging, local) blocks all crawling, and its pages also carry noindex.
 */
export function robotsTxt({ indexable }: { indexable: boolean }) {
  if (!indexable) return "# Not production: nothing here is for search engines.\nUser-agent: *\nDisallow: /\n"
  const agents = ["*", "OAI-SearchBot", "PerplexityBot", "GPTBot", "Google-Extended"]
  return [
    "# PocketFolio. Public pages may be crawled; the app and its API may not.",
    ...agents.flatMap((a) => [`User-agent: ${a}`, "Allow: /", "Disallow: /api/", ""]),
    `Sitemap: ${abs("/sitemap.xml")}`,
    "",
  ].join("\n")
}

export function sitemapXml(pages: readonly PublicPage[] = PUBLIC_PAGES) {
  const urls = pages
    .map((p) => `  <url><loc>${abs(p.path)}</loc>${p.lastmod ? `<lastmod>${p.lastmod}</lastmod>` : ""}</url>`)
    .join("\n")
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`
}

const xmlEsc = (s: string) => esc(s).replace(/'/g, "&apos;")

/** RFC 822 date for RSS, at midnight IST (posts carry a date, not a time). */
const rssDate = (d: string) => new Date(`${d}T00:00:00+05:30`).toUTCString().replace("GMT", "+0000")

/** The blog's RSS 2.0 feed (M26): published posts only, newest first. Null until there's a post. */
export function rssXml(posts: readonly PostMeta[] = POSTS): string | null {
  if (posts.length === 0) return null
  const items = posts.map((p) =>
    [
      "    <item>",
      `      <title>${xmlEsc(p.title)}</title>`,
      `      <link>${postUrl(p.slug)}</link>`,
      `      <guid isPermaLink="true">${postUrl(p.slug)}</guid>`,
      `      <pubDate>${rssDate(p.date)}</pubDate>`,
      `      <description>${xmlEsc(p.description)}</description>`,
      ...p.tags.map((t) => `      <category>${xmlEsc(t)}</category>`),
      "    </item>",
    ].join("\n"),
  )
  const latest = posts.map((p) => p.updated).sort().at(-1)!
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    "  <channel>",
    `    <title>${SITE.name} blog</title>`,
    `    <link>${abs("/blog")}</link>`,
    `    <description>${xmlEsc(BLOG.description)}</description>`,
    "    <language>en-in</language>",
    `    <lastBuildDate>${rssDate(latest)}</lastBuildDate>`,
    `    <atom:link href="${abs(BLOG.feed)}" rel="self" type="application/rss+xml" />`,
    ...items,
    "  </channel>",
    "</rss>",
    "",
  ].join("\n")
}
