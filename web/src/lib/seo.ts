// Public pages and their metadata (plan §21.2, M25a). One list drives the prerender (scripts/prerender.mjs), the
// sitemap, robots.txt and the document title on client-side navigation, so a page added here is everywhere at once.
// M27 (/fire), M26 (/blog/*) and M25b (/) add their routes to PUBLIC_PAGES. Pure: no DOM, imported by Node too.
import { POSTS, type PostMeta } from "./blog"
import { FIRE_FAQ } from "./fire-content"
import { DESCRIPTION as LANDING_DESCRIPTION, HEADLINE, LANDING_FAQ } from "./landing"
import { LEGAL, NOTICE_VERSION } from "./legal"

export const SITE = {
  name: "PocketFolio",
  /** Canonical URLs always point at production; staging is never indexable (`indexable` below). */
  origin: "https://pocketfolio.in",
  logo: "/icons/icon-512.png",
  /** The share image for a page without its own (M25b: every page has one; scripts/share-images.mjs draws them). */
  image: "/og/home.png",
  locale: "en_IN",
} as const

/** A page's share image, drawn by scripts/share-images.mjs at 1200 × 630 into public/og/<name>.png. */
const shareImage = (name: string, alt: string) => ({ path: `/og/${name}.png`, width: 1200, height: 630, alt })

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
  /** An image at the top of the page that is its largest paint: preloaded from the head (M25b audit). */
  preload?: string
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
    "Plain guides for Indian families: how to download your CAMS, KFintech and CDSL statements and broker files, and track everyone's investments in one place.",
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
      image: shareImage("blog", "The PocketFolio blog"),
      feed: true,
      preload: posts[0]?.cover?.src,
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
      ...(p.cover && { image: { path: p.cover.og, width: 1200, height: 630, alt: p.title }, preload: p.cover.src }),
      lastmod: p.updated,
      feed: true,
      jsonLd: () => [
        articleJsonLd(p),
        breadcrumbs([{ name: "Home", path: "/" }, { name: "Blog", path: "/blog" }, { name: p.title, path: `/blog/${p.slug}` }]),
      ],
    })),
  ]
}

/**
 * The landing page's own structured data (M25b). SoftwareApplication says what PocketFolio is and that it's free; no
 * rating, since there are no real reviews to quote (M23 §4: never invent proof points). FAQPage repeats the questions
 * shown on the page word for word (Google retired FAQ rich results in May 2026; AI search can still read it).
 */
export function softwareApplication() {
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    "@id": `${SITE.origin}/#app`,
    name: SITE.name,
    url: abs("/"),
    description: LANDING_DESCRIPTION,
    applicationCategory: "FinanceApplication",
    operatingSystem: "Web, Android, iOS",
    browserRequirements: "A current web browser. It can be installed to the home screen.",
    inLanguage: "en-IN",
    image: abs(SITE.image),
    offers: { "@type": "Offer", price: "0", priceCurrency: "INR" },
    featureList: [
      "Mutual funds from CAMS and KFintech statements",
      "Shares, ETFs and funds from CDSL statements",
      "Broker holdings files from Zerodha, Groww and Dhan",
      "FD, PPF, EPF, gold, silver and gold bonds added by hand",
      "XIRR for each fund, person and the whole family",
      "A 0 to 100 benchmark score for funds and shares",
      "The shares inside your mutual funds",
      "FIRE calculator",
    ],
    publisher: { "@id": `${SITE.origin}/#organization` },
  }
}

/**
 * /fire's tool, described as what it is: a free calculator that runs in the browser (M25b audit; the page had only its
 * FAQPage). Like the app's, no rating.
 */
export function fireCalculator() {
  return {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    "@id": `${SITE.origin}/fire#calculator`,
    name: "PocketFolio FIRE calculator",
    url: abs("/fire"),
    description:
      "Works out your FIRE number, the age you could stop working and the monthly SIP you need, with Indian inflation and step-up SIPs. Runs in your browser; nothing you type is sent anywhere.",
    applicationCategory: "FinanceApplication",
    operatingSystem: "Web",
    browserRequirements: "A current web browser.",
    inLanguage: "en-IN",
    isAccessibleForFree: true,
    image: abs("/og/fire.png"),
    offers: { "@type": "Offer", price: "0", priceCurrency: "INR" },
    publisher: { "@id": `${SITE.origin}/#organization` },
  }
}

