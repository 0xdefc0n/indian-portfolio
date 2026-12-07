import { CheckIcon, CopyIcon, ExternalLinkIcon, Loader2Icon, MailCheckIcon, RefreshCwIcon } from "lucide-react"
import { type FormEvent, useCallback, useEffect, useRef, useState } from "react"

import { ForwardEmail } from "@/components/forward-email"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Segmented } from "@/components/ui/segmented"
import { track } from "@/lib/analytics"
import { api, ApiFailure, type KfintechCaptcha, type StatementRequest, type StatementRequestResult } from "@/lib/api"
import { day } from "@/lib/format"
import { isoDay, type Period, periodDates, useStatementHelp } from "@/lib/statement-request"

/** Codes after which a new CAPTCHA is needed (KFintech clears its answer after every try). */
const NEW_CAPTCHA = new Set(["captcha_wrong", "captcha_expired", "no_investments", "kfintech_refused"])
/** Codes where KFintech's own page is the way forward. */
const OFFER_MANUAL = new Set(["kfintech_unavailable", "kfintech_refused", "kfintech_limit", "kfintech_busy"])
const LINK = "-my-2 inline-flex items-center gap-1 py-2 text-primary underline-offset-4 hover:underline"

const PERIODS: { id: Period; label: string }[] = [
  { id: "all", label: "All time" },
  { id: "this_fy", label: "This FY" },
  { id: "last_fy", label: "Last FY" },
  { id: "custom", label: "Custom" },
]

function PasswordLine({ password }: { password: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg bg-muted px-3 py-2">
      <div className="min-w-0">
        <div className="text-xs text-muted-foreground">PDF password</div>
        <code className="text-sm font-semibold tracking-wide">{password}</code>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => {
          navigator.clipboard.writeText(password)
          setCopied(true)
          setTimeout(() => setCopied(false), 1500)
        }}
      >
        {copied ? <CheckIcon /> : <CopyIcon />}
        {copied ? "Copied" : "Copy"}
      </Button>
    </div>
  )
}

/** KFintech's CAPTCHA picture, with a way to get another. The user reads it; we never solve it. */
function Captcha({ captcha, loading, onRefresh }: { captcha: KfintechCaptcha | null; loading: boolean; onRefresh: () => void }) {
  return (
    <div className="grid gap-2">
      <Label htmlFor="r-captcha">Type the characters</Label>
      <div className="flex items-center gap-3">
        <div className="flex h-[50px] w-[150px] shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white">
          {captcha && !loading ? (
            <img src={captcha.image} alt="KFintech security check" width={150} height={50} />
          ) : (
            <Loader2Icon className="size-4 animate-spin text-muted-foreground" />
          )}
        </div>
        <Button type="button" variant="ghost" size="sm" onClick={onRefresh} disabled={loading}>
          <RefreshCwIcon />
          New one
        </Button>
      </div>
      <Input id="r-captcha" name="captcha" maxLength={6} autoComplete="off" autoCapitalize="off" spellCheck={false} className="h-11" />
    </div>
  )
}

/** The message for an error; a "wait" says how many minutes (KFintech takes 5 to 10 to email a statement). */
function problemOf(err: unknown): Problem {
  const code = err instanceof ApiFailure ? err.code : null
  const message = (err as Error).message
  if (code === "kfintech_wait" && err instanceof ApiFailure) {
    const min = Math.max(1, Math.ceil(Number(err.data.retry_after ?? 600) / 60))
    return { code, message: `${message} You can ask again in ${min} min.` }
  }
  return { code, message }
}

type Sent = StatementRequestResult & { email: string; from: string; to: string }
type Problem = { message: string; code: string | null }

/**
 * Ask KFintech to email the statement (every CAMS and KFintech fund). With the relay on, we fill in KFintech's form
 * and the user only types its CAPTCHA; otherwise, or if KFintech can't be reached, we give the steps for its page.
 * No PAN (optional on KFintech's form) and no password field: we make the password and keep it for the upload.
 */
