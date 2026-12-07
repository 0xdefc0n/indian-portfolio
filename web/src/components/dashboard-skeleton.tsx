// The dashboard's loading shape. It lives in the main bundle, so "/" shows it from the first paint: while /api/me,
// the dashboard's code and the snapshot load. Before, the first paint was a small centred box that later changed
// into this shape.
import { Wordmark } from "@/components/brand"
import { ThemeToggle } from "@/components/theme-toggle"
import { Skeleton } from "@/components/ui/skeleton"

/** The overview's cards while the snapshot loads. */
export function DashboardSkeleton() {
  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <Skeleton className="h-[540px] rounded-[24px] lg:col-span-8" />
      <Skeleton className="h-[540px] rounded-[24px] lg:col-span-4" />
      {/* the four asset-class cards */}
      {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-36 rounded-[20px] lg:col-span-3" />)}
    </div>
  )
}

/**
 * Before the dashboard has mounted: AppHeader's layout (keep the two in step), with a placeholder where the account
 * menu goes, since the account isn't known yet. Then the same cards as the dashboard's own loading state, in the same
 * place, so nothing moves when the dashboard takes over.
 */
export function DashboardPlaceholder() {
  return (
    <div className="min-h-svh">
      <header className="sticky top-0 z-20 bg-background/80 pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)] backdrop-blur-xl">
        <div className="mx-auto flex h-[68px] max-w-[1240px] items-center justify-between gap-5 px-4 sm:px-7">
          <span className="flex min-h-11 shrink-0 items-center gap-2.5"><Wordmark className="h-[24px] sm:h-[26px]" /></span>
          <div className="flex shrink-0 items-center gap-2">
            <ThemeToggle />
            <span className="grid size-11 place-items-center"><Skeleton className="size-8 rounded-full" /></span>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-[1240px] px-4 pb-4 sm:px-7 md:pb-12" aria-busy="true">
        <div className="pt-8"><DashboardSkeleton /></div>
      </main>
    </div>
  )
}
