import { MoonIcon, SunIcon } from "lucide-react"
import { useTheme } from "next-themes"
import { useSyncExternalStore } from "react"

import { Button } from "@/components/ui/button"

const noop = () => () => {}
/** False in the build-time prerender and the hydrating render (the saved theme isn't known there), then true. */
const useHydrated = () => useSyncExternalStore(noop, () => true, () => false)

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme()
  const hydrated = useHydrated()
  const dark = resolvedTheme === "dark"
  return (
    <Button
      variant="ghost"
      size="icon"
      className="size-11 rounded-xl"
      onClick={() => setTheme(dark ? "light" : "dark")}
      aria-label={!hydrated ? "Switch colour theme" : dark ? "Switch to light mode" : "Switch to dark mode"}
    >
      {/* The icon follows the html class next-themes sets before paint, so a prerendered page shows the right one. */}
      <SunIcon className="hidden dark:block" />
      <MoonIcon className="dark:hidden" />
    </Button>
  )
}