export function RequestStatementForm({ onUpload, onAdded }: { onUpload: () => void; onAdded?: () => void }) {
  const { config, email: myEmail } = useStatementHelp()
  const auto = config ? config.features.kfintech_auto : null
  const [period, setPeriod] = useState<Period>("all")
  const [captcha, setCaptcha] = useState<KfintechCaptcha | null>(null)
  const [captchaLoading, setCaptchaLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<Problem | null>(null)
  const [result, setResult] = useState<Sent | null>(null)
  const formRef = useRef<HTMLFormElement>(null)

  const loadCaptcha = useCallback(async () => {
    setCaptchaLoading(true)
    const input = formRef.current?.elements.namedItem("captcha") as HTMLInputElement | null
    if (input) input.value = ""
    try {
      setCaptcha(await api.kfintechCaptcha())
    } catch (err) {
      setCaptcha(null)
      setProblem(problemOf(err))
    } finally {
      setCaptchaLoading(false)
    }
  }, [])

  // The first CAPTCHA, once the config says the relay is on.
  const asked = useRef(false)
  useEffect(() => {
    if (auto !== true || asked.current) return
    asked.current = true
    const t = setTimeout(() => void loadCaptcha(), 0)
    return () => clearTimeout(t)
  }, [auto, loadCaptcha])

  async function send(manual: boolean) {
    const form = formRef.current
    if (!form || !form.reportValidity()) return
    const f = new FormData(form)
    const dates = period === "custom" ? { from: String(f.get("from")), to: String(f.get("to")) } : periodDates(period)
    if (!manual && !String(f.get("captcha") ?? "").trim()) {
      setProblem({ message: "Type the characters in the picture.", code: "captcha_required" })
      return
    }
    const body: StatementRequest = {
      email: String(f.get("email")).trim(),
      from_date: dates.from,
      to_date: dates.to,
      ...(manual ? { manual: true } : { token: captcha?.token ?? "", captcha: String(f.get("captcha") ?? "") }),
    }
    setBusy(true)
    setProblem(null)
    try {
      const res = await api.requestStatement(body)
      track("statement_requested", { mode: res.mode })
      setResult({ ...res, email: body.email, from: body.from_date, to: body.to_date })
    } catch (err) {
      const code = err instanceof ApiFailure ? err.code : null
      setProblem(problemOf(err))
      if (!manual && code && NEW_CAPTCHA.has(code)) void loadCaptcha()
    } finally {
      setBusy(false)
    }
  }

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    void send(!auto)
  }

  if (result?.mode === "sent") {
    return (
      <div className="grid gap-4">
        <div className="flex gap-3">
          <MailCheckIcon className="mt-0.5 size-5 shrink-0 text-gain" />
          <div className="text-sm">
            <p className="font-medium">Request sent</p>
            <p className="mt-1 text-muted-foreground">KFintech will email it to {result.email} in a few minutes.</p>
          </div>
        </div>
        <ForwardEmail open onAdded={onAdded} note="When KFintech's email arrives, forward it to this address. We'll add the statement for you." />
        <PasswordLine password={result.password} />
        <Button type="button" variant="outline" className="h-11" onClick={onUpload}>Or upload the PDF</Button>
      </div>
    )
  }

  if (result?.mode === "manual") {
    return (
      <div className="grid gap-4 text-sm">
        <ol className="grid list-decimal gap-2 pl-5 marker:text-muted-foreground">
          <li>
            Open{" "}
            <a className={LINK} href={result.form_url} target="_blank" rel="noopener noreferrer">
              KFintech's page <ExternalLinkIcon className="size-3.5" />
            </a>
            . Pick <strong>Detailed</strong> and <strong>Specific period</strong>: {day(result.from)} to {day(result.to)}.
          </li>
          <li>Enter {result.email} and this password:</li>
        </ol>
        <PasswordLine password={result.password} />
        <p className="text-xs text-muted-foreground">
          Not working? Use{" "}
          <a className={LINK} href={result.cams_form_url} target="_blank" rel="noopener noreferrer">
            CAMS's page <ExternalLinkIcon className="size-3.5" />
          </a>{" "}
          with the same details.
        </p>
        <ForwardEmail open onAdded={onAdded} note="When the email arrives, forward it to this address. We'll add the statement for you." />
        <Button type="button" variant="outline" className="h-11" onClick={onUpload}>Or upload the PDF</Button>
      </div>
    )
  }

  return (
    <form ref={formRef} onSubmit={submit} className="grid gap-4">
      <div className="grid gap-2">
        <Label htmlFor="r-email">Email linked to your mutual funds</Label>
        <Input id="r-email" name="email" type="email" required maxLength={50} autoComplete="email" className="h-11"
          defaultValue={myEmail ?? ""} key={myEmail ?? ""} />
      </div>
      <div className="grid gap-2">
        <Label>Period</Label>
        <Segmented kind="radio" size="sm" label="Period" value={period} onChange={setPeriod} options={PERIODS} className="w-full [&>button]:flex-1" />
        {period === "custom" && (
          <div className="grid grid-cols-2 gap-3">
            <Input aria-label="From" name="from" type="date" required min="1970-01-01" max={isoDay()} defaultValue="2015-04-01" className="h-11" />
            <Input aria-label="To" name="to" type="date" required min="1970-01-01" max={isoDay()} defaultValue={isoDay()} className="h-11" />
          </div>
        )}
      </div>
      {auto && (captcha || captchaLoading || !problem) && <Captcha captcha={captcha} loading={captchaLoading} onRefresh={() => void loadCaptcha()} />}
      {problem && (
        <div className="grid gap-2" role="alert">
          <p className="text-sm text-loss">{problem.message}</p>
          {problem.code && OFFER_MANUAL.has(problem.code) && (
            <Button type="button" variant="outline" disabled={busy} onClick={() => void send(true)}>
              Do it on KFintech's page
            </Button>
          )}
        </div>
      )}
      <Button type="submit" className="h-11" disabled={busy || auto === null || (auto && !captcha)}>
        {busy && <Loader2Icon className="animate-spin" />}
        {busy ? "Sending…" : auto ? "Send request" : "Show me how"}
      </Button>
      <ForwardEmail open onAdded={onAdded} note="When KFintech's email arrives, forward it to this address. We'll add the statement for you." />
    </form>
  )
}
