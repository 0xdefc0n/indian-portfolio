// Code-split by page (M15): the login screen and the installed app's first paint don't wait for the dashboard's
// charts. The service worker precaches every chunk, so this costs nothing offline or on a slow network after the
// first visit.
import { lazy } from "react"

/** lazy(), plus preload() to start the download early: SignedIn (root.tsx) starts it beside /api/me. */
function preloadable<L extends Parameters<typeof lazy>[0]>(load: L) {
  return Object.assign(lazy(load), { preload: () => void load().catch(() => undefined) })
}

export const App = preloadable(() => import("../App.tsx"))
export const ConsentPage = preloadable(() => import("./consent").then((m) => ({ default: m.ConsentPage })))
export const MembersDialog = lazy(() => import("./members").then((m) => ({ default: m.MembersDialog })))
export const LinkPage = preloadable(() => import("./link").then((m) => ({ default: m.LinkPage })))
export const SettingsPage = preloadable(() => import("./settings").then((m) => ({ default: m.SettingsPage })))
export const PrivacyPage = lazy(() => import("./legal").then((m) => ({ default: m.PrivacyPage })))
export const TermsPage = lazy(() => import("./legal").then((m) => ({ default: m.TermsPage })))
export const SecurityPage = lazy(() => import("./legal").then((m) => ({ default: m.SecurityPage })))
export const FirePage = lazy(() => import("./fire").then((m) => ({ default: m.FirePage })))
export const BlogIndexPage = lazy(() => import("./blog").then((m) => ({ default: m.BlogIndexPage })))
export const LandingPage = lazy(() => import("./landing").then((m) => ({ default: m.LandingPage })))
export const BlogPostPage = lazy(() => import("./blog").then((m) => ({ default: m.BlogPostPage })))
