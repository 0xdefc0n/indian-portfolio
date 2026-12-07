// The dashboard's first /api/portfolio request, started by root.tsx as soon as /api/me says the user may see it, so it
// runs while the dashboard's code downloads instead of after. Only once per page load: every later load fetches afresh.
import { api, type Portfolio } from "@/lib/api"

let started = false
let first: Promise<Portfolio> | null = null

/** Call only once consent is known to be given: a 403 consent_required reloads the page (lib/api.ts). */
export function prefetchPortfolio() {
  if (started) return
  started = true
  first = api.portfolio()
  first.catch(() => undefined) // the dashboard handles the error when it takes the request
}

/**
 * The prefetched request the first time, if there is one; a fresh request otherwise. It also ends the prefetch window:
 * when the dashboard's code is already cached it mounts, and asks, before root.tsx's effect would prefetch.
 */
export function loadPortfolio(): Promise<Portfolio> {
  started = true
  const p = first ?? api.portfolio()
  first = null
  return p
}
