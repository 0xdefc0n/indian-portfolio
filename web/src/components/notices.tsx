// Dashboard notices (owner, 2026-12-07): ongoing messages such as "Updating to today's NAV…", NAVs still coming in, a
// newer CDSL statement needed or an upload that failed, as glass cards above the page content. Each one can be closed,
// and opens and closes smoothly (.notice in index.css). What is closed is remembered in lib/notices.ts. On a phone a
// card is two lines (the title, then "More info"); the full text and the action open in a dialog.
import { ChevronDownIcon, ChevronRightIcon, InfoIcon, Loader2Icon, TriangleAlertIcon, UploadIcon, XIcon } from "lucide-react"
import { useEffect, useRef, useState } from "react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"

import type { Notice } from "@/lib/notices"

const ICON: Record<Notice["tone"], React.ReactNode> = {
  progress: <Loader2Icon className="size-4 animate-spin text-primary" />,
  info: <InfoIcon className="size-4 text-muted-foreground" />,
  action: <UploadIcon className="size-4 text-primary" />,
  error: <TriangleAlertIcon className="size-4 text-loss" />,
}

const LEAVE_MS = 450 // .expander's height ease
const SHOWN = 2 // the rest wait behind "N more notices", so the dashboard stays in view on a phone

/**
 * The open notices, most urgent first. A new one opens (height, fade and a small slide); a closed or finished one
 * closes the same way and is then removed, so the page below moves smoothly instead of jumping. Past the first two,
 * "N more notices" opens the rest the same way.
 */
export function NoticeStack({ notices, onClose }: { notices: Notice[]; onClose: (key: string) => void }) {
  const [items, setItems] = useState<{ key: string; last: Notice; open: boolean }[]>([])
  const keys = notices.map((n) => n.key).join("\n")
  // When the set of notices changes, merge it in while rendering (React's "adjusting state when a prop changes"): new
  // ones start closed, and one that's going stays in its place, closed, until it's removed below.
  const [seenKeys, setSeenKeys] = useState<string | null>(null)
  if (keys !== seenKeys) {
    setSeenKeys(keys)
    const live = new Set(keys ? keys.split("\n") : [])
    const next = notices.map((n) => ({ key: n.key, last: n, open: items.find((p) => p.key === n.key)?.open ?? false }))
    items.forEach((p, i) => {
      if (!live.has(p.key)) next.splice(Math.min(i, next.length), 0, { ...p, open: false })
    })
    setItems(next)
  }
  useEffect(() => {
    const live = new Set(keys ? keys.split("\n") : [])
    // open the new ones on the next frame, so they animate from closed; remove the closed ones once they've closed
    let raf = requestAnimationFrame(() => {
      raf = requestAnimationFrame(() => setItems((cur) => cur.map((it) => (live.has(it.key) ? { ...it, open: true } : it))))
    })
    const done = setTimeout(() => setItems((cur) => cur.filter((it) => live.has(it.key))), LEAVE_MS)
    return () => {
      cancelAnimationFrame(raf)
      clearTimeout(done)
    }
  }, [keys])

  const [all, setAll] = useState(false)
  if (!items.length) return null
  const more = notices.length - SHOWN
  return (
    <div aria-live="polite">
      {items.map(({ key, last, open }) => {
        const n = notices.find((x) => x.key === key) ?? last
        const place = notices.findIndex((x) => x.key === key)
        const shown = open && (all || place < SHOWN)
        return (
          <div key={key} className="notice expander" data-open={shown} inert={!shown}>
            <div>
              <div className="pb-4 lg:pb-5">
                <NoticeCard n={n} onClose={() => onClose(key)} />
              </div>
            </div>
          </div>
        )
      })}
      <div className="notice expander" data-open={more > 0} inert={more <= 0}>
        <div>
          <button
            className="-mt-2 mb-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline lg:-mt-3"
            aria-expanded={all}
            onClick={() => setAll((a) => !a)}
          >
            {all ? "Show fewer" : `${more} more notice${more === 1 ? "" : "s"}`}
            <ChevronDownIcon className={`size-4 transition-transform duration-300 ${all ? "rotate-180" : ""}`} />
          </button>
        </div>
      </div>
    </div>
  )
}

function NoticeCard({ n, onClose }: { n: Notice; onClose: () => void }) {
  const [info, setInfo] = useState(false)
  // The action runs once the dialog has closed, so a dialog it opens (Members) doesn't fight this one for focus.
  const pending = useRef<(() => void) | null>(null)
  const more = !!(n.detail || n.action)
  const icon = (size: string) => <span className={`grid ${size} shrink-0 place-items-center rounded-xl bg-surface-2 ring-1 ring-border`}>{ICON[n.tone]}</span>
  return (
    <div className="glass flex items-center gap-3 rounded-[20px] py-1 pr-1 pl-3 sm:gap-3.5" role={n.tone === "error" ? "alert" : "status"}>
      {icon("size-8")}
      {/* phone: the title on one line, then "More info" (the whole text is the button) */}
      {more ? (
        <button className="min-w-0 flex-1 py-2 text-left outline-none focus-visible:underline sm:hidden" onClick={() => setInfo(true)}>
          <span className="block truncate text-sm font-medium">{n.title}</span>
          <span className="mt-0.5 inline-flex items-center gap-0.5 text-[13px] font-medium text-primary">
            More info<ChevronRightIcon className="size-3.5" />
          </span>
        </button>
      ) : (
        <p className="line-clamp-2 min-w-0 flex-1 py-2 text-sm font-medium sm:hidden">{n.title}</p>
      )}
      {/* wider: one line, the title then the detail, and the action beside it */}
      <p className="hidden min-w-0 flex-1 py-2 text-sm sm:block">
        <span className="font-medium">{n.title}</span>
        {n.detail && <span className="ml-1.5 text-muted-foreground">{n.detail}</span>}
      </p>
      {n.action && (
        <button className="hidden min-h-11 shrink-0 items-center px-2 text-sm font-medium text-primary underline-offset-4 hover:underline sm:inline-flex" onClick={n.action.onClick}>
          {n.action.label}
        </button>
      )}
      <button
        className="grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
        aria-label={`Close: ${n.title}`}
        onClick={onClose}
      >
        <XIcon className="size-4" />
      </button>
      {more && (
        <Dialog open={info} onOpenChange={setInfo}>
          <DialogContent
            className="sm:max-w-md"
            onCloseAutoFocus={(e) => {
              const run = pending.current
              pending.current = null
              if (run) {
                e.preventDefault()
                run()
              }
            }}
          >
            <DialogHeader className="flex-row items-center gap-3 pr-8">
              {icon("size-9")}
              <DialogTitle>{n.title}</DialogTitle>
            </DialogHeader>
            {n.detail && <DialogDescription>{n.detail}</DialogDescription>}
            <DialogFooter>
              <Button type="button" variant="outline" className="h-11" onClick={() => setInfo(false)}>Close</Button>
              {n.action && (
                <Button
                  type="button"
                  className="h-11"
                  onClick={() => {
                    pending.current = n.action!.onClick
                    setInfo(false)
                  }}
                >
                  {n.action.label}
                </Button>
              )}
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}
