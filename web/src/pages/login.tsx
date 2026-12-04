// /login and /login/verify (plan §13 item 1, §13A.5). Google is the primary button: it sends no email (§7.3).
import { ArrowLeftIcon, Loader2Icon, MailIcon, QrCodeIcon, SmartphoneIcon } from "lucide-react"
import { type FormEvent, useEffect, useState } from "react"

import { Link } from "wouter"

import { PublicShell } from "@/components/public-shell"
import { QrLogin } from "@/components/qr-login"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { track } from "@/lib/analytics"
import { api, appFetchInit, auth, safeNext } from "@/lib/api"
import { isStandalone, returningUser } from "@/lib/install"
import { installFromMenu, useInstall } from "@/lib/pwa"
import { useTurnstile } from "@/lib/turnstile"

/** Installed app (PWA). iOS keeps its cookies apart from Safari, so the emailed link would sign in the wrong place. */
const standalone = isStandalone

const LINK_ERRORS: Record<string, string> = {
  google: "Google sign-in didn't finish. Try again.",
}
const DEFAULT_LINK_ERROR = "That sign-in link has expired or was already used. Send yourself a new one."

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <PublicShell nav={false}>
      <main className="flex items-start justify-center px-4 pt-10 pb-16 sm:pt-20">
        <section className="w-full max-w-[400px] glass rounded-[24px] p-5 sm:p-7">{children}</section>
      </main>
    </PublicShell>
  )
}

export function LoginPage() {
  const params = new URLSearchParams(window.location.search)
  const next = safeNext(params.get("next"))
  const errorParam = params.get("error")
  const deleted = params.get("deleted") === "1"
  const [siteKey, setSiteKey] = useState<string | null>(null)
  const [email, setEmail] = useState("")
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [busy, setBusy] = useState<"google" | "email" | "code" | null>(null)
  const [error, setError] = useState<string | null>(errorParam ? (LINK_ERRORS[errorParam] ?? DEFAULT_LINK_ERROR) : null)
  const [qr, setQr] = useState(false)
  const turnstile = useTurnstile(siteKey)

  useEffect(() => {
    api.config().then((c) => setSiteKey(c.turnstile_site_key), () => setError("Couldn't reach PocketFolio. Check your connection and reload."))
  }, [])

  async function google() {
    track("login_started", { method: "google" })
    setBusy("google")
    setError(null)
    try {
      const { url } = await auth.google(next)
      window.location.assign(url)
    } catch (e) {
      setError((e as Error).message)
      setBusy(null)
    }
  }

  async function sendEmail(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setBusy("email")
    setError(null)
    try {
      const token = await turnstile.getToken()
      await auth.emailLink(email.trim(), token)
      track("login_started", { method: "email" })
      setSentTo(email.trim())
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(null)
    }
  }

  async function verifyCode(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!sentTo) return
    const code = String(new FormData(e.currentTarget).get("code") ?? "").replace(/\D/g, "")
    setBusy("code")
    setError(null)
    try {
      await auth.verifyCode(sentTo, code)
      window.location.assign(next)
    } catch (err) {
      setError((err as Error).message)
      setBusy(null)
    }
  }

  const errorLine = error && (
    <p className="text-sm text-loss" role="alert">
      {error}
    </p>
  )

  if (qr) {
    return (
      <Shell>
        <h1 className="text-xl font-semibold tracking-tight">Log in with QR</h1>
        <p className="mt-1.5 mb-6 text-sm text-muted-foreground">Use a phone where you're already signed in. No email or password needed.</p>
        <QrLogin next={next} />
        <button
          className="mx-auto mt-5 flex min-h-11 items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
          onClick={() => setQr(false)}
        >
          <ArrowLeftIcon className="size-3.5" /> Use Google or email instead
        </button>
      </Shell>
    )
  }

  if (sentTo) {
    const app = standalone()
    return (
      <Shell>
        <div className="mx-auto mb-5 grid size-12 place-items-center rounded-2xl bg-surface-2 ring-1 ring-border">
          <MailIcon className="size-5 text-primary" />
        </div>
        <h1 className="text-center text-xl font-semibold tracking-tight">{app ? "Enter the 6-digit code we emailed you" : "Check your inbox"}</h1>
        <p className="mt-2 text-center text-sm text-muted-foreground">
          We sent an email to <span className="font-medium text-foreground">{sentTo}</span>.{" "}
          {app ? "Type the code from it here." : "Open the link in it, or type the 6-digit code here."} It expires in 10 minutes.
        </p>
        <form onSubmit={verifyCode} className="mt-6 grid gap-3">
          <Label htmlFor="code">6-digit code</Label>
          <Input
            id="code"
            name="code"
            required
            autoFocus={app}
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9 ]{6,7}"
            maxLength={7}
            placeholder="123456"
            className="h-11 text-center font-mono text-lg tracking-[0.3em]"
          />
          {errorLine}
          <Button type="submit" size="lg" className="h-11" disabled={busy !== null}>
            {busy === "code" && <Loader2Icon className="animate-spin" />}
            Sign in
          </Button>
        </form>
        <button
          className="mx-auto mt-5 flex items-center gap-1.5 py-2 text-sm text-muted-foreground hover:text-foreground"
          onClick={() => {
            setSentTo(null)
            setError(null)
          }}
        >
          <ArrowLeftIcon className="size-3.5" /> Use another email, or send it again
        </button>
      </Shell>
    )
  }

  return (
    <Shell>
      <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
      <p className="mt-1.5 text-muted-foreground">Your family's investments, in one place</p>
      {deleted && (
        <p className="mt-4 rounded-xl bg-surface-2 p-3 text-sm ring-1 ring-border" role="status">
          Your account and all its data were deleted. We've emailed you a confirmation.
        </p>
      )}

      <Button size="lg" className="mt-7 h-11 w-full" onClick={google} disabled={busy !== null}>
        {busy === "google" && <Loader2Icon className="animate-spin" />}
        Continue with Google
      </Button>

      <div className="my-6 flex items-center gap-3 text-xs text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        or
        <span className="h-px flex-1 bg-border" />
      </div>

      <form onSubmit={sendEmail} className="grid gap-3">
        <Label htmlFor="email">Email</Label>
        <Input
          id="email"
          type="email"
          required
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="h-11"
        />
        <div ref={turnstile.ref} />
        {errorLine}
        <Button type="submit" variant="secondary" size="lg" className="h-11" disabled={busy !== null || !siteKey}>
          {busy === "email" && <Loader2Icon className="animate-spin" />}
          Email me a link
        </Button>
        <p className="text-xs text-muted-foreground">We'll email you a sign-in link and a 6-digit code. No password needed.</p>
      </form>
      <Button variant="outline" size="lg" className="mt-3 h-11 w-full" onClick={() => { track("login_started", { method: "qr" }); setQr(true) }} disabled={busy !== null}>
        <QrCodeIcon /> Log in with QR
      </Button>
      <p className="mt-6 text-xs text-muted-foreground">
        By continuing, you agree to the{" "}
        <Link href="/terms" className="text-primary underline-offset-4 hover:underline">Terms</Link> and the{" "}
        <Link href="/privacy" className="text-primary underline-offset-4 hover:underline">Privacy policy</Link>.
      </p>
      <GetTheApp />
    </Shell>
  )
}

