/// <reference types="vitest/config" />
import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

import { blog } from './blog-plugin.ts'
import { devHome } from './dev-home.ts'

export default defineConfig(({ isSsrBuild }) => ({
  plugins: [
    react(),
    tailwindcss(),
    // Blog posts from web/content/blog/*.md (plan §21.2, M26). Drafts only in the dev server, never in a build.
    blog({ dir: path.resolve(__dirname, 'content/blog') }),
    // "/" in dev and preview: the landing page unless signed in, as the Worker does (M25b).
    devHome({ root: __dirname }),
    // Not in the build-time prerender (`vite build --ssr`, plan §21.2): one service worker, from the browser build.
    !isSsrBuild &&
    // Installable app (plan §13A.1). The service worker precaches the app shell only; /api/* is never cached, so no
    // portfolio data ever lands in Cache Storage (phones get shared and lost, and DPDP applies).
    VitePWA({
      registerType: 'prompt', // a waiting SW shows the "new version" toast (src/components/pwa.tsx)
      injectRegister: false, // registered from src/lib/install.ts
      manifest: false, // public/manifest.webmanifest is hand-written
      workbox: {
        globPatterns: ['**/*.{html,js,css,woff2,svg,png,ico}'],
        // screens/: install-dialog screenshots, fetched only by the browser's install UI. blog/: prerendered posts; the
        // service worker answers navigations with the app shell anyway, which renders the post itself. og/: share
        // images, fetched by link previews, never by the app. landing.html: only ever served by the Worker, on "/".
        // module.no-external-* and posthog-recorder-*: PostHog (src/lib/analytics.ts), fetched only when analytics
        // loads, and never needed offline.
        globIgnores: ['screens/**', 'blog/**', 'blog.html', 'og/**', 'landing.html', 'assets/module.no-external-*.js', 'assets/posthog-recorder-*.js'],
        // "/" isn't answered from the precache: the Worker decides between the landing page and the app (plan §21.2,
        // M25b), so a signed-out visitor who has the service worker still gets the landing page. Offline, the app
        // shell answers instead (below), as before.
        directoryIndex: null,
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//, /^\/$/],
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          { urlPattern: ({ url }) => url.pathname.startsWith('/api/'), handler: 'NetworkOnly' },
          {
            urlPattern: ({ request, url }) => request.mode === 'navigate' && url.pathname === '/',
            handler: 'NetworkOnly',
            options: { precacheFallback: { fallbackURL: '/index.html' } },
          },
        ],
      },
    }),
  ],
  // @manual-assets: the FD/PPF/EPF calculator shared with the Worker (plan §21.12), so values are computed live here
  // with the same code the Worker uses. Only that module (and the rate table it imports) is reachable.
  resolve: {
    alias: {
      '@manual-assets': path.resolve(__dirname, '../worker/src/lib/manual-assets.ts'),
      '@': path.resolve(__dirname, './src'),
      ...(isSsrBuild && { 'virtual:pwa-register/react': path.resolve(__dirname, './src/ssr/pwa-register.ts') }),
    },
  },
  // /api goes to the Worker (`cd worker && npm run dev`). Until M10 the old local app can still be used with
  // API_TARGET=http://localhost:8000 npm run dev.
  server: {
    proxy: { '/api': process.env.API_TARGET ?? 'http://localhost:8787' },
    fs: { allow: [__dirname, path.resolve(__dirname, '../worker/src/lib')] },
  },
  test: { include: ['src/**/*.test.ts'], environment: 'node' },
}))
