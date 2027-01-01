import react from '@vitejs/plugin-react'
import { createHash } from 'node:crypto'
import { existsSync, createReadStream, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { defineConfig } from 'vite'

// Card data and the lab are built elsewhere and copied next to the app when it is
// published. While developing they are served from where they are built.
const outside = { '/data/': '../data', '/lab/': '../lab/built' }

const lab = createHash('sha256')
for (const f of ['brewers_lab.js', 'brewers_lab.wasm.gz', 'lab-cards.json']) if (existsSync('../lab/built/' + f)) lab.update(readFileSync('../lab/built/' + f))

export default defineConfig({
  define: { __LAB__: JSON.stringify(lab.digest('hex').slice(0, 10)) },
  base: './',
  worker: { format: 'es' },
  build: { target: 'es2022', assetsInlineLimit: 0 },
  plugins: [
    react(),
    {
      name: 'outside-files',
      // The list the app uses to save all of itself for offline use.
      generateBundle(_, bundle) {
        this.emitFile({ type: 'asset', fileName: 'files.json', source: JSON.stringify(Object.keys(bundle).filter(f => !f.endsWith('.html') && !f.endsWith('.woff'))) })
      },
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          for (const [at, dir] of Object.entries(outside)) {
            const file = join(import.meta.dirname, dir, (req.url ?? '').split('?')[0].slice(at.length))
            if (req.url?.startsWith(at) && existsSync(file)) {
              if (file.endsWith('.json')) res.setHeader('content-type', 'application/json')
              if (file.endsWith('.js')) res.setHeader('content-type', 'text/javascript')
              if (file.endsWith('.wasm')) res.setHeader('content-type', 'application/wasm')
              return void createReadStream(file).pipe(res)
            }
          }
          next()
        })
      },
    },
  ],
})
