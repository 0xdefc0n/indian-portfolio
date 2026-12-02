// The queued upload's line (M16): a time only once the server has measured how fast the queue moves.
import { describe, expect, it } from "vitest"

import { queueLine } from "@/lib/queue"

describe("queueLine", () => {
  it("shows the position without a time while the ETA is a guess (the start of a burst)", () => {
    expect(queueLine({ status: "queued", position: 15, eta_s: 8, eta_measured: false })).toBe("In queue · 14 ahead of you")
    expect(queueLine({ status: "queued", position: 1, eta_s: 6, eta_measured: undefined })).toBe("In queue · next in line")
  })
  it("adds the time once it is measured", () => {
    expect(queueLine({ status: "queued", position: 15, eta_s: 150, eta_measured: true })).toBe("In queue · about 3 min · 14 ahead of you")
    expect(queueLine({ status: "queued", position: 2, eta_s: 20, eta_measured: true })).toBe("In queue · less than a minute · 1 ahead of you")
  })
  it("says it is reading once a slot is taken", () => {
    expect(queueLine({ status: "parsing", position: null, eta_s: null, eta_measured: null })).toBe("Reading statement…")
  })
})