export const PUBLIC_PAGES: readonly PublicPage[] = [
  {
    path: "/",
    file: "landing.html",
    h1: HEADLINE,
    title: "Family mutual fund and portfolio tracker for India",
    description:
      "Track your whole family's mutual funds, shares, FD, PPF, EPF and gold in one place, free. Upload each person's statement; only you sign in.",
    image: shareImage("home", "PocketFolio: your whole family's wealth, in one place"),
    jsonLd: () => [softwareApplication(), faqPage(LANDING_FAQ)],
  },
  {
    path: "/fire",
    file: "fire.html",
    h1: "FIRE calculator",
    title: "FIRE calculator for India",
    description:
      "Work out your FIRE number, the age you could stop working and the SIP you need, with Indian inflation and step-up SIPs. Nothing you type leaves your browser.",
    image: shareImage("fire", "PocketFolio FIRE calculator for India"),
    jsonLd: () => [fireCalculator(), faqPage(FIRE_FAQ)],
  },
  {
    path: "/privacy",
    file: "privacy.html",
    h1: "Privacy policy",
    title: "Privacy policy",
    description:
      "What PocketFolio keeps about your family, why, how it's encrypted, and how to download or delete it, in line with India's DPDP Act, 2023.",
    lastmod: NOTICE_VERSION, // the texts' effective date, shown on the page
    image: shareImage("privacy", "PocketFolio privacy policy"),
  },
  {
    path: "/terms",
    file: "terms.html",
    h1: "Terms of use",
    title: "Terms of use",
    description:
      "The terms for using PocketFolio: who can use it, what the figures mean, fair use, and why it isn't investment advice.",
    lastmod: NOTICE_VERSION, // the texts' effective date, shown on the page
    image: shareImage("terms", "PocketFolio terms of use"),
  },
  {
    path: "/security",
    file: "security.html",
    h1: "Security",
    title: "Security",
    description:
      "How PocketFolio protects your family's data: AES-256 encryption with a key per family, statement PDFs deleted after reading, and deletion for good.",
    lastmod: NOTICE_VERSION,
    image: shareImage("security", "How PocketFolio protects your family's data"),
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

/** "<page> · PocketFolio"; the landing page leads with the name instead. */
export const fullTitle = (page: Pick<PublicPage, "title"> & { path?: string }) =>
  page.path === "/" ? `${SITE.name}: ${page.title}` : `${page.title} · ${SITE.name}`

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
      // M25b audit (geo): the publisher's description and its public support address, as in the footer. No sameAs
      // until there are real profiles to point at (M30).
      description: "PocketFolio is a family wealth tracker for India: one login for everyone's mutual funds, shares, deposits and gold.",
      contactPoint: { "@type": "ContactPoint", contactType: "customer support", email: LEGAL.contactEmail, availableLanguage: "en" },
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
  const image = page.image ?? { path: SITE.image, width: 1200, height: 630, alt: SITE.name }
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
    `<meta property="og:image" content="${abs(image.path)}" />`,
    `<meta property="og:image:width" content="${image.width}" />`,
    `<meta property="og:image:height" content="${image.height}" />`,
    `<meta property="og:image:alt" content="${esc(image.alt)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${esc(title)}" />`,
    `<meta name="twitter:description" content="${esc(page.description)}" />`,
    `<meta name="twitter:image" content="${abs(image.path)}" />`,
    `<meta name="twitter:image:alt" content="${esc(image.alt)}" />`,
    ...(page.preload ? [`<link rel="preload" as="image" href="${esc(page.preload)}" fetchpriority="high" />`] : []),
    ...(page.feed ? [`<link rel="alternate" type="application/rss+xml" title="${SITE.name} blog" href="${abs(BLOG.feed)}" />`] : []),
    ...[...structuredData(), ...(page.jsonLd?.() ?? [])].map(jsonScript),
  ].join("\n    ")
}

/**
 * robots.txt. Production: everything public may be crawled, including the AI search bots (OAI-SearchBot,
 * Claude-SearchBot, PerplexityBot) and the AI training bots (GPTBot, ClaudeBot, Google-Extended): owner, 2026-11-29,
 * M25a ("allow the AI crawlers"); Anthropic's two were added in M25b's audit. Each is named, so the file says so
 * plainly, though `*` already allows them. Every other build (staging, local) blocks all crawling, and its pages also
 * carry noindex.
 */
export function robotsTxt({ indexable }: { indexable: boolean }) {
  if (!indexable) return "# Not production: nothing here is for search engines.\nUser-agent: *\nDisallow: /\n"
  const agents = ["*", "OAI-SearchBot", "Claude-SearchBot", "PerplexityBot", "GPTBot", "ClaudeBot", "Google-Extended"]
  return [
    "# PocketFolio. Public pages may be crawled; the app and its API may not.",
    ...agents.flatMap((a) => [`User-agent: ${a}`, "Allow: /", "Disallow: /api/", ""]),
    `Sitemap: ${abs("/sitemap.xml")}`,
    "",
  ].join("\n")
}

/**
 * /llms.txt (llmstxt.org): what PocketFolio is and its public pages, for AI tools that read it. Google says it doesn't
 * use it (M23, M25b audit), so it's kept short and built from the same list as the sitemap.
 */
export function llmsTxt(pages: readonly PublicPage[] = PUBLIC_PAGES) {
  const line = (p: PublicPage) => `- [${p.path === "/" ? SITE.name : p.title}](${abs(p.path)}): ${p.description}`
  const posts = pages.filter((p) => p.path.startsWith("/blog/"))
  const main = pages.filter((p) => !p.path.startsWith("/blog/") && !["/privacy", "/terms", "/security"].includes(p.path))
  const legal = pages.filter((p) => ["/privacy", "/terms", "/security"].includes(p.path))
  return [
    `# ${SITE.name}`,
    "",
    `> ${LANDING_DESCRIPTION}`,
    "",
    "PocketFolio is a web app for Indian families. One person signs in and uploads each family member's statement (CAMS, KFintech or CDSL, or a broker holdings file from Zerodha, Groww or Dhan); FD, PPF, EPF, gold, silver and gold bonds are added by hand. It shows values at today's prices, XIRR, a benchmark score and the shares inside mutual funds. It is free today, shows analytics only and is not investment advice.",
    "",
    "## Pages",
    ...main.map(line),
    ...(posts.length ? ["", "## Guides", ...posts.map(line)] : []),
    "",
    "## Policies",
    ...legal.map(line),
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
