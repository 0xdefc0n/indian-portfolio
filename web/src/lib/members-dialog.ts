// The Members popup (plan §13 item 6): opened from the avatar menu, Settings or the failed-upload toast, on whatever
// signed-in page is showing. root.tsx mounts it once; pages that show portfolio data listen for changes made in it.
import { useSyncExternalStore } from "react"

type State = { open: boolean; add: boolean }

let state: State = { open: false, add: false }
const listeners = new Set<() => void>()
const changeListeners = new Set<() => void>()

const set = (next: State) => {
  state = next
  for (const l of listeners) l()
}

/** `add`: open Add asset on the statement upload too ("Try again" after a failed upload). */
export const openMembers = (opts?: { add?: boolean }) => set({ open: true, add: !!opts?.add })
export const closeMembers = () => set({ open: false, add: false })

export function useMembersDialog(): State {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => state,
    () => state,
  )
}

/** Called by the popup after a rename, delete, merge or upload, so the page behind it can reload. */
export const membersChanged = () => {
  for (const l of changeListeners) l()
}
export const onMembersChanged = (fn: () => void) => (changeListeners.add(fn), () => void changeListeners.delete(fn))
