// Public pages and their metadata (plan §21.2, M25a). One list drives the prerender (scripts/prerender.mjs), the
// sitemap, robots.txt and the document title on client-side navigation, so a page added here is everywhere at once.
// M27 (/fire), M26 (/blog/*) and M25b (/) add their routes to PUBLIC_PAGES. Pure: no DOM, imported by Node too.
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
}

/** FAQPage structured data from the questions shown on the page. */
export const faqPage = (faq: readonly { q: string; a: string }[]) => ({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
})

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
]

/**
 * The public header's links. `live` turns a link on once its route exists, so the header never points at a page
 * that isn't built yet (M27 turns on FIRE, M26 turns on Blog).
 */
export const PUBLIC_NAV = [
  { href: "/fire", label: "FIRE calculator", live: true },
  { href: "/blog", label: "Blog", live: false },
] as const

export const publicPage = (path: string) => PUBLIC_PAGES.find((p) => p.path === path)

export const fullTitle = (page: Pick<PublicPage, "title">) => `${page.title} · ${SITE.name}`

const abs = (path: string) => new URL(path, SITE.origin).href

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
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${SITE.name}" />`,
    `<meta property="og:locale" content="${SITE.locale}" />`,
    `<meta property="og:title" content="${esc(title)}" />`,
    `<meta property="og:description" content="${esc(page.description)}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:image" content="${abs(SITE.image)}" />`,
    `<meta name="twitter:card" content="summary" />`,
    `<meta name="twitter:title" content="${esc(title)}" />`,
    `<meta name="twitter:description" content="${esc(page.description)}" />`,
    `<meta name="twitter:image" content="${abs(SITE.image)}" />`,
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
  const urls = pages.map((p) => `  <url><loc>${abs(p.path)}</loc></url>`).join("\n")
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`
}
