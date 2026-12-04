// What product analytics (lib/analytics.ts) may know about an address. Pure functions, so they're tested on their own.
//
// - No query string and no fragment ever leaves the page: sign-in links carry their token in the fragment
//   (/login/verify#token=…), device links a code in the query (/link?user_code=…), and /login?next=… can hold either.
//   Campaign tags (utm_*) still count: PostHog reads them into their own properties before any of this runs.
// - The signed-in dashboard lives on "/" like the landing page, with its tabs in the fragment (#assets). Analytics
//   sees it as /app and /app/<tab>, so landing visits and dashboard use stay apart and time per tab shows up as pages.

/** Dashboard tabs as they appear in the fragment (components/tab-nav.tsx TABS; old #holdings and #sips open Assets). */
const APP_TABS: Record<string, string> = {
  assets: "assets",
  transactions: "transactions",
  insights: "insights",
  fire: "fire",
  holdings: "assets",
  sips: "assets",
}

/** Pages that are only ever signed in. "/" is too, when the dashboard is showing (`inApp`). */
const APP_PATHS = new Set(["/settings", "/link", "/members"])

/** Public pages a session recording may run on. Not /fire (its figures come from what the visitor types) and not
 * /login/verify (the sign-in token). */
const RECORDABLE = /^\/(login|privacy|terms|security|blog(\/[a-z0-9-]+)?)?$/

/** The path analytics sees: the real one, except the dashboard (/app, /app/<tab>). */
export function analyticsPath(pathname: string, hash: string, inApp: boolean): string {
  if (pathname === "/" && inApp) {
    const tab = APP_TABS[hash.replace(/^#/, "")]
    return tab ? `/app/${tab}` : "/app"
  }
  return pathname
}

export const isAppPath = (pathname: string, inApp: boolean) => APP_PATHS.has(pathname) || (pathname === "/" && inApp)

/**
 * `value` without its query string and fragment if it's an http(s) address, else unchanged. On our own origin the
 * path is also the analytics path (the dashboard as /app).
 */
export function cleanUrl(value: string, origin: string, inApp: boolean): string {
  if (!/^https?:\/\//i.test(value)) return value
  let u: URL
  try {
    u = new URL(value)
  } catch {
    return value.replace(/[?#].*$/s, "")
  }
  if (u.origin === origin) return origin + analyticsPath(u.pathname, u.hash, inApp)
  return u.origin + u.pathname
}

/** Whether a session recording may run here: a public page, signed out, nothing in the address but campaign tags. */
export function mayRecord(loc: { pathname: string; search: string; hash: string }, inApp: boolean): boolean {
  if (inApp || isAppPath(loc.pathname, inApp) || !RECORDABLE.test(loc.pathname)) return false
  if (loc.hash && loc.hash !== "#") return false
  return [...new URLSearchParams(loc.search).keys()].every((k) => k.startsWith("utm_"))
}
