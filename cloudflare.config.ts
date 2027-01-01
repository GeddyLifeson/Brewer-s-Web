import { defineConfig } from 'cf/config'

// The website: only files, no server code. ./assemble.sh site, then: npx cf deploy site
export default defineConfig({
  worker: {
    name: 'lotusweft',
    compatibilityDate: '2026-12-01',
    workersDev: true,
    domains: ['lotusweft.com', 'www.lotusweft.com'],
  },
})
