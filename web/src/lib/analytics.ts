// Product analytics with PostHog (owner, 2026-12-04): who visits, how long they stay and which pages and dashboard tabs
// they spend time on, on top of Cloudflare Web Analytics' page-view counts. The privacy page describes it.
//
// What it may and may not see (plan §0.1: no personal financial data leaves the app):
// - Page views, time on page, scroll depth and clicks, with no text and no element attributes: a click inside the
//   app says which kind of element was clicked and where, never a fund name or an amount.
// - Addresses without query or fragment (lib/analytics-url.ts); the dashboard shows as /app and /app/<tab>.
// - Session recordings only on public pages, signed out, with every input masked: never on a signed-in screen
//   (the consent screen included), /fire or /login/verify. The project's own setting must also allow them.
// - No account link: users are never identified, so PostHog keeps a random browser ID only, in localStorage.
// - Nothing is loaded from PostHog at run time: the recorder is bundled and external scripts are off, so only our own
//   code runs on the page. Requests go to /relay/* on our domain (worker/src/lib/posthog-relay.ts), which forwards
//   them without cookies or the visitor's IP.
//
// Off unless the build sets VITE_POSTHOG_KEY (only the production deploy does), for automated browsers, and when the
// browser asks not to be tracked (Do Not Track or Global Privacy Control).
import type { CaptureResult, PostHog } from "posthog-js/dist/module.no-external"

import { analyticsPath, cleanUrl, mayRecord } from "@/lib/analytics-url"

let ph: PostHog | null = null
let appScreens = 0 // signed-in screens on show (root.tsx SignedIn)
let recording = false
let lastPageview: string | null = null // the analytics path of the last $pageview sent

const inApp = () => appScreens > 0

function trackingRefused() {
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean }
  return nav.webdriver || nav.doNotTrack === "1" || nav.globalPrivacyControl === true
}

/** Loads PostHog once the page is idle, so it never delays the first paint. Call once, from main.tsx. */
export function startAnalytics() {
  const key = import.meta.env.VITE_POSTHOG_KEY
  if (!key || trackingRefused()) return
  const load = () => {
    // The build without the remote-script loader: nothing is ever fetched from PostHog to run on the page. (The
    // "slim" build plus its extension bundle came out larger, 2026-12.)
    import("posthog-js/dist/module.no-external").then(({ default: posthog }) => init(posthog, key), () => {}) // never worth an error
  }
  if ("requestIdleCallback" in window) requestIdleCallback(load, { timeout: 5000 })
  else setTimeout(load, 2000)
}

/** A signed-in screen is showing: no recording while it is. Returns the cleanup, for useEffect. */
export function enterAppScreen(): () => void {
  appScreens++
  void syncRecording()
  return () => {
    appScreens--
    void syncRecording()
  }
}

function init(posthog: PostHog, key: string) {
  posthog.init(key, {
    api_host: "/relay",
    persistence: "localStorage", // no cookie
    person_profiles: "identified_only", // nobody is identified, so no person profiles
    capture_pageview: { path: true, hash: true }, // a dashboard tab is a page
    capture_pageleave: true, // time on page
    autocapture: true,
    mask_all_text: true,
    mask_all_element_attributes: true,
    mask_personal_data_properties: true, // ad click IDs (gclid, fbclid…) in campaign properties
    capture_heatmaps: true,
    rageclick: true,
    capture_dead_clicks: false,
    capture_exceptions: false, // error messages can carry data
    capture_performance: false, // request timings name API addresses; Cloudflare already measures Web Vitals
    disable_session_recording: true, // started per page by syncRecording
    enable_recording_console_log: false,
    session_recording: { maskAllInputs: true, recordCrossOriginIframes: false },
    disable_external_dependency_loading: true,
    advanced_disable_feature_flags: true, // the project's settings still load (recordings need them)
    disable_surveys: true,
    disable_conversations: true,
    disable_product_tours: true,
    disable_web_experiments: true,
    before_send: scrub,
    loaded: () => {
      posthog.register({ $geoip_disable: true }) // PostHog sees Cloudflare's address, not the visitor's (the relay)
      ph = posthog
      void syncRecording()
    },
  })
}

/** Every event on its way out: addresses cleaned (lib/analytics-url.ts). Pageviews also re-check the recording. */
function scrub(event: CaptureResult | null): CaptureResult | null {
  if (!event || event.event === "$snapshot") return event
  const { origin, pathname, hash } = window.location
  const app = inApp()
  const clean = (o: Record<string, unknown> | undefined) => {
    for (const [k, v] of Object.entries(o ?? {})) if (typeof v === "string") o![k] = cleanUrl(v, origin, app)
  }
  const p = event.properties
  clean(p)
  clean(event.$set)
  clean(event.$set_once)
  if (typeof p.$pathname === "string") p.$pathname = analyticsPath(pathname, hash, app)
  // Time on page is reported against the page it was spent on: the analytics path of that pageview.
  if ("$prev_pageview_pathname" in p) p.$prev_pageview_pathname = lastPageview ?? p.$prev_pageview_pathname
  const heatmap = p.$heatmap_data as Record<string, unknown> | undefined
  if (heatmap) p.$heatmap_data = Object.fromEntries(Object.entries(heatmap).map(([u, v]) => [cleanUrl(u, origin, app), v]))
  if (event.event === "$pageview") {
    lastPageview = typeof p.$pathname === "string" ? p.$pathname : null
    queueMicrotask(() => void syncRecording())
  }
  return event
}

async function syncRecording() {
  if (!ph) return
  const want = mayRecord(window.location, inApp())
  if (want === recording) return
  recording = want
  if (!want) return ph.stopSessionRecording()
  await import("posthog-js/dist/posthog-recorder") // rrweb and the recorder; registers itself with posthog-js
  if (recording) ph.startSessionRecording()
}
