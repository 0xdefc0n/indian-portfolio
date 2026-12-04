import { describe, expect, it } from "vitest"

import { analyticsPath, cleanUrl, isAppPath, mayRecord } from "@/lib/analytics-url"

const O = "https://pocketfolio.in"
const loc = (href: string) => {
  const u = new URL(href, O)
  return { pathname: u.pathname, search: u.search, hash: u.hash }
}

describe("analyticsPath", () => {
  it("the dashboard is /app, each tab a page of its own; old tab names open Assets", () => {
    expect(analyticsPath("/", "", true)).toBe("/app")
    expect(analyticsPath("/", "#assets", true)).toBe("/app/assets")
    expect(analyticsPath("/", "#insights", true)).toBe("/app/insights")
    expect(analyticsPath("/", "#sips", true)).toBe("/app/assets")
    expect(analyticsPath("/", "#something-else", true)).toBe("/app")
  })

  it("the landing page and every other page keep their path", () => {
    expect(analyticsPath("/", "#faq", false)).toBe("/")
    expect(analyticsPath("/blog/x", "#intro", false)).toBe("/blog/x")
    expect(analyticsPath("/settings", "#devices", true)).toBe("/settings")
  })

  it("knows every dashboard tab (components/tab-nav.tsx)", async () => {
    const { TABS } = await import("@/components/tab-nav")
    for (const t of TABS) expect(analyticsPath("/", `#${t.id}`, true)).toBe(t.id === "overview" ? "/app" : `/app/${t.id}`)
  })
})

describe("cleanUrl", () => {
  it("never keeps a sign-in token, a device code or a next= address", () => {
    expect(cleanUrl(`${O}/login/verify#token=abc.def`, O, false)).toBe(`${O}/login/verify`)
    expect(cleanUrl(`${O}/link?user_code=ABCD-1234`, O, true)).toBe(`${O}/link`)
    expect(cleanUrl(`${O}/login?next=%2Flink%3Fuser_code%3DX`, O, false)).toBe(`${O}/login`)
    expect(cleanUrl(`${O}/?utm_source=reddit#assets`, O, true)).toBe(`${O}/app/assets`)
  })

  it("other sites lose query and fragment; anything that isn't an http address is left alone", () => {
    expect(cleanUrl("https://www.google.com/search?q=my+pan", O, false)).toBe("https://www.google.com/search")
    expect(cleanUrl("$direct", O, false)).toBe("$direct")
    expect(cleanUrl("/relative?x=1", O, false)).toBe("/relative?x=1")
  })
})

describe("mayRecord", () => {
  it("public pages, signed out, with nothing but campaign tags in the address", () => {
    for (const href of ["/", "/login", "/blog", "/blog/download-cdsl-statement", "/privacy", "/?utm_source=reddit&utm_medium=post"]) {
      expect(mayRecord(loc(href), false), href).toBe(true)
    }
  })

  it("never a signed-in screen, /fire, the sign-in link, or an address carrying anything else", () => {
    expect(mayRecord(loc("/"), true)).toBe(false) // the dashboard
    expect(mayRecord(loc("/blog"), true)).toBe(false) // signed in, anywhere
    for (const href of ["/fire", "/login/verify#token=abc", "/login?next=/link", "/link?user_code=X", "/settings", "/members", "/#faq", "/blog/x?ref=1"]) {
      expect(mayRecord(loc(href), false), href).toBe(false)
    }
  })

  it("isAppPath: signed-in-only pages, and / while the dashboard shows", () => {
    expect(isAppPath("/settings", false)).toBe(true)
    expect(isAppPath("/", true)).toBe(true)
    expect(isAppPath("/", false)).toBe(false)
  })
})
