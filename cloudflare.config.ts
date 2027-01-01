import { defineConfig } from 'cf/config'

// The website: only files, no server code. ./assemble.sh site && node pages/build.mjs site && npx cf deploy site
export default defineConfig({
  worker: {
    name: 'lotusweft',
    compatibilityDate: '2026-12-01',
    workersDev: true,
    assets: { notFoundHandling: '404-page' },
    domains: ['lotusweft.com', 'www.lotusweft.com'],
  },
})
