// "Have the email? Forward it to us": the household's own forwarding address (§20.1). Mail sent there from any inbox
// is added automatically, if it opens with a password we already have. While the panel is open it checks the inbox's
// status every few seconds: "Got your email, reading the statement…", then "Statement added, updating your
// dashboard…" (and the dialog closes once the dashboard is ready), or what went wrong.
import { CheckIcon, ChevronDownIcon, CopyIcon, Loader2Icon, MailCheckIcon, MailIcon } from "lucide-react"
import { useCallback, useEffect, useRef, useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { api, type InboxInfo, type InboxOutcome, waitForPortfolio } from "@/lib/api"
import { useStatementHelp } from "@/lib/statement-request"

const NOTE = "Forward the CAMS, KFintech or CDSL email to this address, from any inbox. We'll add it and let you know."
const POLL_MS = 5_000
/** Stop checking after this long with the panel open; reopening starts again. */
const POLL_FOR_MS = 30 * 60_000
/** An email older than this when the panel opens is old news: not shown. */
const RECENT_MS = 30 * 60_000

const OUTCOME: Record<InboxOutcome, string> = {
  added: "Statement added.",
  queued: "Got the statement. It'll show in a few minutes.",
  duplicate: "That statement was already added.",
  password: "Couldn't open it with the passwords we have. Upload the PDF here and type its password.",
  unreadable: "That wasn't a statement we can read. Forward the email from CAMS, KFintech or CDSL.",
  limit: "You've added a lot today. Forward it again tomorrow.",
  error: "Couldn't read it just now. Forward it again in a while.",
  no_pdf: "There was no statement PDF in that email.",
}
const isGood = (o: InboxOutcome) => o === "added" || o === "queued" || o === "duplicate"

type Last = InboxInfo["last"]

function Status({ last, updating }: { last: NonNullable<Last>; updating: boolean }) {
  if (last.state === "reading")
    return (
      <p className="flex items-center gap-2 text-sm">
        <Loader2Icon className="size-4 shrink-0 animate-spin text-muted-foreground" />
        Got your email. Reading the statement…
      </p>
    )
  const good = last.outcomes.length > 0 && last.outcomes.every(isGood)
  const lines = [...new Set(last.outcomes.map((o) => OUTCOME[o] ?? OUTCOME.error))]
  return (
    <div className="grid gap-1 text-sm" role="status">
      {lines.map((line) => (
        <p key={line} className={good ? "flex items-center gap-2" : "text-loss"}>
          {good && <MailCheckIcon className="size-4 shrink-0 text-gain" />}
          {line}
        </p>
      ))}
      {updating && (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2Icon className="size-3.5 animate-spin" />
          Updating your dashboard…
        </p>
      )}
    </div>
  )
}

export function ForwardEmail({ open: startOpen = false, title = "Have the email? Forward it to us", note = NOTE, onAdded }: {
  open?: boolean
  title?: string
  /** The line above the address. */
  note?: string
  /** A forwarded statement was added and the dashboard is ready (the upload dialog closes and reloads). */
  onAdded?: () => void
}) {
  const { config } = useStatementHelp()
  const [open, setOpen] = useState(startOpen)
  const [address, setAddress] = useState<string | null>(null)
  const [last, setLast] = useState<Last>(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [copied, setCopied] = useState(false)
  const [updating, setUpdating] = useState(false)
  const openedAt = useRef(0)
  const added = useRef(onAdded)
  useEffect(() => {
    added.current = onAdded
  })

  const show = useCallback((info: InboxInfo) => {
    setAddress(info.address)
    // Only news: an email that came after the panel opened, or shortly before.
    setLast(info.last && info.last.at >= openedAt.current - RECENT_MS ? info.last : null)
  }, [])

  const load = useCallback(async (fresh = false) => {
    setBusy(true)
    setFailed(false)
    try {
      show(await (fresh ? api.newInbox() : api.inbox()))
      if (fresh) toast.success("New address ready. The old one no longer works.")
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }, [show])

  // The address, once the panel is open and the inbox is set up here; then the status every few seconds.
  const wanted = open && !!config?.statements_inbox
  useEffect(() => {
    if (!wanted) return
    openedAt.current = Date.now()
    const first = setTimeout(() => void load(), 0)
    const timer = setInterval(() => {
      if (document.hidden || Date.now() - openedAt.current > POLL_FOR_MS) return
      api.inbox().then(show, () => undefined)
    }, POLL_MS)
    return () => {
      clearTimeout(first)
      clearInterval(timer)
    }
  }, [wanted, load, show])

  // A new email added a statement: wait for the dashboard, then hand over (once per email).
  const handled = useRef(0)
  useEffect(() => {
    if (!last || last.state !== "done" || last.at < openedAt.current || handled.current === last.at) return
    if (!last.outcomes.some((o) => o === "added")) return
    handled.current = last.at
    const ctl = new AbortController()
    const t = setTimeout(() => {
      setUpdating(true)
      const finish = () => {
        if (ctl.signal.aborted) return
        setUpdating(false)
        toast.success("Statement added from your email")
        added.current?.()
      }
      // At least a moment on screen, so "Statement added" is seen before the dialog closes.
      const shown = new Promise((ok) => setTimeout(ok, 1500))
      Promise.all([waitForPortfolio({ maxMs: 60_000, signal: ctl.signal }), shown]).then(finish, finish)
    }, 0)
    return () => {
      clearTimeout(t)
      ctl.abort()
    }
  }, [last])

  if (!config?.statements_inbox) return null

  if (!open)
    return (
      <Button type="button" variant="ghost" className="-mx-3 h-auto min-h-11 justify-start whitespace-normal px-3 py-2 text-left text-muted-foreground" onClick={() => setOpen(true)}>
        <MailIcon />
        <span className="min-w-0 flex-1">{title}</span>
        <ChevronDownIcon />
      </Button>
    )

  return (
    <div className="grid gap-2 rounded-lg bg-muted px-3 py-3">
      <p className="text-xs text-muted-foreground">{note}</p>
      {address ? (
        <div className="flex items-center justify-between gap-2">
          <code className="min-w-0 break-all text-[13px] font-semibold">{address}</code>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              navigator.clipboard.writeText(address)
              setCopied(true)
              setTimeout(() => setCopied(false), 1500)
            }}
          >
            {copied ? <CheckIcon /> : <CopyIcon />}
            {copied ? "Copied" : "Copy"}
          </Button>
        </div>
      ) : failed ? (
        <Button type="button" variant="outline" size="sm" onClick={() => void load()}>Try again</Button>
      ) : (
        <Loader2Icon className="size-4 animate-spin text-muted-foreground" />
      )}
      {last ? <Status last={last} updating={updating} /> : address && <p className="text-xs text-muted-foreground">Waiting for your email…</p>}
      {address && (
        <button type="button" className="justify-self-start text-xs text-muted-foreground underline-offset-4 hover:underline" disabled={busy}
          onClick={() => void load(true)}>
          Get a new address
        </button>
      )}
    </div>
  )
}
