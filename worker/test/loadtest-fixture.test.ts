// The load-test CDSL fixture (scripts/loadtest/cdsl-fixture.ts) passes the Worker pre-check. Fake data only.
import { describe, expect, it } from 'vitest'
import { makeCdslStatement } from '../scripts/loadtest/cdsl-fixture.ts'
import { precheckPdf } from '../src/lib/pdfcheck'
import { FAKE_PAN, FAKE_PAN_2 } from './helpers/pdf-fixture'

describe('load-test CDSL fixture', () => {
  it('is a PAN-encrypted CDSL statement whose labelled PAN is the password', async () => {
    for (const [pan, seed] of [[FAKE_PAN, 1], [FAKE_PAN_2, 2]] as const) {
      const pdf = makeCdslStatement({ pan, holder: 'LOAD TEST HOLDER', seed })
      expect(await precheckPdf(pdf, [])).toEqual({ ok: false, code: 'password_required', pages: null })
      const r = await precheckPdf(pdf, [pan])
      expect(r).toEqual({ ok: true, code: 'ok', kind: 'CDSL', passwordIndex: 0, pan, panStatus: 'found', pages: 2 })
    }
  })

  it('is deterministic per seed and varies across seeds', () => {
    const a = makeCdslStatement({ pan: FAKE_PAN, holder: 'LOAD TEST HOLDER', seed: 7 })
    expect(makeCdslStatement({ pan: FAKE_PAN, holder: 'LOAD TEST HOLDER', seed: 7 })).toEqual(a)
    expect(makeCdslStatement({ pan: FAKE_PAN, holder: 'LOAD TEST HOLDER', seed: 8 })).not.toEqual(a)
  })
})
