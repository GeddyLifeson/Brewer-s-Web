import { bindings, defineConfig, triggers } from 'cf/config'
import * as entrypoint from './worker.ts' with { type: 'cf-worker' }

// Scryfall's daily files were out by 22:07 UTC when this was set. Deploy: cd daily && npx vite build && npx cf deploy --prebuilt
export default defineConfig({
  worker: {
    name: 'lotusweft-daily',
    compatibilityDate: '2026-12-01',
    entrypoint,
    workersDev: false,
    env: { HOOK: bindings.secret() },
    triggers: [triggers.scheduled({ schedule: '41 22 * * *' })],
  },
})
