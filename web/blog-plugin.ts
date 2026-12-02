// The blog's build step (plan §21.2, M26): reads web/content/blog/*.md and serves two kinds of virtual module.
//   - `virtual:blog`: the included posts' metadata, newest first, and one lazy loader per post.
//   - `virtual:blog-post/<slug>`: that post's compiled HTML (its own small chunk, loaded only on its page).
// Drafts are included only in the `vite` dev server, so the owner can read them in the real page. A build (browser,
// prerender) and the tests never see them: no page, chunk, image, sitemap entry, feed item or list card (M26).
//
// Images live in content/blog/<slug>/ (made at 2×). Each one a post uses, and its cover.png, is converted with sharp
// and served at /blog-img/<slug>/<name>-<hash>.<ext>: emitted into a build only for included posts.
import { createHash } from "node:crypto"
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import path from "node:path"
import sharp from "sharp"
import type { Plugin } from "vite"

import { includedPosts, type PostImage, type PostMeta } from "./src/lib/blog-meta.ts"
import { compilePost, imageRefs, indexModule, parsePost, POST_MODULE as POST, type PostSource } from "./src/lib/blog-source.ts"

const INDEX = "virtual:blog"
const IMG = "blog-img/"
const COVER = "cover.png"

export function readPosts(dir: string): PostSource[] {
  let files: string[]
  try {
    files = readdirSync(dir).filter((f) => f.endsWith(".md") && f !== "README.md")
  } catch {
    return []
  }
  return files.map((f) => parsePost(f.slice(0, -3), readFileSync(path.join(dir, f), "utf8")))
}

type Built = PostImage & { file: string; bytes: Buffer }
type Emit = { emitFile: (f: { type: "asset"; fileName: string; source: Uint8Array }) => string }

export function blog({ dir }: { dir: string }): Plugin {
  let drafts = false
  let building = false
  // Converted images by source path, format and mtime, so a rebuild or a dev reload doesn't convert them again.
  const cache = new Map<string, { mtime: number; out: Built }>()
  const served = new Map<string, Buffer>() // dev server: URL → bytes
  let emitted = new Set<string>()

  async function convert(slug: string, name: string, as: "webp" | "png", width: number): Promise<Built> {
    const src = path.join(dir, slug, name)
    if (!existsSync(src)) throw new Error(`blog: ${slug}.md: image "${name}" isn't in content/blog/${slug}/`)
    const key = `${src}|${as}|${width}`
    const mtime = statSync(src).mtimeMs
    const hit = cache.get(key)
    if (hit?.mtime === mtime) return hit.out
    const resized = sharp(readFileSync(src)).resize({ width, withoutEnlargement: true })
    const encoded = as === "webp" ? resized.webp({ quality: 82 }) : resized.png({ compressionLevel: 9, palette: true })
    const { data, info } = await encoded.toBuffer({ resolveWithObject: true })
    const hash = createHash("sha256").update(data).digest("hex").slice(0, 8)
    const file = `${IMG}${slug}/${name.replace(/\.\w+$/, "")}-${hash}.${as}`
    // In the page an image shows at half its pixels (made at 2×); the share image (png) at its real size.
    const half = as === "webp"
    const out = { src: `/${file}`, file, bytes: data, width: half ? Math.round(info.width / 2) : info.width, height: half ? Math.round(info.height / 2) : info.height }
    cache.set(key, { mtime, out })
    return out
  }

  /** The included posts, each with its cover and image map. In a build, their images are emitted (once each). */
  async function collect(ctx: Emit) {
    const ship = (b: Built): PostImage => {
      if (building && !emitted.has(b.file)) {
        emitted.add(b.file)
        ctx.emitFile({ type: "asset", fileName: b.file, source: b.bytes })
      }
      if (!building) served.set(b.src, b.bytes)
      return { src: b.src, width: b.width, height: b.height }
    }
    const out: { post: PostSource; images: Map<string, PostImage> }[] = []
    for (const post of includedPosts(readPosts(dir), { drafts })) {
      const images = new Map<string, PostImage>()
      for (const ref of imageRefs(post.body)) images.set(ref, ship(await convert(post.slug, ref, "webp", 1440)))
      let cover: PostMeta["cover"]
      if (existsSync(path.join(dir, post.slug, COVER))) {
        const page = ship(await convert(post.slug, COVER, "webp", 1440))
        cover = { ...page, og: ship(await convert(post.slug, COVER, "png", 1200)).src }
      }
      out.push({ post: cover ? { ...post, cover } : post, images })
    }
    return out
  }

  return {
    name: "pocketfolio-blog",
    configResolved(config) {
      drafts = config.command === "serve" && !process.env.VITEST
      building = config.command === "build"
    },
    buildStart() {
      emitted = new Set()
    },
    resolveId(id) {
      if (id === INDEX || id.startsWith(POST)) return `\0${id}`
    },
    async load(id) {
      if (!id.startsWith("\0virtual:blog")) return
      for (const p of readPosts(dir)) {
        this.addWatchFile(path.join(dir, `${p.slug}.md`))
        const folder = path.join(dir, p.slug)
        if (existsSync(folder)) for (const f of readdirSync(folder)) this.addWatchFile(path.join(folder, f))
      }
      const posts = await collect(this)
      if (id === `\0${INDEX}`) return indexModule(posts.map((p) => p.post))
      const slug = id.slice(`\0${POST}`.length)
      const found = posts.find((p) => p.post.slug === slug)
      if (!found) this.error(`blog: no included post "${slug}"`)
      return `export default ${JSON.stringify(compilePost(found.post, new Set(posts.map((p) => p.post.slug)), found.images))}`
    },
    configureServer(server) {
      // Dev: images come from memory; an edited, added or deleted post or image reloads the page.
      server.middlewares.use((req, res, next) => {
        const url = req.url?.split("?")[0]
        const bytes = url && served.get(url)
        if (!bytes) return next()
        res.setHeader("Content-Type", url.endsWith(".png") ? "image/png" : "image/webp")
        res.end(bytes)
      })
      server.watcher.add(dir)
      const reload = (file: string) => {
        if (!file.startsWith(dir)) return
        for (const m of server.moduleGraph.idToModuleMap.values()) if (m.id?.startsWith("\0virtual:blog")) server.moduleGraph.invalidateModule(m)
        server.ws.send({ type: "full-reload" })
      }
      for (const ev of ["add", "change", "unlink"] as const) server.watcher.on(ev, reload)
    },
  }
}
