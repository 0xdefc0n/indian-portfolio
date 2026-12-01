// The blog's build step (plan §21.2, M26): reads web/content/blog/*.md and serves two kinds of virtual module.
//   - `virtual:blog`: the included posts' metadata, newest first, and one lazy loader per post.
//   - `virtual:blog-post/<slug>`: that post's compiled HTML (its own small chunk, loaded only on its page).
// Drafts are included only in the `vite` dev server, so the owner can read them in the real page. A build (browser,
// prerender) and the tests never see them: no page, chunk, sitemap entry, feed item or list card (M26 "Done when").
import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import type { Plugin } from "vite"

import { includedPosts } from "./src/lib/blog-meta.ts"
import { compilePost, indexModule, parsePost, POST_MODULE as POST, type PostSource } from "./src/lib/blog-source.ts"

const INDEX = "virtual:blog"

export function readPosts(dir: string): PostSource[] {
  let files: string[]
  try {
    files = readdirSync(dir).filter((f) => f.endsWith(".md") && f !== "README.md")
  } catch {
    return []
  }
  return files.map((f) => parsePost(f.slice(0, -3), readFileSync(path.join(dir, f), "utf8")))
}

export function blog({ dir }: { dir: string }): Plugin {
  let drafts = false
  const included = () => includedPosts(readPosts(dir), { drafts })
  return {
    name: "pocketfolio-blog",
    configResolved(config) {
      drafts = config.command === "serve" && !process.env.VITEST
    },
    resolveId(id) {
      if (id === INDEX || id.startsWith(POST)) return `\0${id}`
    },
    load(id) {
      if (!id.startsWith("\0virtual:blog")) return
      for (const p of readPosts(dir)) this.addWatchFile(path.join(dir, `${p.slug}.md`))
      const posts = included()
      if (id === `\0${INDEX}`) return indexModule(posts)
      const slug = id.slice(`\0${POST}`.length)
      const post = posts.find((p) => p.slug === slug)
      if (!post) this.error(`blog: no included post "${slug}"`)
      return `export default ${JSON.stringify(compilePost(post, new Set(posts.map((p) => p.slug))))}`
    },
    configureServer(server) {
      // Dev: an edited, added or deleted post reloads the page with the new text.
      server.watcher.add(dir)
      const reload = (file: string) => {
        if (!file.startsWith(dir) || !file.endsWith(".md")) return
        for (const m of server.moduleGraph.idToModuleMap.values()) if (m.id?.startsWith("\0virtual:blog")) server.moduleGraph.invalidateModule(m)
        server.ws.send({ type: "full-reload" })
      }
      for (const ev of ["add", "change", "unlink"] as const) server.watcher.on(ev, reload)
    },
  }
}
