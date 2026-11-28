// Stands in for `virtual:pwa-register/react` in the build-time prerender (vite.config.ts): there's no service worker
// in Node, and the UpdatePrompt it feeds renders nothing until the browser finds a new version.
import { useState } from "react"

export function useRegisterSW(_options?: unknown) {
  const needRefresh = useState(false)
  const offlineReady = useState(false)
  return { needRefresh, offlineReady, updateServiceWorker: async (_reload?: boolean) => undefined }
}
