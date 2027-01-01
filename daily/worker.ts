// Once a day, asks Cloudflare to rebuild lotusweft.com from this repository with that day's cards.
// The address to ask is a secret: whoever has it can start a build.
import { env } from 'cloudflare:workers'

export default {
  async scheduled() {
    const r = await fetch((env as { HOOK: string }).HOOK, { method: 'POST' })
    if (!r.ok) throw new Error(`the build did not start: ${r.status}`)
  },
}
