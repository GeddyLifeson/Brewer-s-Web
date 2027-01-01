// files.lotusweft.com: hands out the Windows program. Cloudflare keeps files of up to 25 MB for
// free, so publish.sh cuts the installer into parts and this joins them while they are sent.
import { env } from 'cloudflare:workers'

type Cut = { size: number; part: number; parts: string[] }

export default {
  async fetch(request: Request) {
    const files = (env as { ASSETS: { fetch: typeof fetch } }).ASSETS
    const url = new URL(request.url)
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('', { status: 405 })
    const cuts = (await (await files.fetch(new URL('/cuts.json', url))).json()) as Record<string, Cut>
    const cut = Object.hasOwn(cuts, url.pathname.slice(1)) ? cuts[url.pathname.slice(1)] : null
    if (!cut) return Response.redirect('https://lotusweft.com/download', 302)
    const asked = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get('range') ?? '')
    const from = asked ? Number(asked[1]) : 0
    const to = asked && asked[2] ? Math.min(Number(asked[2]), cut.size - 1) : cut.size - 1
    if (from > to) return new Response('', { status: 416, headers: { 'content-range': `bytes */${cut.size}` } })
    const headers: Record<string, string> = {
      'content-type': 'application/octet-stream', 'content-disposition': `attachment; filename="${url.pathname.slice(1)}"`, 'accept-ranges': 'bytes', 'content-length': String(to - from + 1), 'cache-control': 'no-cache', etag: `"${cut.parts[0]}"`,
      ...(asked && { 'content-range': `bytes ${from}-${to}/${cut.size}` }),
    }
    const status = asked ? 206 : 200
    if (request.method === 'HEAD') return new Response(null, { status, headers })
    const { readable, writable } = new FixedLengthStream(to - from + 1)
    const send = async () => {
      for (let n = Math.floor(from / cut.part); n * cut.part <= to; n++) {
        const r = await files.fetch(new URL('/' + cut.parts[n], url))
        if (!r.ok || !r.body) throw new Error('a part is missing')
        const [skip, stop] = [Math.max(0, from - n * cut.part), to + 1 - n * cut.part]
        let at = 0
        const body = skip === 0 && stop >= Math.min(cut.part, cut.size - n * cut.part) ? r.body : r.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
          transform(b, out) {
            const piece = b.subarray(Math.max(0, skip - at), Math.max(0, stop - at))
            at += b.length
            if (piece.length) out.enqueue(piece)
          },
        }))
        await body.pipeTo(writable, { preventClose: true })
      }
      await writable.close()
    }
    send().catch(e => writable.abort(e))
    return new Response(readable, { status, headers })
  },
}
