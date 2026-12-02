// Build-time render of the public pages (plan §21.2, M25a). `vite build --ssr` bundles this for Node, and
// scripts/prerender.mjs calls `render` for each page in PUBLIC_PAGES. Never shipped to the browser.
import { createElement } from "react"
import { prerender } from "react-dom/static"

import { Root } from "@/root"

export { headTags, llmsTxt, PUBLIC_PAGES, robotsTxt, rssXml, sitemapXml } from "@/lib/seo"

/** The HTML that goes inside #root for `path`. Waits for the lazy page chunks, so the result is the whole page. */
export async function render(path: string): Promise<string> {
  const { prelude } = await prerender(createElement(Root, { ssrPath: path }))
  return new Response(prelude).text()
}
