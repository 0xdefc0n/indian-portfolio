import { createRoot, hydrateRoot } from "react-dom/client"

import { startAnalytics } from "@/lib/analytics"
import { api } from "@/lib/api"
import { startInstallListeners } from "@/lib/install"
import { Root } from "@/root"
import "./index.css"

// Before the first render: Chromium can fire beforeinstallprompt right after load (plan §13A.3).
startInstallListeners(() => api.metric("app_installed"))

// A public page prerendered at build time (plan §21.2) arrives with its HTML in #root: hydrate it, so the text that
// is already on screen stays put. The app shell (index.html, also what the service worker serves offline) is empty.
const el = document.getElementById("root")!
if (el.hasChildNodes()) hydrateRoot(el, <Root />)
else createRoot(el).render(<Root />)

// Product analytics, loaded once the page is idle (lib/analytics.ts).
startAnalytics()
