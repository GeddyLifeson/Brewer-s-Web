// Writes the pages search engines can read, from the same engine the app uses:
//   node pages/build.mjs SITE_DIR
// Every page must tell something worked out here (fit, swaps, mana, speed). A commander
// the engine has little to say about gets no page.
import fs from 'node:fs'
import path from 'node:path'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { fork } from 'node:child_process'
import init, { Engine } from '../app/src/wasm/brewers_core.js'
import { mask, table } from '../app/src/theme.ts'

const ROOT = path.join(import.meta.dirname, '..'), OUT = path.resolve(process.argv[2])
const SITE = 'https://lotusweft.com', COMMANDERS = 400
const income = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'income.json')))
const read = k => fs.readFileSync(path.join(ROOT, 'data', manifest.files[k].file))
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/manifest.json')))
await init({ module_or_path: fs.readFileSync(path.join(ROOT, 'app/src/wasm/brewers_core_bg.wasm')) })
const engine = new Engine(read('cards'), read('tags'))
engine.load_combos(read('combos'))
const ask = (q, a) => {
  const r = JSON.parse(engine.call(q, JSON.stringify(a)))
  if (r?.error) throw new Error(`${q}: ${r.error}`)
  return r
}
const cards = JSON.parse(read('cards')), precons = JSON.parse(read('precons')), words = read('combo-text')
const { engines, kinds } = ask('engines', null)
const day = manifest.built.slice(0, 10)
const LONG = new Date(manifest.built).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' })

