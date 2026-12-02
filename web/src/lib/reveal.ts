// Blocks that appear as they scroll into view (landing page, M25b; owner, 2026-12-02). Only blocks below the fold
// when the page mounts are hidden, so the prerendered first screen never flashes, and a block shows for good once it
// has appeared. Blocks that arrive together follow one another. Nothing runs with reduced motion or without
// IntersectionObserver: everything is simply shown. CSS: .reveal-pending / .revealed in index.css.
// A .play-on-view element (the security strip's shield) also gets .playing, for good, when it comes into view: its
// own one-time animation starts then.
import { type RefObject, useEffect } from "react"

const STAGGER_MS = 90
const MAX_DELAY_MS = 450
/** How long the reveal transition runs (index.css), after which .revealed comes off so hover transitions work again. */
const DONE_MS = 800

export function useReveal(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = root.current
    if (!el || !("IntersectionObserver" in window) || matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const timers: number[] = []
    const io = new IntersectionObserver(
      (entries) => {
        let n = 0
        for (const e of entries) {
          if (!e.isIntersecting) continue
          const t = e.target as HTMLElement
          io.unobserve(t)
          const delay = Math.min(n++ * STAGGER_MS, MAX_DELAY_MS)
          t.style.setProperty("--reveal-delay", `${delay}ms`)
          t.classList.add("revealed")
          t.classList.remove("reveal-pending")
          timers.push(window.setTimeout(() => {
            t.classList.remove("revealed")
            t.style.removeProperty("--reveal-delay")
          }, delay + DONE_MS))
        }
      },
      // A block appears once its top is a little above the bottom of the screen.
      { rootMargin: "0px 0px -8% 0px" },
    )
    const play = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue
          e.target.classList.add("playing")
          play.unobserve(e.target)
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    )
    for (const it of el.querySelectorAll<HTMLElement>(".play-on-view")) play.observe(it)
    const phone = innerWidth < 768
    for (const it of el.querySelectorAll<HTMLElement>(".reveal")) {
      if (it.getBoundingClientRect().top < innerHeight) continue // on screen already, or above it
      if (phone && it.closest(".rail")) continue // swipe cards have their own focus effect on phones
      it.classList.add("reveal-pending")
      io.observe(it)
    }
    return () => {
      io.disconnect()
      play.disconnect()
      for (const t of timers) clearTimeout(t)
    }
  }, [root])
}
