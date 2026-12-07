// The KFintech request form's helpers (D9 revised): the period presets and the config + email it shows.
import { useEffect, useState } from "react"

import { type AppConfig, api } from "@/lib/api"
import { loadMe } from "@/lib/me"

export type Period = "all" | "this_fy" | "last_fy" | "custom"

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
/** Today, or `d`, as "2026-12-07" in local time. */
export const isoDay = (d = new Date()) => iso(d)

/** The dates for a period. "All time" starts in 1970, so the statement has every transaction. */
export function periodDates(p: Exclude<Period, "custom">, now = new Date()): { from: string; to: string } {
  const fyStart = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1 // the Indian FY starts on 1 April
  if (p === "this_fy") return { from: `${fyStart}-04-01`, to: iso(now) }
  if (p === "last_fy") return { from: `${fyStart - 1}-04-01`, to: `${fyStart}-03-31` }
  return { from: "1970-01-01", to: iso(now) }
}

/** The app config and the signed-in email, for the request form and the "forward it to" line. */
export function useStatementHelp() {
  const [config, setConfig] = useState<AppConfig | null>(null)
  const [email, setEmail] = useState<string | null>(null)
  useEffect(() => {
    api.config().then(setConfig, () => setConfig(null))
    loadMe().then((m) => setEmail(m.user.email), () => setEmail(null))
  }, [])
  return { config, email }
}
