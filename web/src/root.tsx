// The whole app's tree (routes and providers), shared by the browser (main.tsx) and the build-time prerender of the
// public pages (entry-server.ts, plan §21.2). Nothing here may touch window or document while rendering.
import { ThemeProvider } from "next-themes"
import { StrictMode, Suspense, useEffect, useState } from "react"
import { toast } from "sonner"
import { Route, Router, Switch, useLocation } from "wouter"

import { DashboardPlaceholder } from "@/components/dashboard-skeleton"
import { InstallSheet, OfflinePanel, ThemeColorSync, UpdatePrompt } from "@/components/pwa"
import { Toaster } from "@/components/ui/sonner"
import { Skeleton } from "@/components/ui/skeleton"
import { TooltipProvider } from "@/components/ui/tooltip"
import { enterAppScreen } from "@/lib/analytics"
import { deviceLine, isOffline, type Me, onSignedOutHome, SignedOut } from "@/lib/api"
import { prefetchPortfolio } from "@/lib/first-portfolio"
import { forgetMe, loadMe, signedInThisLoad } from "@/lib/me"
import { openMembers, useMembersDialog } from "@/lib/members-dialog"
import { countLaunch, useReloadWhenOnline } from "@/lib/pwa"
import { LoginPage, VerifyLinkPage } from "@/pages/login"

import { App, BlogIndexPage, BlogPostPage, ConsentPage, FirePage, LandingPage, LinkPage, MembersDialog, PrivacyPage, SecurityPage, SettingsPage, TermsPage } from "@/pages/lazy"


const pageSkeleton = <Skeleton className="mx-auto mt-24 h-40 max-w-md rounded-[24px]" />

/**
 * Loads the session (/api/me); a 401 sends the user to /login via the global handler in lib/api.ts. Until the
 * current privacy notice is accepted, every signed-in page is the consent screen (plan §12, M14).
 *
 * The page's code (and the consent screen's) downloads beside /api/me, not after it, and `placeholder` (the page's shape) shows until both are
 * in. `consented` runs once /api/me says the page may load its data: the dashboard starts its snapshot request there.
 */
function SignedIn({ page: Page, placeholder = pageSkeleton, consented }: {
  page: React.ComponentType<{ me: Me }> & { preload?: () => void }
  placeholder?: React.ReactNode
  consented?: () => void
}) {
  const [me, setMe] = useState<Me | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [offline, setOffline] = useState(false)
  const load = () => {
    loadMe().then((m) => {
      setOffline(false)
      setMe(m)
    }, (e: Error) => {
      if (e instanceof SignedOut) return
      if (isOffline(e)) setOffline(true)
      else setError(e.message)
    })
  }
  useEffect(load, [])
  useEffect(() => Page.preload?.(), [Page])
  useEffect(() => ConsentPage.preload(), []) // 4 KB; until /api/me answers, nobody knows which of the two shows
  useEffect(() => {
    if (me?.consent_ok) consented?.()
  }, [me?.consent_ok, consented])
  useEffect(enterAppScreen, []) // no session recording on a signed-in screen (lib/analytics.ts)
  useReloadWhenOnline(load, offline)
  useEffect(() => {
    if (me?.consent_ok) countLaunch()
  }, [me?.consent_ok])
  // One-time "New device linked" notice (plan §7.4): the server returns each link once per device, instead of an email.
  useEffect(() => {
    for (const [i, d] of (me?.new_devices ?? []).entries()) {
      toast.info(`New device linked: ${deviceLine(d)}`, {
        id: `device-linked-${i}`, // StrictMode runs effects twice in development
        description: "Not you? Sign it out in Settings → Devices.",
        duration: 12_000,
        action: { label: "Devices", onClick: () => window.location.assign("/settings#devices") },
      })
    }
  }, [me])
  const accepted = () => {
    forgetMe()
    load()
  }
  if (offline) return <OfflinePanel />
  if (error)
    return (
      <p className="mx-auto mt-24 max-w-md rounded-xl bg-surface p-4 text-sm text-loss ring-1 ring-border" role="alert">
        Couldn't load your account: {error}. Reload to try again.
      </p>
    )
  if (!me) return placeholder
  if (!me.consent_ok) return <Suspense fallback={placeholder}><ConsentPage me={me} onAccepted={accepted} /></Suspense>
  return (
    <>
      <Suspense fallback={placeholder}><Page me={me} /></Suspense>
      <MembersPopup />
    </>
  )
}

