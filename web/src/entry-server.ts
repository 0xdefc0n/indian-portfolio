// Build-time render of the public pages (plan §21.2, M25a). `vite build --ssr` bundles this for Node, and
// scripts/prerender.mjs calls `render` for each page in PUBLIC_PAGES. Never shipped to the browser.
import { createElement } from "react"
import { prerender } from "react-dom/static"

import { Root } from "@/root"

export { headTags, llmsTxt, PUBLIC_PAGES, robotsTxt, rssXml, sitemapXml } from "@/lib/seo"

/** The HTML that goes inside #root for `path`. Waits for the lazy page chunks, so the result is the whole page. */
export async function render(path: string): Promise<string> {
  // progressiveChunkSize: Infinity keeps every finished Suspense boundary in place. With React's default (about 12 KB),
  // a long blog post's body was written as a hidden block at the end of the document with a skeleton where the text
  // belongs, swapped in by an inline script: crawlers that don't run JavaScript (GPTBot, PerplexityBot, ClaudeBot)
  // saw an almost empty <main> (found by the geo audit, M25b).
  const { prelude } = await prerender(createElement(Root, { ssrPath: path }), { progressiveChunkSize: Infinity })
  return new Response(prelude).text()
}
