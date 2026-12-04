// Shared Hono types. (EMAIL_SINK_KEY is optional in the generated Env: production doesn't declare it.)
export type AppEnv = Env

// An optional secret: without it the stocks view is off (M11). Not in `secrets.required`, so a deploy never fails on it.
// Telegram (M16): alerts and incoming email go to the owner's group. Without the token nothing is sent there.
declare global {
  interface Env {
    BHARATSTOCK_API_KEY?: string
    RAPIDAPI_KEY?: string // mfforecast on RapidAPI, the last stocks fallback (optional)
    TELEGRAM_BOT_TOKEN?: string
    TELEGRAM_CHAT_ID?: string
    /** Incoming email (M16): a copy of every message goes here, an address verified in Email Routing. */
    SUPPORT_FORWARD_TO?: string
    /** Cloudflare Notifications webhook → Telegram (M16): the cf-webhook-auth secret. */
    NOTIFY_WEBHOOK_SECRET?: string
    /** The x-health-key for GET /api/health/deep (security audit F-04): at least 32 characters; unset → 404. */
    HEALTH_CHECK_KEY?: string
    /** PostHog Cloud region ("eu" or "us") for the analytics relay (lib/posthog-relay.ts); unset → /relay/* is 404. */
    POSTHOG_REGION?: string
  }
  namespace Cloudflare {
    interface Env {
      BHARATSTOCK_API_KEY?: string
      RAPIDAPI_KEY?: string // mfforecast on RapidAPI, the last stocks fallback (optional)
      TELEGRAM_BOT_TOKEN?: string
      TELEGRAM_CHAT_ID?: string
      SUPPORT_FORWARD_TO?: string
      NOTIFY_WEBHOOK_SECRET?: string
      HEALTH_CHECK_KEY?: string
      POSTHOG_REGION?: string
    }
  }
}

export type SessionUser = { id: string; name: string; email: string; image?: string | null }

export type AppBindings = {
  Bindings: AppEnv
  Variables: {
    user: SessionUser
    householdId: string
    sessionId: string
    /** ms; the account-deletion route needs a session younger than 10 minutes (plan §9.2). */
    sessionCreatedAt: number
    /** The session carries consent to the current notice (always true past a consent-gated requireSession). */
    consentOk: boolean
    /** Set by a route that deleted the session (DELETE /api/account): the middleware then adds no cookies. */
    sessionEnded?: boolean
  }
}
