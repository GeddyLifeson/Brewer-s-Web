import { bindings, defineConfig } from 'cf/config'
import * as entrypoint from './worker.ts' with { type: 'cf-worker' }

export default defineConfig({
  worker: {
    name: 'lotusweft-files',
    compatibilityDate: '2026-12-01',
    entrypoint,
    workersDev: false,
    assets: { runWorkerFirst: true, htmlHandling: 'none' },
    env: { ASSETS: bindings.assets() },
    domains: ['files.lotusweft.com'],
  },
})