// ---- small helpers ----
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const slug = s => s.split(' // ')[0].normalize('NFD').replace(/[\u0300-\u036f'’]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const front = c => cards[c].n.split(' // ')[0]
const short = c => front(c).split(',')[0]
const and = l => (l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l.at(-1))
const COLOR = { W: 'white', U: 'blue', B: 'black', R: 'red', G: 'green' }
const colors = c => and([...c].filter(l => COLOR[l]).map(l => COLOR[l])) || 'colourless'
const picture = (c, size) => manifest.pictures[size].replace('{side}', 'front').replace('{a}', cards[c].i[0]).replace('{b}', cards[c].i[1]).replace('{id}', cards[c].i).replace('{stamp}', cards[c].it)
const img = (c, size = 'small', eager) => `<img src="${esc(picture(c, size))}" alt="${esc(front(c))} Magic card" width="488" height="680"${eager ? ' fetchpriority="high"' : ' loading="lazy"'}>`
const hex = id => id.replaceAll('-', '').match(/../g).map(x => parseInt(x, 16))
const open = (name, bosses, list = []) => {
  const n = new TextEncoder().encode(name.slice(0, 80))
  const b = [1, bosses.length, n.length, ...n]
  for (const [c, k] of [...bosses.map(c => [c, 1]), ...list]) b.push(Math.min(k, 255), ...hex(cards[c].id))
  return '/#d=' + Buffer.from(b).toString('base64url')
}
const deck = (commanders, list) => ({ commanders, cards: list, plan: {}, liked: [], passed: [], targets: {}, roles: [], never: [], goal: 5 })
const shop = (list, text) => {
  if (!income.shop) return ''
  const to = 'https://www.tcgplayer.com/massentry?productline=Magic&c=' + encodeURIComponent(list.map(([c, n]) => `${n} ${front(c)}`).join('||'))
  return `<div class="acts"><a class="button second" rel="sponsored noopener" href="${esc(income.shop + encodeURIComponent(to))}">${text}</a></div><p class="note">Paid link: TCGplayer pays Lotusweft a share when you buy, at no cost to you. It never changes which cards are shown.</p>`
}
const comboText = i => {
  const f = manifest.files['combo-text'], k = Math.floor(i / f.rows)
  return JSON.parse(gunzipSync(words.subarray(f.at[k], f.at[k + 1])))[i % f.rows]
}

const clip = t => { t = t.replace(/\([^)]*\)/g, '').split('\n').map(l => l.trim()).filter(Boolean).map(l => (/[.!?:;,”"]$/.test(l) ? l : l + '.')).join(' ').replace(/\{T\}/g, 'tap').replace(/\{Q\}/g, 'untap').replace(/\{E\}/g, 'energy').replace(/\{([^}]*\/[^}]*)\}/g, '($1)').replace(/\{([^}]*)\}/g, '$1').replace(/\s+/g, ' ').trim(); return t.length < 150 ? t : t.slice(0, t.lastIndexOf(' ', 145)) + '…' }
const pages = [] // [path, title, what it is listed under]
const write = (at, html) => {
  const file = path.join(OUT, at)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, html)
}
const style = 'pages.' + createHash('sha256').update(fs.readFileSync(path.join(import.meta.dirname, 'pages.css'))).digest('hex').slice(0, 8) + '.css'
const named = file => file.replace('.', '.' + createHash('sha256').update(fs.readFileSync(path.join(import.meta.dirname, file))).digest('hex').slice(0, 8) + '.')
function page(url, { title, about, body, trail = [], identity = '', hidden, script }) {
  const look = Object.entries(table(mask(identity))).map(([k, v]) => `${k}:${v}`).join(';')
  const crumbs = trail.length ? `<p class="trail">${[['/', 'Lotusweft'], ...trail].map(([u, n]) => `<a href="${u}">${esc(n)}</a>`).join(' › ')}</p>` : ''
  const data = trail.length && { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [['/', 'Lotusweft'], ...trail, [url, title]].map(([u, name], k) => ({ '@type': 'ListItem', position: k + 1, name, item: SITE + u })) }
  write(url.slice(1) + '.html', `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><script>document.documentElement.dataset.light=localStorage.light||"auto"</script>
<title>${esc(title)}</title><meta name="description" content="${esc(about)}">
${hidden ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${SITE}${url}">`}
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(about)}"><meta property="og:url" content="${SITE}${url}"><meta property="og:type" content="website"><meta property="og:site_name" content="Lotusweft"><meta property="og:image" content="${SITE}/preview.png"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/icon.svg" type="image/svg+xml"><link rel="stylesheet" href="/${style}"><link rel="preload" href="/fonts/righteous.woff2" as="font" type="font/woff2" crossorigin>${script ? `<script src="/${named(script)}" defer></script>` : ''}
${data ? `<script type="application/ld+json">${JSON.stringify(data).replaceAll('<', '\\u003c')}</script>` : ''}</head>
<body style="${look}"><div class="wrap"><header><a class="home" href="/"><img src="/mark.svg" alt="" width="44" height="32">Lotusweft</a><nav aria-label="Main">${[["/#start", "Deck builder"], ["/commanders", "Commanders"], ["/precons", "Precons"], ["/themes", "Themes"], ["/download", "Download"]].map(([u, n]) => `<a href="${u}"${u === url || trail[0]?.[0] === u ? ' aria-current="page"' : ""}>${n}</a>`).join("")}</nav></header>
${crumbs}<main>${body}</main>
<footer><a href="/#start">Deck builder</a><a href="/commanders">Commander deck ideas</a><a href="/precons">Precon upgrade guides</a><a href="/themes">Deck themes</a><a href="/download">Download</a><a href="/about">About</a><a href="/privacy">Privacy</a>${income.tip ? `<a href="${esc(income.tip)}">Support Lotusweft</a>` : ''}<a href="https://github.com/GeddyLifeson/Brewer-s-Web">Source code</a>
<p>Worked out by Lotusweft on ${LONG}. Card data and pictures from <a href="https://scryfall.com">Scryfall</a>, combos from <a href="https://commanderspellbook.com">Commander Spellbook</a>, precon lists from <a href="https://mtgjson.com">MTGJSON</a>.</p>
<p>Lotusweft is unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.</p></footer></div></body></html>`)
  if (!hidden) pages.push(url)
}

// The slowest question, shared between a few helpers.
if (process.env.PART) {
  process.on('message', list => process.send(list.map(c => [c, ask('about', c)]), () => process.exit()))
  await new Promise(() => setInterval(() => {}, 1e6))
}
const aboutAll = async list => new Map((await Promise.all([0, 1, 2].map(n => new Promise((yes, no) => {
  const p = fork(import.meta.filename, [OUT], { env: { ...process.env, PART: '1' } })
  p.on('message', yes).on('error', no).on('exit', code => code && no(new Error('helper stopped')))
  p.send(list.filter((_, k) => k % 3 === n))
})))).flat())

// ---- who gets a page ----
const ranked = ask('search', { text: 'is:commander', sort: 'staples', take: 5000 }).cards
const ideasFor = (c, sort) => ask('ideas', { deck: deck([c], []), sort, role: null, engine: null, max_bracket: 5, take: 30 })
  // Only reasons that are about this commander, not "you have no ramp yet".
  .map(i => ({ card: i.card, rarity: i.rarity, why: i.why.filter(w => w.cards.includes(c) && !/^Gets in the way/.test(w.text)).map(w => w.text) })).filter(i => i.why.length)
const led = new Map()
for (const p of precons) for (const b of p.b) led.set(b, [...(led.get(b) ?? []), p])
const chosen = new Map(), address = new Map()
for (const c of [...led.keys(), ...ranked]) {
  if (chosen.size >= COMMANDERS + led.size) break
  if (chosen.has(c) || cards[c].ban || address.has(slug(cards[c].n))) continue
  const gems = ideasFor(c, 'gems').slice(0, 12)
  if (gems.length < 8) continue
  chosen.set(c, gems)
  address.set(slug(cards[c].n), c)
}
const has = c => chosen.has(c)
const link = c => (has(c) ? `<a href="/commanders/${slug(cards[c].n)}">${esc(front(c))}</a>` : esc(front(c)))
const preconUrl = new Map()
// A box sold again later gets one page: the newest.
for (const p of [...precons].sort((a, b) => b.e.localeCompare(a.e))) {
  if ([...preconUrl.keys()].some(q => q.n === p.n && q.b.join() === p.b.join())) continue
  let s = slug(p.n)
  if ([...preconUrl.values()].includes(s)) s += '-' + p.s.toLowerCase()
  if (![...preconUrl.values()].includes(s)) preconUrl.set(p, s)
}
/** The engine's short notes as plain sentences. */
const say = w => {
  const m = /^([^:]+): (.+)$/.exec(w)
  if (!m) return w
  if (m[2] === 'your deck rewards them') return `Is a ${m[1]}`.replace(/^Is a (?=[AEIOU])/, 'Is an ')
  if (m[1] === 'Multiplies') return 'Multiplies ' + m[2]
  if (m[1] === 'Gets multiplied') return `Gives you ${m[2]} to multiply`
  return m[2][0].toUpperCase() + m[2].slice(1)
}
const tidy = (why, n = 2) => [...new Set(why.map(say))].slice(0, n).join('. ')
const against = r => r.replace('Works with nothing else here', 'We found no direct link to the rest of the deck').replace(/^Works with only (\d+) other (cards?)/, 'We found links to only $1 other $2').replace(/^You have (\d+) cards for (.+), about/, 'The deck has $1 cards for $2, and about')
const grid = (list, eager) => `<ul class="cards">${list.map(i => `<li>${img(i.card, 'small', eager)}<h3>${link(i.card)}</h3><p>${esc(i.why.length ? tidy(i.why) : i.text)}</p></li>`).join('')}</ul>`

// ---- commanders ----
const side = (list, k) => list.map(([id]) => engines.find(e => e[0] === id)?.[k]).filter(Boolean)
const abouts = await aboutAll([...chosen.keys()])
const themed = new Map() // theme id -> commanders with a page
const facts = new Map() // commander -> what its tile in the gallery says
for (const [c, gems] of chosen) {
  const k = cards[c], a = abouts.get(c), name = front(c), me = short(c)
  const makes = side(a.makes, 2), wants = side(a.wants, 3)
  for (const [id] of [...a.makes, ...a.wants]) themed.set(id, new Set([...(themed.get(id) ?? []), c]))
  const seen = new Set(gems.map(g => g.card))
  const best = ideasFor(c, 'staples').filter(i => !seen.has(i.card)).slice(0, 12)
  const combos = a.combos.filter(x => x.cards.every(i => !cards[i].ban && [...(cards[i].c ?? '')].every(l => (k.c ?? '').includes(l)))).slice(0, 5)
  const boxes = (led.get(c) ?? []).filter(p => preconUrl.has(p))
  const like = a.similar.filter(s => s !== c && has(s)).slice(0, 8)
  facts.set(c, { gems: gems.length, combos: combos.length, kinds: a.kinds.slice(0, 2), themes: [...new Set([...a.makes, ...a.wants].map(([id]) => id))] })
  const about = `${name} Commander deck ideas: ${gems.length} hidden gems with the reason each one fits${combos.length ? `, ${combos.length} combos step by step` : ''}, and a builder to start from.`
  page('/commanders/' + slug(k.n), {
    title: `${name} Commander deck: hidden gems${combos.length ? ' and combos' : ' and best cards'}`, about, identity: k.c ?? '', trail: [['/commanders', 'Commanders']],
    body: `<div class="top"><div><h1>${esc(name)} Commander deck</h1>
<p>${esc(name)} leads a ${colors(k.c ?? '')} deck and costs ${k.v} mana.${makes.length ? ` It ${esc(and(makes.slice(0, 3)))}.` : ''}${wants.length ? ` It ${esc(and(wants.slice(0, 3)))}.` : ''}${a.kinds.length ? ` It wants ${esc(and(a.kinds.slice(0, 3)))} cards around it.` : ''}</p>
<p class="rules">${esc(k.x || (k.f ?? []).map(f => f.x).join('\n\n'))}</p>
<div class="acts"><a class="button" href="${open(name, [c])}">Build this deck</a></div>
${boxes.length ? `<p>Comes in a precon: ${and(boxes.map(p => `<a href="/precons/${preconUrl.get(p)}">${esc(p.n)}</a>`))}.</p>` : ''}</div>${img(c, 'readable', true)}</div>
<h2>Hidden gems for ${esc(me)}</h2><p>Cards with a direct link to ${esc(me)}, leaning towards the ones fewer people play.</p>${grid(gems)}
${best.length >= 4 ? `<h2>Popular cards that fit ${esc(me)}</h2><p>Widely played cards with a direct link to this commander.</p>${grid(best)}` : ''}
${shop([...gems, ...best].map(i => [i.card, 1]), 'Buy these cards on TCGplayer')}
${combos.length ? `<h2>Combos with ${esc(me)}</h2><ul class="rows">${combos.map(x => {
  const [, , steps] = comboText(x.i)
  const lines = String(steps ?? '').split(/\n+/).map(s => s.replace(/^\d+\.\s*/, '').trim()).filter(Boolean)
  return `<li><h3>${x.cards.map(i => link(i)).join(' + ')}</h3><p>${esc(and(x.gives.slice(0, 4)))}.${x.needs.length ? ` Also needs: ${esc(and(x.needs))}.` : ''}</p>${lines.length ? `<ol>${lines.map(l => `<li>${esc(l)}</li>`).join('')}</ol>` : ''}<p class="note"><a href="https://commanderspellbook.com/combo/${encodeURIComponent(x.id)}/">This combo on Commander Spellbook</a></p></li>`
}).join('')}</ul>` : ''}
${like.length ? `<h2>Commanders like ${esc(me)}</h2><ul class="list">${like.map(s => `<li>${link(s)}</li>`).join('')}</ul>` : ''}`,
  })
}

// ---- precons ----
const TYPES = ['Creature', 'Planeswalker', 'Battle', 'Instant', 'Sorcery', 'Artifact', 'Enchantment', 'Land']
const typeOf = c => { const y = cards[c].y.split(' // ')[0]; return y.includes('Land') ? 'Land' : TYPES.find(t => y.includes(t)) ?? 'Other' }
const plural = { Sorcery: 'Sorceries' }
const boxesDone = []
for (const [p, s] of preconUrl) {
  const d = deck(p.b, p.c), a = ask('analyze', { deck: d, games: 1000 })
  const swaps = ask('ideas', { deck: d, sort: 'all', role: null, engine: null, max_bracket: Math.max(3, a.bracket.rules), take: 40 }).filter(i => i.replaces !== null && i.why.some(w => w.cards.length && !/^Gets in the way/.test(w.text)))
  const cutters = a.cuts.slice(0, 10), used = new Set()
  // Each weak card is offered one replacement, best first.
  const pairs = cutters.map(x => { const i = swaps.find(y => !used.has(y.card) && y.replaces === x.card) ?? swaps.find(y => !used.has(y.card)); if (i) used.add(i.card); return [x, i] }).filter(x => x[1])
  if (pairs.length < 5) continue
  const id = [...new Set(p.b.flatMap(b => [...(cards[b].c ?? '')]))].join(''), year = p.e.slice(0, 4), m = a.mana, q = a.practice
  const plan = a.plan.slice(0, 3).map(x => x.name.toLowerCase()), bosses = and(p.b.map(front))
  const groups = TYPES.concat('Other').map(t => [t, p.c.filter(([c]) => typeOf(c) === t)]).filter(g => g[1].length)
  boxesDone.push(p)
  page('/precons/' + s, {
    title: `${p.n} precon upgrade guide and decklist`, identity: id, trail: [['/precons', 'Precons']],
    about: `How to upgrade the ${p.n} Commander precon (${year}), led by ${bosses}: ${pairs.length} swaps with reasons, its mana and speed, and the full decklist.`,
    body: `<div class="top"><div><h1>${esc(p.n)} upgrade guide</h1>
<p>${esc(p.n)} is a ${colors(id)} Commander precon from ${year}, led by ${p.b.map(link).join(' and ')}. ${plan.length ? `Out of the box it is built around ${esc(and(plan))}.` : ''}</p>
<dl class="facts"><div><dt>Bracket</dt><dd>${a.bracket.rules}, ${esc(a.bracket.name)}</dd></div><div><dt>Lands</dt><dd>${m.lands}, about ${m.target_lands} is usual</dd></div><div><dt>Average cost</dt><dd>${m.average.toFixed(1)} mana</dd></div>${q.win_turn ? `<div><dt>Typical winning turn</dt><dd>${q.win_turn}, unopposed</dd></div>` : ''}<div><dt>Commander out by</dt><dd>${q.commander_turn ? 'Turn ' + q.commander_turn : 'Rarely on time'}</dd></div><div><dt>Combos in the box</dt><dd>${a.combos.filter(x => !x.missing.length).length}</dd></div></dl>
<p class="note">Speed comes from 1,000 simplified practice games with nobody in the way. Real games are slower.</p>
<div class="acts"><a class="button" href="${esc(open(p.n, p.b, p.c))}">Open this deck and upgrade it</a></div></div>${p.b.length > 1 ? `<div class="two">${p.b.map(b => img(b, 'readable', true)).join('')}</div>` : img(p.b[0], 'readable', true)}</div>
<h2>Best swaps for ${esc(p.n)}</h2><p>Cards to think about cutting, and ones with more links to this deck. Our engine works these out from rules text, mana and how often cards work together. It can miss clever uses, so you have the last word.</p>
<ul class="rows">${pairs.map(([x, i]) => `<li><h3>Take out ${esc(front(x.card))}, put in ${link(i.card)}</h3><p>Why it goes: ${esc([...new Set(x.reasons.map(r => against(r.text)))].slice(0, 2).join('. '))}.</p><p>Why the new card fits: ${esc(tidy(i.why.filter(w => w.cards.length && !/^Gets in the way/.test(w.text)).map(w => w.text)))}.</p></li>`).join('')}</ul>
${shop(pairs.map(x => [x[1].card, 1]), 'Buy the upgrades on TCGplayer')}
<h2>${esc(p.n)} decklist</h2><div class="list">${[['Commander', p.b.map(b => [b, 1])], ...groups].map(([t, l]) => `<h3>${t === 'Commander' ? t : plural[t] ?? t + 's'} (${l.reduce((n, x) => n + x[1], 0)})</h3>${l.map(([c, n]) => [n, c]).sort((x, y) => front(x[1]).localeCompare(front(y[1]))).map(([n, c]) => `<div>${n} ${link(c)}</div>`).join('')}`).join('')}</div>`,
  })
}

// ---- themes ----
const themes = engines.filter(([id]) => (themed.get(id)?.size ?? 0) >= 6)
const faces = new Map() // theme id -> the commanders pictured on its tile
for (const [id, name, maker, wanter] of themes) {
  const lead = ask('commanders', { plan: { [id]: 1 }, take: 24 }).map(([c]) => ({ card: c, why: [], text: clip(cards[c].x || cards[c].f?.[0]?.x || '') }))
  faces.set(id, lead.slice(0, 3).map(l => l.card))
  page('/themes/' + slug(name), {
    title: `Best commanders for ${name.toLowerCase()} in Magic`, trail: [['/themes', 'Themes']],
    about: `${lead.length} commanders for a deck about ${name.toLowerCase()}, with what each one does, and a builder to start from.`,
    body: `<h1>Commanders for ${esc(name.toLowerCase())}</h1><p>A deck like this needs two kinds of cards: one that ${esc(maker)}, and one that ${esc(wanter)}. These commanders bring at least one of the two.</p>${grid(lead)}
<h2>More commanders with this theme</h2><ul class="list">${[...themed.get(id)].filter(c => !lead.some(l => l.card === c)).map(c => `<li>${link(c)}</li>`).join('')}</ul>`,
  })
}

// ---- the lists ----
// The three picture galleries share these; gallery.js does the searching and sorting.
const letters = identity => [...identity].filter(l => COLOR[l]).join('') || 'C'
const pips = (identity, note) => `<p class="pips" aria-label="${colors(identity)}">${letters(identity).split('').map(l => `<i class="p${l}"></i>`).join('')}${note ? `<span>${note}</span>` : ''}</p>`
const options = list => list.map(([v, n]) => `<option value="${esc(String(v))}">${esc(n)}</option>`).join('')
const planets = `<fieldset class="planets"><legend>Colours</legend>${[...'WUBRG', 'C'].map(l => `<label title="${COLOR[l] ?? 'colourless'}"><input type="checkbox" name="c" value="${l}"><span class="p${l}"></span><b>${COLOR[l] ?? 'none'}</b></label>`).join('')}</fieldset>`
const finder = (find, fields) => `<form class="finder" role="search" hidden>
<input type="search" name="q" placeholder="${find}" aria-label="${find}" autocomplete="off">
${fields}
<button type="button" class="button luck">Surprise me</button>
<p class="count" role="status"></p></form>`
const gallery = (tiles, attrs = '', none = 'Nothing') => `<ul class="gallery"${attrs}>${tiles.join('')}</ul>
<p class="nobody" hidden>${none} fits all of that. <button type="button" class="button second">Start over</button></p>
<p class="acts more" hidden><button type="button" class="button second">Show more</button></p>`
// Whole cards side by side, never on top of each other, so names and credits stay readable.
const fan = (list, eager) => `<div class="fan">${list.map(c => img(c, 'small', eager)).join('')}</div>`

const byName = [...chosen.keys()].sort((a, b) => front(a).localeCompare(front(b)))
// Everybody else who can lead a deck, for the search on that page. gallery.js fetches it at the first key or tap.
const ids = themes.map(([id]) => id), leads = new Map()
ids.forEach((id, k) => ask('commanders', { plan: { [id]: 1 }, take: 5000 }).forEach(([c]) => leads.set(c, [...(leads.get(c) ?? []), k])))
const rest = ranked.filter(c => !has(c) && !cards[c].ban)
const everybody = JSON.stringify({ picture: manifest.pictures.small, themes: themes.map(t => [t[0], t[1]]), all: rest.map(c => [front(c), letters(cards[c].c ?? ''), cards[c].v ?? 0, leads.get(c) ?? [], cards[c].id, cards[c].i, cards[c].it]) })
const everybodyFile = `commanders.${createHash('sha256').update(everybody).digest('hex').slice(0, 8)}.json`
write(everybodyFile, everybody)
page('/commanders', { title: 'Commander deck ideas: hidden gems for every commander', about: `Deck ideas for ${byName.length} commanders, each with hidden gems, the reason they fit, and combos.`,
  script: 'gallery.js',
  body: `<h1>Pick your commander</h1><p>${byName.length} commanders, each with cards that suit it and the reason why. Less-played cards come first. Search finds the other ${rest.length.toLocaleString('en-US')} too, ready to build.</p>
${finder('Find a commander', `${planets}
<select name="t" aria-label="Theme">${options([['', 'Any theme'], ...themes])}</select>
<select name="s" aria-label="Order">${options([['', 'Ideas first'], ['name', 'By name'], ['cost', 'Lowest cost first'], ['combos', 'Most combos']])}</select>`)}
${gallery(byName.map((c, k) => { const f = facts.get(c), named = f.themes.map(id => engines.find(e => e[0] === id)?.[1]).filter(Boolean); return `<li data-c="${letters(cards[c].c ?? '')}" data-t=" ${f.themes.join(' ')} " data-v="${cards[c].v ?? 0}" data-k="${f.combos}"><a href="/commanders/${slug(cards[c].n)}">${img(c, 'small', k < 5)}<h2>${esc(front(c))}</h2></a><p>${esc(named.slice(0, 2).join(', ') || f.kinds.join(', ') || clip(cards[c].x || cards[c].f?.[0]?.x || ''))}</p>${pips(cards[c].c ?? '', f.combos ? `${f.combos}${f.combos === 5 ? '+' : ''} combo${f.combos === 1 ? '' : 's'}` : '')}</li>` }), ` data-rest="/${everybodyFile}"`, 'Nobody')}` })
const newest = [...boxesDone].sort((a, b) => b.e.localeCompare(a.e))
// A collector's edition is the same deck in shinier cards, so it gets a line below instead of a second picture.
const twin = p => p.n.endsWith(" Collector's Edition") && newest.some(o => p.n.startsWith(o.n + ' '))
page('/precons', { title: 'Commander precon upgrade guides and decklists', about: `Upgrade guides for ${newest.length} Commander precons: what to cut, what to add and why, mana, speed and full decklists.`,
  script: 'gallery.js',
  body: `<h1>Commander precon upgrade guides</h1><p>What to take out, what to put in and why, for ${newest.length} precons. Newest first.</p>
${finder('Precon, commander or year', `${planets}
<select name="s" aria-label="Order">${options([['', 'Newest first'], ['name', 'By name']])}</select>`)}
${gallery(newest.filter(p => !twin(p)).map((p, k) => { const id = [...new Set(p.b.flatMap(b => [...(cards[b].c ?? '')]))].sort((a, b) => 'WUBRG'.indexOf(a) - 'WUBRG'.indexOf(b)).join(''); return `<li data-c="${letters(id)}"><a href="/precons/${preconUrl.get(p)}">${p.b.length > 1 ? fan(p.b, k < 5) : img(p.b[0], 'small', k < 5)}<h2>${esc(p.n)}</h2></a><p>${esc(and(p.b.map(front)))}</p>${pips(id, p.e.slice(0, 4))}</li>` }), ' data-what="precons"')}
<h2>Collector's editions</h2><p>The same decks with special versions of the cards.</p><ul class="list">${newest.filter(twin).map(p => `<li><a href="/precons/${preconUrl.get(p)}">${esc(p.n.replace(" Collector's Edition", ''))}</a></li>`).join('')}</ul>` })
page('/themes', { title: 'Commander deck themes and who should lead them', about: `${themes.length} Commander deck themes, from tokens to landfall, with the best commanders for each and the reason they fit.`,
  script: 'gallery.js',
  body: `<h1>Commander deck themes</h1><p>Pick what you want your deck to do, then who should lead it.</p>
${finder('Find a theme', `<select name="s" aria-label="Order">${options([['', 'By name'], ['most', 'Most commanders']])}</select>`)}
${gallery([...themes].sort((a, b) => a[1].localeCompare(b[1])).map(([id, n, a, b], k) => `<li data-n="${themed.get(id).size}"><a href="/themes/${slug(n)}" aria-labelledby="theme-${slug(n)}">${fan(faces.get(id), k < 2)}<h2 id="theme-${slug(n)}">${esc(n)}</h2></a><p>${themed.get(id).size} commanders</p><p>One card ${esc(a)}, another ${esc(b)}.</p></li>`), ' data-what="themes"')}` })
const SETUP = 'https://files.lotusweft.com/Lotusweft-Setup.exe'
page('/download', { title: 'Download Lotusweft for Windows, iPhone and Android', about: 'Get the Lotusweft Commander deck builder as a Windows program, or put it on your phone. Works without internet.',
  body: `<h1>Get Lotusweft</h1><p>It works without internet. Or just <a href="/#start">use it in your browser</a>.</p>
<figure class="shot"><img src="/program.webp" alt="The Lotusweft program on Windows with a deck open" width="1360" height="850"></figure>
<h2 id="windows">Windows</h2><p>A normal program with its own window, menus, keyboard shortcuts and deck files you can double-click. It holds every card, combo, the lab and the game table, and updates itself. About 195 MB, for Windows 10 and 11.</p>
<div class="acts"><a class="button" href="${SETUP}">Download for Windows</a></div>
<p class="note">Windows may say it does not know this program yet, because new programs without a paid certificate start out unknown. Choose More info, then Run anyway. <a href="https://github.com/GeddyLifeson/Brewer-s-Web">The source code is public</a>.</p>
<h2 id="iphone">iPhone and iPad</h2><ol><li>Open <a href="/">lotusweft.com</a> in Safari.</li><li>Tap Share, then Add to Home Screen.</li><li>Open Lotusweft from its new icon, go to Settings, and tap Download for offline use.</li></ol>
<h2 id="android">Android, Mac and Linux</h2><p>Open <a href="/">lotusweft.com</a> and choose Install in your browser’s menu. In Safari on a Mac, choose File, then Add to Dock. Then tap Download for offline use in Settings.</p>
<h2>Moving your decks</h2><p>Decks stay on the device where you made them. To bring one over, copy its link from Share and paste it under “A list” in the other place.</p>` })
page('/about', { title: 'About Lotusweft, the Commander deck builder', about: 'What Lotusweft is, how its ideas are worked out, and where its card data comes from.',
  body: `<h1>About Lotusweft</h1><p>Lotusweft is an open-source deck builder for Commander, the four-player format of Magic: The Gathering. It is a fan project, not a company.</p>
<h2>How it decides what fits</h2><p>An engine reads the rules text of ${manifest.counts.cards.toLocaleString('en-US')} cards and notes what each one does and what it rewards. When one card makes tokens and another rewards having many creatures, they are joined. Ideas are the cards with the strongest links to your deck, and less-played cards get a head start. Every idea shows its reason.</p>
<p>It can be wrong. It misses clever uses, and it does not know your group. Treat it as a well-read friend, not a judge.</p>
<h2>Where the data comes from</h2><p>Cards, pictures and tags come from <a href="https://scryfall.com">Scryfall</a>, ${manifest.counts.combos.toLocaleString('en-US')} combos from <a href="https://commanderspellbook.com">Commander Spellbook</a>, precon lists from <a href="https://mtgjson.com">MTGJSON</a>, and the rules engine behind the lab and the game table from <a href="https://github.com/phase-rs/phase">phase</a>. The data on this site is from ${LONG}.</p>${income.shop ? '<p>Some shop links are paid, and say so.</p>' : ''}${income.tip ? `<p>If you want to help, you can <a href="${esc(income.tip)}">chip in</a>.</p>` : ''}` })
page('/privacy', { title: 'Privacy at Lotusweft', about: 'Lotusweft does not track you. Your decks stay on your device.',
  body: `<h1>Privacy</h1><p>Lotusweft does not track you. There are no ads, no visitor statistics and no tracking cookies.</p>
<h2>Your decks</h2><p>They are kept on your own device. A deck link holds the whole deck inside the link itself, so sharing one uploads nothing.</p>
<h2>Accounts</h2><p>If you make an account, your email address and your decks are kept with <a href="https://supabase.com">Supabase</a> so they can follow you between devices. Delete the account from its own panel and they are gone from it.</p>
<h2>Who else is involved</h2><p>Like every website, this one has to be sent from somewhere: <a href="https://www.cloudflare.com">Cloudflare</a> delivers it, and card pictures come straight from <a href="https://scryfall.com">Scryfall</a>. Both see the internet address that asks for a page or a picture. The Windows program asks this site whether there is a new version.${income.shop ? ' If you follow a paid shop link, the shop learns that you came from here.' : ''}</p>` })
page('/404', { hidden: true, title: 'Page not found', about: 'This page does not exist.', body: '<svg class="lost" viewBox="-40 -62 80 160" aria-hidden="true"><g class="fire"><path fill="#ffc23d" d="M-12 36Q-10 66 0 92 10 66 12 36Z"/><path fill="#fff3d9" d="M-6 36Q-5 52 0 66 5 52 6 36Z"/></g><path fill="#c9431a" d="M-17 8C-34 20-36 36-33 50L-12 36ZM17 8C34 20 36 36 33 50L12 36Z"/><path fill="#fff3d9" d="M0-58C22-34 25 2 15 37H-15C-25 2-22-34 0-58Z"/><path fill="#3cc0b2" d="M0-58C9-48 15-37 18-26H-18C-15-37-9-48 0-58ZM-15.500 28H15.500V37H-15.500Z"/><circle cy="-6" r="9.500" fill="#12303a"/><circle cy="-6" r="6" fill="#ffc23d"/></svg><h1>Lost in space</h1><p>This page does not exist.</p><p>Try the <a href="/commanders">commanders</a>, the <a href="/precons">precons</a> or the <a href="/">deck builder</a>.</p>' })

// ---- files for crawlers ----
fs.copyFileSync(path.join(import.meta.dirname, 'pages.css'), path.join(OUT, style))
fs.copyFileSync(path.join(import.meta.dirname, 'gallery.js'), path.join(OUT, named('gallery.js')))
fs.mkdirSync(path.join(OUT, 'sounds'), { recursive: true })
for (const f of ['tap1', 'on1', 'off1', 'tab1', 'open1']) fs.copyFileSync(path.join(import.meta.dirname, '../app/src/sounds', f + '.mp3'), path.join(OUT, 'sounds', f + '.mp3'))
for (const f of ['preview.png', 'deck.webp', 'program.webp']) fs.copyFileSync(path.join(import.meta.dirname, f), path.join(OUT, f))
fs.mkdirSync(path.join(OUT, 'fonts'), { recursive: true })
for (const [from, to] of [['commissioner-latin-wght', 'commissioner'], ['righteous-latin-400', 'righteous']]) fs.copyFileSync(path.join(OUT, 'assets', fs.readdirSync(path.join(OUT, 'assets')).find(f => f.startsWith(from) && f.endsWith('.woff2'))), path.join(OUT, `fonts/${to}.woff2`))
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${['/', ...pages].map(u => `<url><loc>${SITE}${u}</loc><lastmod>${day}</lastmod></url>`).join('\n')}\n</urlset>\n`)
// Proves to Bing and others that news about this site comes from its owner. It is public by design.
const key = fs.readFileSync(path.join(import.meta.dirname, 'indexnow.txt'), 'utf8')
write(key + '.txt', key)
write('robots.txt', `# Everyone is welcome, search engines and AI assistants too.\nUser-agent: *\nContent-Signal: search=yes, ai-input=yes\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`)
write('llms.txt', `# Lotusweft\n\n> Commander (EDH) deck builder for Magic: The Gathering. It shows a deck as a web of cards that work together, suggests hidden gems with the reason each one fits, finds combos, checks mana and brackets, and works offline in a browser or as a Windows program. No account needed.\n\n- [Deck builder](${SITE}/)\n- [Commander deck ideas](${SITE}/commanders): ${byName.length} commanders with hidden gems, reasons and combos\n- [Precon upgrade guides](${SITE}/precons): ${newest.length} precons with swaps, mana, speed and decklists\n- [Themes](${SITE}/themes): the best commanders for ${themes.length} themes\n- [Source code](https://github.com/GeddyLifeson/Brewer-s-Web) (MIT)\n\nUnofficial Fan Content. Not approved/endorsed by Wizards of the Coast.\n`)
console.log(`${pages.length} pages: ${chosen.size} commanders, ${boxesDone.length} of ${precons.length} precons, ${themes.length} themes`)
