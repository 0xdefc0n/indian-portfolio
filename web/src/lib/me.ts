// /api/me, loaded once per page load and shared by every signed-in route (root.tsx). The public header reads
// `signedInThisLoad` to offer "Your portfolio" instead of "Sign in" once the app has seen the session.
import { api, type Me } from "@/lib/api"

let mePromise: Promise<Me> | null = null
let seen = false

export function loadMe() {
  mePromise ??= api.me().then(
    (m) => ((seen = true), m),
    (e) => {
      mePromise = null
      throw e
    },
  )
  return mePromise
}

/** After accepting the privacy notice: the next load fetches /api/me again. */
export function forgetMe() {
  mePromise = null
}

/** True once /api/me succeeded in this page load. Always false in the prerender and on a page's first paint. */
export const signedInThisLoad = () => seen
