// The header for pages you can see without signing in (/privacy, /terms, /security, /login, the consent screen, and
// from M27/M26/M25b /fire, /blog and the landing page). Design system v2 (plan §13): no new colours or components.
import { useEffect } from "react"
import { Link, useLocation } from "wouter"

import { Wordmark } from "@/components/brand"
import { LegalFooter } from "@/components/legal-footer"
import { ThemeToggle } from "@/components/theme-toggle"
import { Button } from "@/components/ui/button"
import { signedInThisLoad } from "@/lib/me"
import { fullTitle, PUBLIC_NAV, publicPage, SITE } from "@/lib/seo"

const navLink =
  "inline-flex min-h-11 items-center rounded-xl px-3 text-sm text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring aria-[current=page]:text-foreground"

/**
 * footer: false for a screen that fits the viewport (the consent screen links the policies itself).
 * nav: false where the visitor is already signing in or signed in (the login and consent screens).
 */
export function PublicShell({ children, home = true, footer = true, nav = true }: { children: React.ReactNode; home?: boolean; footer?: boolean; nav?: boolean }) {
  const [path] = useLocation()
  // The prerendered page already has its title; this keeps it right when moving between public pages in the app.
  useEffect(() => {
    const page = publicPage(path)
    document.title = page ? fullTitle(page) : SITE.name
  }, [path])
  const links = PUBLIC_NAV.filter((l) => l.live)
  // Read during render: it only changes between page visits (e.g. dashboard footer → Privacy), never mid-page.
  const signedIn = signedInThisLoad()
  return (
    <div className="flex min-h-svh flex-col pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]">
      <header className="mx-auto flex h-[68px] w-full max-w-[1240px] items-center justify-between gap-2 px-4 sm:px-7">
        {home ? (
          <Link href="/" aria-label="PocketFolio home" className="flex min-h-11 items-center">
            <Wordmark />
          </Link>
        ) : (
          <Wordmark />
        )}
        <div className="flex items-center gap-1">
          {nav && links.length > 0 && (
            <nav aria-label="Main" className="hidden items-center sm:flex">
              {links.map((l) => (
                <Link key={l.href} href={l.href} className={navLink} aria-current={path.startsWith(l.href) ? "page" : undefined}>
                  {l.label}
                </Link>
              ))}
            </nav>
          )}
          <ThemeToggle />
          {nav && (
            <Button variant="outline" className="h-11 rounded-xl px-4" asChild>
              {signedIn ? <Link href="/">Your portfolio</Link> : <Link href="/login">Sign in</Link>}
            </Button>
          )}
        </div>
      </header>
      {nav && links.length > 0 && (
        // Phones: the same links as a row under the header, so nothing hides behind a menu.
        <nav aria-label="Main" className="mx-auto -mt-2 flex w-full max-w-[1240px] gap-1 px-2 sm:hidden">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className={navLink} aria-current={path.startsWith(l.href) ? "page" : undefined}>
              {l.label}
            </Link>
          ))}
        </nav>
      )}
      <div className="flex-1">{children}</div>
      {footer && <LegalFooter />}
    </div>
  )
}
