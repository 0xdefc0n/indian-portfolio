// /settings (plan §13 item 7). Devices: every signed-in session of this account, with QR-linked ones marked "New"
// (M13). Download my data and Delete account are the DPDP access and erasure rights (plan §12, M14).
import { ChevronRightIcon, DownloadIcon, Loader2Icon, LogOutIcon, QrCodeIcon, SmartphoneIcon, Trash2Icon } from "lucide-react"
import { useTheme } from "next-themes"
import { type FormEvent, useCallback, useEffect, useState } from "react"
import { toast } from "sonner"
import { Link } from "wouter"

import { PageShell } from "@/components/app-header"
import { PageTitle, Panel } from "@/components/panel"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Segmented } from "@/components/ui/segmented"
import { Skeleton } from "@/components/ui/skeleton"
import { track } from "@/lib/analytics"
import { api, ApiFailure, auth, type Device, type Me, SignedOut, type Usage, type UsageItem } from "@/lib/api"
import { openMembers } from "@/lib/members-dialog"
import { installFromMenu, useInstall } from "@/lib/pwa"

const CONFIRM_WORD = "DELETE"

/** Typed confirmation (plan §13 item 7). The server also wants a sign-in from the last 10 minutes. */
function DeleteAccountDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const [typed, setTyped] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reauth, setReauth] = useState(false)

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (typed.trim() !== CONFIRM_WORD) return
    setBusy(true)
    setError(null)
    try {
      await api.deleteAccount()
      track("account_deleted")
      window.location.assign("/login?deleted=1")
    } catch (err) {
      if (err instanceof SignedOut) return
      if (err instanceof ApiFailure && err.code === "reauth_required") setReauth(true)
      setError((err as Error).message)
      setBusy(false)
    }
  }

  async function signInAgain() {
    setBusy(true)
    try {
      await auth.signOut()
    } finally {
      window.location.assign(`/login?next=${encodeURIComponent("/settings?delete=1")}`)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Delete your account?</DialogTitle>
          <DialogDescription>
            This deletes every family member, statement and SIP change, and your dashboard, straight away. It can't be
            undone. Download your data first if you want a copy.
          </DialogDescription>
        </DialogHeader>
        {reauth ? (
          <div className="grid gap-4">
            <p className="text-sm">For your safety, deleting needs a sign-in with Google or email from the last 10 minutes. A QR log-in doesn't count. Sign in again, then come back here.</p>
            <DialogFooter>
              <Button type="button" variant="outline" className="h-11" disabled={busy} onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button type="button" className="h-11" disabled={busy} onClick={signInAgain}>
                {busy && <Loader2Icon className="animate-spin" />}
                Sign in again
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <form onSubmit={submit} className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="confirm-delete">Type {CONFIRM_WORD} to confirm</Label>
              <Input
                id="confirm-delete"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                className="h-11"
              />
            </div>
            {error && <p className="text-sm text-loss" role="alert">{error}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" className="h-11" disabled={busy} onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button type="submit" variant="destructive" className="h-11" disabled={busy || typed.trim() !== CONFIRM_WORD}>
                {busy && <Loader2Icon className="animate-spin" />}
                Delete account
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-0.5 py-2.5 sm:grid-cols-[10rem_1fr] sm:gap-4">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 truncate text-sm font-medium">{children}</dd>
    </div>
  )
}

const when = (ms: number | null) => {
  if (ms === null) return "unknown"
  const mins = Math.round((Date.now() - ms) / 60_000)
  if (mins < 2) return "just now"
  if (mins < 60) return `${mins} min ago`
  if (mins < 48 * 60) return `${Math.round(mins / 60)} h ago`
  return new Date(ms).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
}

/** Settings → Devices (plan §7.4): sign out one device or all others, and link a new one by QR. */
function DevicesPanel() {
  const [devices, setDevices] = useState<Device[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null) // a device id, or "others"

  const load = useCallback(() => {
    api.devices().then(setDevices, (e: Error) => !(e instanceof SignedOut) && setError(e.message))
  }, [])
  useEffect(load, [load])
  // From the "New device linked" toast: /settings#devices
  useEffect(() => {
    if (devices && window.location.hash === "#devices") document.getElementById("devices")?.scrollIntoView({ block: "start" })
  }, [devices])

  async function run(key: string, action: () => Promise<unknown>, done: string) {
    setBusy(key)
    try {
      await action()
      toast.success(done)
      load()
    } catch (e) {
      if (!(e instanceof SignedOut)) toast.error((e as Error).message)
    } finally {
      setBusy(null)
    }
  }

  const others = devices?.filter((d) => !d.current).length ?? 0
  return (
    <Panel title={<span id="devices">Devices</span>}>
      <p className="text-sm text-muted-foreground">Where your account is signed in. Signing a device out takes effect within 5 minutes.</p>
      {error ? (
        <p className="mt-4 text-sm text-loss" role="alert">Couldn't load your devices: {error}</p>
      ) : !devices ? (
        <div className="mt-4 grid gap-2"><Skeleton className="h-14 rounded-xl" /><Skeleton className="h-14 rounded-xl" /></div>
      ) : (
        <ul className="mt-2 divide-y divide-border">
          {devices.map((d) => (
            <li key={d.id} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                  <span className="truncate">{d.label}</span>
                  {d.current && <Badge variant="secondary">This device</Badge>}
                  {d.new && <Badge>New</Badge>}
                </p>
                <p className="text-sm text-muted-foreground">
                  {[d.city ?? d.country, d.current ? "active now" : `active ${when(d.last_active_at)}`].filter(Boolean).join(" · ")}
                </p>
              </div>
              {!d.current && (
                <Button
                  variant="outline"
                  className="h-11 shrink-0"
                  disabled={busy !== null}
                  onClick={() => run(d.id, () => api.signOutDevice(d.id), `${d.label} was signed out.`)}
                >
                  {busy === d.id && <Loader2Icon className="animate-spin" />}
                  Sign out
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
        <Button variant="outline" className="h-11" asChild>
          <Link href="/link"><QrCodeIcon /> Link a device</Link>
        </Button>
        {others > 0 && (
          <Button
            variant="outline"
            className="h-11"
            disabled={busy !== null}
            onClick={() => run("others", api.signOutOtherDevices, "Every other device was signed out.")}
          >
            {busy === "others" ? <Loader2Icon className="animate-spin" /> : <LogOutIcon />}
            Sign out all other devices
          </Button>
        )}
      </div>
    </Panel>
  )
}

/** Settings → Fair use (plan §11, M16): the limits, and how much of each this account has used. */
function UsagePanel() {
  const [usage, setUsage] = useState<Usage | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    api.usage().then(setUsage, (e: Error) => !(e instanceof SignedOut) && setError(e.message))
  }, [])
  const of = ({ used, limit }: UsageItem) => (
    <span className={used >= limit ? "text-loss" : undefined}>
      <span className="font-mono">{used}</span> of <span className="font-mono">{limit}</span>
    </span>
  )
  return (
    <Panel title="Fair use">
      <p className="text-sm text-muted-foreground">PocketFolio is free. These limits keep it quick for everyone.</p>
      {error ? (
        <p className="mt-4 text-sm text-loss" role="alert">Couldn't load your usage: {error}</p>
      ) : !usage ? (
        <div className="mt-4 grid gap-2"><Skeleton className="h-5 w-2/3" /><Skeleton className="h-5 w-1/2" /><Skeleton className="h-5 w-3/5" /></div>
      ) : (
        <>
          <dl className="mt-2 divide-y divide-border">
            <Row label="Uploads today">{of(usage.uploads_today)}</Row>
            <Row label="Uploads this month">{of(usage.uploads_month)}</Row>
            <Row label="Family members">{of(usage.members)}</Row>
            <Row label="Assets added by hand">{of(usage.manual_assets)}</Row>
            <Row label="Data downloads today">{of(usage.exports_today)}</Row>
          </dl>
          <p className="mt-3 text-sm text-muted-foreground">
            A file can be up to {usage.upload_mb} MB. For each member we keep the latest {usage.statements_per_member} statements
            of each kind.
          </p>
        </>
      )}
    </Panel>
  )
}

type ThemeChoice = "dark" | "light" | "system"

export function SettingsPage({ me }: { me: Me }) {
  const { theme, setTheme } = useTheme()
  // ?delete=1: back from the re-sign-in the delete dialog asked for
  const [deleting, setDeleting] = useState(() => new URLSearchParams(window.location.search).get("delete") === "1")
  const [exporting, setExporting] = useState(false)
  const install = useInstall()

  async function downloadData() {
    setExporting(true)
    try {
      await api.downloadMyData()
      track("data_exported")
      toast.success("Your data is downloading.")
    } catch (e) {
      if (!(e instanceof SignedOut)) toast.error((e as Error).message)
    } finally {
      setExporting(false)
    }
  }

  async function signOut() {
    try {
      await auth.signOut()
      window.location.assign("/login")
    } catch {
      toast.error("Couldn't sign out. Try again.")
    }
  }

  return (
    <PageShell me={me}>
      <PageTitle title="Settings" />
      <div className="grid max-w-3xl gap-4">
        <Panel title="Account">
          <dl className="divide-y divide-border">
            {me.user.name && <Row label="Name">{me.user.name}</Row>}
            <Row label="Email">{me.user.email}</Row>
          </dl>
          <Button variant="outline" className="mt-4 h-11" onClick={signOut}><LogOutIcon /> Sign out</Button>
        </Panel>

        <DevicesPanel />

        <Panel title="Install app">
          {install.action === "installed" ? (
            <p className="text-sm text-muted-foreground">PocketFolio is installed on this device. Open it from your home screen, Dock or Start menu.</p>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">Quick access from your home screen or desktop.</p>
              <Button variant="outline" className="mt-4 h-11" onClick={() => void installFromMenu(install.action)}>
                <SmartphoneIcon /> Install app
              </Button>
            </>
          )}
        </Panel>

        <Panel title="Family members">
          <button
            type="button"
            onClick={() => openMembers()}
            className="-mx-2 flex min-h-11 w-[calc(100%+1rem)] items-center justify-between gap-3 rounded-lg px-2 text-left text-sm transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
          >
            <span>
              <span className="font-medium">Manage members</span>
              <span className="block text-muted-foreground">Rename people or remove them and their statements.</span>
            </span>
            <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
          </button>
        </Panel>

        <UsagePanel />

        <Panel title="Your data">
          <p className="text-sm text-muted-foreground">
            A file with everything PocketFolio holds about you and your family, decrypted: members, PANs, every statement's
            data and your SIP changes. Keep it somewhere safe.
          </p>
          <Button variant="outline" className="mt-4 h-11" onClick={downloadData} disabled={exporting}>
            {exporting ? <Loader2Icon className="animate-spin" /> : <DownloadIcon />}
            Download my data
          </Button>
          <p className="mt-3 text-sm text-muted-foreground">
            How we use it: <Link href="/privacy" className="text-primary underline-offset-4 hover:underline">Privacy policy</Link>.
          </p>
        </Panel>

        <Panel title="Delete account">
          <p className="text-sm text-muted-foreground">
            Erases your account and everything in it at once, for good, and withdraws your consent.
          </p>
          <Button variant="destructive" className="mt-4 h-11" onClick={() => setDeleting(true)}>
            <Trash2Icon /> Delete account
          </Button>
          <DeleteAccountDialog open={deleting} onOpenChange={setDeleting} />
        </Panel>

        <Panel title="Appearance">
          <Segmented<ThemeChoice>
            kind="radio"
            label="Theme"
            value={(theme as ThemeChoice | undefined) ?? "dark"}
            onChange={setTheme}
            options={[{ id: "dark", label: "Dark" }, { id: "light", label: "Light" }, { id: "system", label: "System" }]}
          />
        </Panel>
      </div>
    </PageShell>
  )
}
