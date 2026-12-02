// The queued upload's status line (plan §13 item 5, M16).
import type { Job } from "@/lib/api"

/** "less than a minute" / "about 3 min". */
function etaLabel(s: number | null) {
  if (s == null) return null
  if (s < 60) return "less than a minute"
  return `about ${Math.round(s / 60)} min`
}

export type QueueView = Pick<Job, "status" | "position" | "eta_s" | "eta_measured">

/**
 * "In queue · about 2 min · 14 ahead of you". The time only once the server has measured how fast the queue moves:
 * at the start of a burst new uploads can overtake queued ones, so a time would be a guess (owner, 2026-12-02, M16).
 */
export function queueLine(job: QueueView) {
  if (job.status === "parsing") return "Reading statement…"
  const ahead = Math.max(0, (job.position ?? 1) - 1)
  const eta = job.eta_measured ? etaLabel(job.eta_s) : null
  return ["In queue", eta, ahead ? `${ahead} ahead of you` : "next in line"].filter(Boolean).join(" · ")
}
