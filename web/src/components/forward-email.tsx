// "Already have the statement email?": the household's own forwarding address (§20.1). Mail sent there from any inbox
// is added automatically, if it opens with a password we already have; the account gets a short reply.
import { CheckIcon, ChevronDownIcon, CopyIcon, Loader2Icon, MailIcon } from "lucide-react"
import { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { api } from "@/lib/api"
import { useStatementHelp } from "@/lib/statement-request"

const NOTE = "Forward the CAMS, KFintech or CDSL email to this address, from any inbox. We'll add it and let you know."

export function ForwardEmail({ open: startOpen = false, title = "Have the email? Forward it to us", note = NOTE }: {
  open?: boolean
  title?: string
  /** The line above the address. */
  note?: string
}) {
  const { config } = useStatementHelp()
  const [open, setOpen] = useState(startOpen)
  const [address, setAddress] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [copied, setCopied] = useState(false)

  const load = useCallback(async (fresh = false) => {
    setBusy(true)
    setFailed(false)
    try {
      setAddress((await (fresh ? api.newInbox() : api.inbox())).address)
      if (fresh) toast.success("New address ready. The old one no longer works.")
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }, [])

  // The address, once the panel is open and the inbox is set up here.
  const wanted = open && !!config?.statements_inbox
  useEffect(() => {
    if (!wanted) return
    const t = setTimeout(() => void load(), 0)
    return () => clearTimeout(t)
  }, [wanted, load])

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
      <p className="text-xs text-muted-foreground">
        {note}
      </p>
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
      {address && (
        <button type="button" className="justify-self-start text-xs text-muted-foreground underline-offset-4 hover:underline" disabled={busy}
          onClick={() => void load(true)}>
          Get a new address
        </button>
      )}
    </div>
  )
}
