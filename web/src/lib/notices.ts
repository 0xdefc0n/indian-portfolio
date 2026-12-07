// Dashboard notices (components/notices.tsx draws them): their shape, the ones built outside App.tsx, and the ones
// someone closed, kept on this device in localStorage. A key names the notice and what it is about, e.g.
// "navs:2026-12-06", so a closed notice comes back only when that changes. Keys hold dates, counts, short hashes and
// job ids only: never names, amounts or anything from a statement.
import { useCallback, useEffect, useState } from "react"

import { api, type Job, type Member } from "@/lib/api"
import { day } from "@/lib/format"

export type Notice = {
  /** Also what's remembered once it's closed: see above. */
  key: string
  tone: "progress" | "info" | "action" | "error"
  title: string
  detail?: React.ReactNode
  action?: { label: string; onClick: () => void }
}

const KEY = "pf.noticesClosed"
const MAX = 40 // the most recent keys; older ones are long gone from the dashboard

function read(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]")
    return Array.isArray(v) ? v.filter((k): k is string => typeof k === "string") : []
  } catch {
    return []
  }
}

function write(keys: string[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(keys.slice(-MAX)))
  } catch {
    // storage full or blocked: the notice just comes back next time
  }
}

/** `close` remembers a key; `reopen` forgets it, for a progress notice whose work has finished. */
export function useClosedNotices() {
  const [closed, setClosed] = useState(read)
  const close = useCallback((key: string) => {
    setClosed((c) => {
      const next = [...c.filter((k) => k !== key), key]
      write(next)
      return next
    })
  }, [])
  const reopen = useCallback((key: string) => {
    setClosed((c) => {
      if (!c.includes(key)) return c
      const next = c.filter((k) => k !== key)
      write(next)
      return next
    })
  }, [])
  return { closed, close, reopen }
}

/** A short, stable hash for a key (djb2), so a key can follow a set of ids without storing them. */
export function shortHash(parts: string[]): string {
  let h = 5381
  for (const ch of [...parts].sort().join("|")) h = ((h << 5) + h + ch.charCodeAt(0)) | 0
  return (h >>> 0).toString(36)
}

/**
 * M34 (plan §21.13 rule 4): shares in a broker holdings statement newer than the CDSL statement but not in it. CDSL's
 * quantities win, so they aren't counted: a newer CDSL statement is asked for. A notice that comes back after
 * closing only for another statement date or count.
 */
export function brokerNotice(members: Iterable<Member>, onUpload: () => void): Notice | null {
  const notes = [...members].flatMap((m) => m.broker_notes ?? [])
  if (!notes.length) return null
  const names = notes.slice(0, 3).map((n) => n.name).join(", ") + (notes.length > 3 ? ` and ${notes.length - 3} more` : "")
  const one = notes.length === 1
  return {
    key: `broker:${notes[0]!.as_of}:${notes.length}`,
    tone: "action",
    title: "Upload a newer CDSL statement",
    detail: `${one ? "1 share" : `${notes.length} shares`} in your ${notes[0]!.broker} holdings statement of ${day(notes[0]!.as_of)} ${one ? "isn't" : "aren't"} in your CDSL statement yet (${names}), so ${one ? "it isn't" : "they aren't"} counted.`,
    action: { label: "Upload", onClick: onUpload },
  }
}

const SEEN_KEY = "pf.failedJobsSeen"

function readClosed(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(SEEN_KEY) ?? "[]")
    return Array.isArray(v) ? v.filter((id): id is string => typeof id === "string") : []
  } catch {
    return []
  }
}

function writeClosed(ids: string[]) {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(ids))
  } catch {
    // storage blocked: the notice comes back next visit
  }
}

/**
 * Queued uploads that failed (plan §13 item 5), as dashboard notices: each stays until it is closed, with "Try
 * again". Closed job ids (ids only) are kept in localStorage, pruned to the jobs the server still lists. Ids saved by the old one-time toast count as closed.
 */
export function useFailedJobs() {
  const [failed, setFailed] = useState<Job[]>([])
  useEffect(() => {
    let stop = false
    api.jobs().then(
      (jobs) => {
        if (stop) return
        const closed = readClosed()
        setFailed(jobs.filter((j) => (j.status === "failed" || j.status === "expired") && !closed.includes(j.id)))
        writeClosed(closed.filter((id) => jobs.some((j) => j.id === id)))
      },
      () => undefined,
    )
    return () => {
      stop = true
    }
  }, [])
  const close = useCallback((id: string) => {
    setFailed((f) => f.filter((j) => j.id !== id))
    writeClosed([...readClosed().filter((x) => x !== id), id])
  }, [])
  return { failed, close }
}