/** "Get the app", for people who have used PocketFolio on this browser before and aren't in the app already. */
function GetTheApp() {
  const install = useInstall()
  const [show] = useState(() => returningUser() && !isStandalone())
  if (!show || install.action === "installed") return null
  return (
    <button
      className="mt-2 -mb-2 flex min-h-11 items-center gap-1.5 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
      onClick={() => void installFromMenu(install.action)}
    >
      <SmartphoneIcon className="size-3.5" /> Get the app
    </button>
  )
}

/** /login/verify#token=… — the emailed link. The token sits in the fragment, so link scanners that prefetch URLs
 * can't use it up and it never reaches a server log. The page names the account the link is for and waits for the
 * user to press Continue, so a link someone else sent can't quietly sign this browser in to their account (security
 * audit F-07). Continue hands the token to Better Auth as a same-origin navigation. */
type LinkState =
  | { step: "loading" }
  | { step: "ready"; email: string; current: string | null }
  | { step: "invalid" }
  | { step: "going" }

export function VerifyLinkPage() {
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get("token"))
  const [state, setState] = useState<LinkState>({ step: "loading" })

  useEffect(() => {
    history.replaceState(null, "", "/login/verify")
    if (!token) {
      window.location.replace("/login?error=link")
      return
    }
    let live = true
    // /api/me straight through fetch: a 401 here only means nobody is signed in on this browser.
    const current = fetch("/api/me", appFetchInit()).then(
      (r) => (r.ok ? r.json().then((m: { user?: { email?: string } }) => m.user?.email ?? null) : null),
      () => null,
    )
    auth
      .linkInfo(token)
      .then(
        async ({ email }) => live && setState({ step: "ready", email, current: await current }),
        () => live && setState({ step: "invalid" }),
      )
    return () => {
      live = false
    }
  }, [token])

  function proceed() {
    if (!token) return
    setState({ step: "going" })
    const q = new URLSearchParams({ token, callbackURL: "/", errorCallbackURL: "/login?error=link" })
    window.location.replace(`/api/auth/magic-link/verify?${q}`)
  }

  if (state.step === "invalid") {
    return (
      <Shell>
        <h1 className="text-xl font-semibold tracking-tight">This link doesn't work</h1>
        <p className="mt-2 text-sm text-muted-foreground">{DEFAULT_LINK_ERROR}</p>
        <Button size="lg" className="mt-6 h-11 w-full" onClick={() => window.location.replace("/login")}>
          Go to sign in
        </Button>
      </Shell>
    )
  }

  if (state.step === "ready") {
    return (
      <Shell>
        <div className="mx-auto mb-5 grid size-12 place-items-center rounded-2xl bg-surface-2 ring-1 ring-border">
          <MailIcon className="size-5 text-primary" />
        </div>
        <h1 className="text-center text-xl font-semibold tracking-tight">Continue signing in?</h1>
        <p className="mt-2 text-center text-sm text-muted-foreground">
          This link signs you in as <span className="font-medium text-foreground">{state.email}</span>.
        </p>
        {state.current && (
          <p className="mt-4 rounded-xl bg-surface-2 p-3 text-sm ring-1 ring-border" role="status">
            You're signed in as <span className="font-medium">{state.current}</span> on this browser. Continue only if the
            link is for an account you own.
          </p>
        )}
        <p className="mt-4 text-xs text-muted-foreground">Didn't ask for this email? Don't continue: close this page.</p>
        <Button size="lg" className="mt-6 h-11 w-full" onClick={proceed}>
          Continue
        </Button>
        <button
          className="mx-auto mt-3 flex min-h-11 items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
          onClick={() => window.location.replace("/")}
        >
          Cancel
        </button>
      </Shell>
    )
  }

  return (
    <Shell>
      <p className="flex items-center justify-center gap-2 py-6 text-muted-foreground">
        <Loader2Icon className="size-4 animate-spin" /> {state.step === "going" ? "Signing you in…" : "Checking your link…"}
      </p>
    </Shell>
  )
}
