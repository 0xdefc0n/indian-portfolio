// Marks up a page before a blog screenshot (M26): a gold outline around each field a step talks about, with a numbered
// badge that matches the step's number in the post. Gold #D9A847 / ink #1C1406 from design system v2, on any site.
// Example values only (e.g. asha@example.com, ABCDE1234F); never a real person's details, and never submit a form.

/**
 * @param {import("playwright").Page} page
 * `target` may be a list: the outline then goes round all of them (a column of cells, say). `side` puts the badge
 * left of the outline (default), right of it, or above it, wherever the figure has empty space.
 * @param {{ target: import("playwright").Locator | import("playwright").Locator[], n: number | string, pad?: number, side?: "left" | "right" | "top" }[]} marks
 */
export async function annotate(page, marks) {
  const boxes = []
  for (const m of marks) {
    const targets = Array.isArray(m.target) ? m.target : [m.target]
    await targets[0].first().scrollIntoViewIfNeeded()
    const bs = []
    for (const t of targets) {
      const b = await t.first().boundingBox()
      if (!b) throw new Error(`annotate: mark ${m.n} isn't visible`)
      bs.push(b)
    }
    const x = Math.min(...bs.map((b) => b.x)), y = Math.min(...bs.map((b) => b.y))
    const w = Math.max(...bs.map((b) => b.x + b.width)) - x, h = Math.max(...bs.map((b) => b.y + b.height)) - y
    const scroll = await page.evaluate(() => ({ x: window.scrollX, y: window.scrollY }))
    boxes.push({ n: String(m.n), pad: m.pad ?? 6, side: m.side ?? "left", x: x + scroll.x, y: y + scroll.y, w, h })
  }
  await page.evaluate((boxes) => {
    document.querySelectorAll("[data-pf-mark]").forEach((e) => e.remove())
    for (const b of boxes) {
      const ring = document.createElement("div")
      ring.dataset.pfMark = ""
      Object.assign(ring.style, {
        position: "absolute", left: `${b.x - b.pad}px`, top: `${b.y - b.pad}px`, width: `${b.w + 2 * b.pad}px`, height: `${b.h + 2 * b.pad}px`,
        border: "3px solid #D9A847", borderRadius: "10px", boxShadow: "0 0 0 4px rgba(217,168,71,.22)", zIndex: 2147483646, pointerEvents: "none",
      })
      const badge = document.createElement("div")
      badge.dataset.pfMark = ""
      badge.textContent = b.n
      Object.assign(badge.style, {
        // Beside the outline (left by default), so it never covers the field's own label.
        position: "absolute",
        left: `${b.side === "right" ? b.x + b.w + b.pad + 8 : b.side === "top" ? b.x + b.w / 2 - 14 : b.x - b.pad - 36}px`,
        top: `${b.side === "top" ? b.y - b.pad - 36 : b.y + b.h / 2 - 14}px`,
        width: "28px", height: "28px", borderRadius: "14px",
        background: "#D9A847", color: "#1C1406", font: "700 15px/28px system-ui, sans-serif", textAlign: "center", zIndex: 2147483647,
        boxShadow: "0 2px 6px rgba(0,0,0,.3)", pointerEvents: "none",
      })
      document.body.append(ring, badge)
    }
  }, boxes)
}

/** Union of the marked boxes (plus margin), clipped to the page: a good default screenshot `clip`. */
export async function around(page, locators, margin = 40) {
  const bs = []
  for (const l of locators) {
    const b = await l.first().boundingBox()
    if (b) bs.push(b)
  }
  const x = Math.max(0, Math.min(...bs.map((b) => b.x)) - margin)
  const y = Math.max(0, Math.min(...bs.map((b) => b.y)) - margin)
  const vw = page.viewportSize().width
  return { x, y, width: Math.min(vw - x, Math.max(...bs.map((b) => b.x + b.width)) + margin - x), height: Math.max(...bs.map((b) => b.y + b.height)) + margin - y }
}
