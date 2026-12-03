import { describe, expect, it } from "vitest"

import { safeNext } from "./api"

const ORIGIN = "https://pocketfolio.in"

// Security audit F-06: the post-sign-in redirect must never leave the app's origin.
describe("safeNext", () => {
  it.each(["/", "/settings", "/settings?tab=devices", "/member/abc#sips", "/link?user_code=ABCD2345"])("keeps %s", (p) =>
    expect(safeNext(p, ORIGIN)).toBe(p),
  )
  it.each([
    "/\\evil.example",
    "/\\/evil.example",
    "\\\\evil.example",
    "/\t/evil.example",
    "/\n/evil.example",
    "/\r/evil.example",
    "//evil.example",
    "///evil.example",
    "https://evil.example/",
    "javascript:alert(1)",
    "/login",
    "/login?next=/x",
    "settings",
    "",
    null,
    undefined,
  ])("sends %j to /", (p) => expect(safeNext(p, ORIGIN)).toBe("/"))
})
