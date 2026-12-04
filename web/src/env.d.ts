// Build-time settings read through import.meta.env (Vite only exposes VITE_* names to the page).
interface ImportMetaEnv {
  /** PostHog project key (public, starts phc_). Set only by the production build; without it analytics is off. */
  readonly VITE_POSTHOG_KEY?: string
}
