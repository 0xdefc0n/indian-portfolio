// "/" (plan §21.2, M25a): a session cookie gets the app shell, anyone else the landing page (or the app shell until
// M25b builds it); /landing is never its own URL; and deciding costs no D1 query.
import { env } from 'cloudflare:test'
import { describe, expect, it } from 'vitest'
import { hasSessionCookie, LANDING_PATH } from '../src/lib/home'
import { call, callWith, countingEnv, Jar, sinkAddress, signInWithCode } from './helpers/auth'

/** An ASSETS stand-in that records which asset was asked for. `landing`: whether web/dist has landing.html. */
function assetsEnv({ landing }: { landing: boolean }) {
  const asked: string[] = []
  const ASSETS = {
    fetch: async (input: Request | string) => {
      const path = new URL(typeof input === 'string' ? input : input.url).pathname
      asked.push(path)
      if (path === LANDING_PATH && !landing) return new Response('not found', { status: 404 })
      return new Response(path === '/' ? 'APP SHELL' : 'LANDING', { headers: { 'content-type': 'text/html', etag: '"x"' } })
    },
  } as unknown as Fetcher
  const counting = countingEnv()
  return { env: { ...counting.env, ASSETS } as typeof env, asked, sql: counting.sql }
}

describe('hasSessionCookie', () => {
  it.each([
    ['better-auth.session_token=abc.def', true],
    ['__Secure-better-auth.session_token=abc.def', true],
    ['theme=dark; __Secure-better-auth.session_token=abc', true],
    ['better-auth.session_token=', false], // cleared on sign-out
    ['better-auth.session_data=abc', false], // the cache cookie alone isn't a session
    ['xbetter-auth.session_token=abc', false],
    ['', false],
  ])('%s → %s', (cookie, expected) => expect(hasSessionCookie(cookie)).toBe(expected))
})

describe('GET /', () => {
  it('a visitor gets the landing page, with Vary: Cookie, and no D1 query', async () => {
    const t = assetsEnv({ landing: true })
    const res = await callWith(t.env, '/')
    expect(await res.text()).toBe('LANDING')
    expect(t.asked).toEqual([LANDING_PATH])
    expect(res.headers.get('vary')).toContain('Cookie')
    expect(res.headers.get('etag')).toBe('"x"')
    expect(t.sql).toEqual([])
  })

  it('until the landing page exists, a visitor gets the app shell (which sends them to /login)', async () => {
    const t = assetsEnv({ landing: false })
    expect(await (await callWith(t.env, '/')).text()).toBe('APP SHELL')
  })

  it('a signed-in visitor gets the app shell, with no D1 query', async () => {
    const jar = await signInWithCode(sinkAddress('home'))
    const t = assetsEnv({ landing: true })
    const res = await callWith(t.env, '/', { jar })
    expect(await res.text()).toBe('APP SHELL')
    expect(t.asked).toEqual(['/'])
    expect(t.sql).toEqual([])
  })

  it('after signing out, the landing page again', async () => {
    const jar = await signInWithCode(sinkAddress('home'))
    expect((await call('/api/auth/sign-out', { body: {}, jar })).status).toBe(200)
    const t = assetsEnv({ landing: true })
    expect(await (await callWith(t.env, '/', { jar })).text()).toBe('LANDING')
  })

  it('/index.html is always the app shell, also without a session (the service worker precaches it, M16)', async () => {
    for (const jar of [new Jar(), (() => { const j = new Jar(); j.cookies.set('better-auth.session_token', 'abc.def'); return j })()]) {
      const t = assetsEnv({ landing: true })
      const res = await callWith(t.env, '/index.html?__WB_REVISION__=abc', { jar })
      expect([res.status, await res.text()]).toEqual([200, 'APP SHELL'])
      expect(t.asked).toEqual(['/'])
      expect(t.sql).toEqual([])
    }
  })

  it('/landing redirects to /', async () => {
    const res = await callWith(env, LANDING_PATH, { jar: new Jar() })
    expect(res.status).toBe(301)
    expect(new URL(res.headers.get('location')!).pathname).toBe('/')
  })
})
