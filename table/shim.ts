// The table asks for its card list, pictures, engine and sounds by address. This answers from
// what Lotusweft already prepared, in the page and in its workers, and keeps the table off
// the addresses it would otherwise try. phase's own files are not changed.
declare const __BUILT__: string
const page = typeof document !== 'undefined'
/** The folder the table is served from. Workers live one folder further in. */
export const HERE = new URL(page ? './' : '../', page ? document.baseURI.split('#')[0] : self.location.href).href
export const STORE = 'table'
/** Where this game's cards are kept. A browser only keeps web addresses, and the Windows program's are not. */
export const NOW = (HERE.startsWith('http') ? HERE : 'https://table.invalid/') + 'now/'
const real = globalThis.fetch.bind(globalThis)
const SOUNDS: Record<string, string> = {
  sfx_combat_block_001: 'drop1', sfx_life_gain_001: 'add2', sfx_life_loss_001: 'cut2', sfx_spell_cast_001: 'add1', sfx_creature_destroy_001: 'cut1',
  sfx_attack_declare_001: 'combo1', sfx_land_play_001: 'drop2', sfx_card_draw_002: 'pick1', sfx_spell_counter_001: 'oops1', sfx_token_create_001: 'add3',
  sfx_game_start_001: 'ready1', sfx_sacrifice_001: 'cut2', sfx_counter_add_001: 'tap1', sfx_ability_activate_001: 'on1',
}
const none = () => new Response('{}', { status: 404 })

globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = new URL(input instanceof Request ? input.url : String(input), HERE)
  const file = url.pathname.split('/').pop()!
  if (url.pathname.includes('/__table/')) {
    if (file === 'engine.wasm') {
      const packed = await real(`${HERE}engine.wasm.gz?v=${__BUILT__}`)
      if (!packed.ok) throw new Error('The rules engine could not be fetched')
      return new Response(packed.body!.pipeThrough(new DecompressionStream('gzip')), { headers: { 'content-type': 'application/wasm' } })
    }
    return (await (await caches.open(STORE)).match(NOW + file)) ?? none()
  }
  const sound = SOUNDS[file.replace(/\.m4a$/, '')]
  if (sound) return real(`${HERE}sounds/${sound}.mp3`)
  if (/\.(m4a|json)$/.test(file) && url.origin === new URL(HERE).origin) return none()
  return real(input, init)
}