/** The Members popup's code loads the first time it opens, then stays mounted so it can animate closed. */
function MembersPopup() {
  const { open } = useMembersDialog()
  const [used, setUsed] = useState(open)
  if (open && !used) setUsed(true)
  return used ? <Suspense fallback={null}><MembersDialog /></Suspense> : null
}

/** /members was a page before the popup: old links and bookmarks open the popup on the dashboard. */
function MembersLink() {
  const [, navigate] = useLocation()
  useEffect(() => {
    openMembers({ add: new URLSearchParams(window.location.search).get("add") === "1" })
    navigate("/", { replace: true })
  }, [navigate])
  return null
}

/**
 * "/" is two documents (plan §21.2): the Worker sends the prerendered landing page to visitors without a session and
 * the app shell to everyone else. The prerender marks the landing page's #root, so the browser renders the page the
 * Worker chose; the build-time render of "/" is the landing page. If the app shell finds the session has ended (an
 * expired cookie), "/" shows the landing page too, instead of going to /login.
 */
function Home({ ssrPath }: { ssrPath?: string }) {
  const landingDoc = ssrPath !== undefined ? ssrPath === "/" : document.getElementById("root")?.dataset.page === "/" && !signedInThisLoad()
  const [signedOut, setSignedOut] = useState(false)
  useEffect(() => {
    if (landingDoc) return
    onSignedOutHome(() => setSignedOut(true))
    return () => onSignedOutHome(null)
  }, [landingDoc])
  return landingDoc || signedOut ? <LandingPage /> : <SignedIn page={App} placeholder={<DashboardPlaceholder />} consented={prefetchPortfolio} />
}

function NotFound() {
  return (
    <div className="mx-auto mt-24 max-w-md text-center">
      <h1 className="text-2xl font-semibold tracking-tight">Page not found</h1>
      <a href="/" className="mt-4 inline-block py-2 text-primary underline-offset-4 hover:underline">Go to your portfolio</a>
    </div>
  )
}

/** `ssrPath`: the route to render at build time; the browser leaves it out and follows the address bar. */
export function Root({ ssrPath }: { ssrPath?: string }) {
  return (
    <StrictMode>
      <Router ssrPath={ssrPath}>
        <ThemeProvider attribute="class" defaultTheme="dark" enableSystem disableTransitionOnChange>
          <TooltipProvider delayDuration={150}>
            <Suspense fallback={pageSkeleton}>
              <Switch>
                <Route path="/login/verify" component={VerifyLinkPage} />
                <Route path="/login" component={LoginPage} />
                <Route path="/privacy" component={PrivacyPage} />
                <Route path="/terms" component={TermsPage} />
                <Route path="/security" component={SecurityPage} />
                <Route path="/fire" component={FirePage} />
                <Route path="/blog" component={BlogIndexPage} />
                <Route path="/blog/:slug" component={BlogPostPage} />
                <Route path="/">{() => <Home ssrPath={ssrPath} />}</Route>
                <Route path="/members" component={MembersLink} />
                <Route path="/settings">{() => <SignedIn page={SettingsPage} />}</Route>
                <Route path="/link">{() => <SignedIn page={LinkPage} />}</Route>
                <Route component={NotFound} />
              </Switch>
            </Suspense>
            <InstallSheet />
            <UpdatePrompt />
            <ThemeColorSync />
            <Toaster position="bottom-right" />
          </TooltipProvider>
        </ThemeProvider>
      </Router>
    </StrictMode>
  )
}
