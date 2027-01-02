// The picture galleries (commanders, precons, themes): filters what is already on the page, and remembers the choice in the address.
const form = document.querySelector('.finder'), list = document.querySelector('.gallery')
let all = [...list.children]
const more = document.querySelector('.more'), nobody = document.querySelector('.nobody'), count = form.querySelector('.count')
const plain = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
const words = new Map(all.map(li => [li, plain(li.textContent)]))
const STEP = 60
const what = list.dataset.what ?? 'commanders', selects = [...form.querySelectorAll('select')]
const name = li => li.querySelector('h2').textContent
const ORDER = { cost: (a, b) => a.dataset.v - b.dataset.v, combos: (a, b) => b.dataset.k - a.dataset.k, most: (a, b) => b.dataset.n - a.dataset.n, name: (a, b) => name(a).localeCompare(name(b)) }
let room = STEP, fits = all

const quiet = localStorage.getItem('sound') === 'off'
const sounds = {}
const play = name => {
  if (quiet) return
  const a = (sounds[name] ??= new Audio(`/sounds/${name}1.mp3`))
  a.volume = 0.8
  a.currentTime = 0
  a.play().catch(() => {})
}
const calm = localStorage.getItem('still') || matchMedia('(prefers-reduced-motion: reduce)').matches

const show = () => {
  all.forEach(li => (li.hidden = true))
  fits.slice(0, room).forEach(li => (li.hidden = false))
  more.hidden = fits.length <= room
  nobody.hidden = fits.length > 0
  count.textContent = fits.length === all.length ? '' : `${fits.length} of ${all.length} ${what}`
}
const starts = (li, q) => q.every(w => (' ' + plain(name(li))).includes(' ' + w))
const find = first => {
  const f = new FormData(form), q = plain(f.get('q')).split(/\s+/).filter(Boolean), c = f.getAll('c'), t = f.get('t') ?? '', s = f.get('s') ?? ''
  // Picking colours means a deck in exactly those colours.
  fits = all.filter(li => (!c.length || (li.dataset.c.length === c.length && c.every(l => li.dataset.c.includes(l)))) && (!t || li.dataset.t.includes(` ${t} `)) && q.every(w => words.get(li).includes(w)))
  if (ORDER[s]) fits = [...fits].sort(ORDER[s])
  // Names with a word that starts that way come before names that only contain it.
  else if (q.length) fits = [...fits].sort((x, y) => starts(y, q) - starts(x, q))
  const put = () => (list.append(...fits), show())
  const address = new URLSearchParams([['q', f.get('q').trim()], ['c', c.join('')], ['t', t], ['s', s]].filter(x => x[1]))
  history.replaceState(null, '', address.size ? '?' + address : location.pathname)
  put()
  // Not a view transition: those swallow a second tap that comes quickly.
  if (!first && !calm) fits.slice(0, 12).forEach((li, k) => li.animate([{ opacity: 0, scale: 0.85, rotate: '-3deg' }, {}], { duration: 260, delay: k * 18, easing: 'cubic-bezier(.3, 1.6, .5, 1)', fill: 'backwards' }))
}
const was = new URLSearchParams(location.search)
form.q.value = was.get('q') ?? ''
for (const box of form.querySelectorAll('[name=c]')) box.checked = (was.get('c') ?? '').includes(box.value)
// An address naming a choice this page lacks falls back to the first one.
for (const pick of selects) pick.value = was.get(pick.name) ?? '', pick.selectedIndex < 0 && (pick.selectedIndex = 0)
form.hidden = false
find(true)

// The commanders without a page of their own join at the first key or tap, and open in the builder.
let asked
const join = () => asked ??= list.dataset.rest && fetch(list.dataset.rest).then(r => (r.ok ? r.json() : Promise.reject())).then(({ picture, themes, all: others }) => {
  const box = document.createElement('template')
  all = all.concat(others.map(([name, c, v, t, id, art, stamp]) => {
    box.innerHTML = `<li data-c="${c}" data-t=" ${t.map(k => themes[k][0]).join(' ')} " data-v="${v}" data-k="0"><a><img width="488" height="680" loading="lazy"><h2></h2></a><p></p><p class="pips">${[...c].map(l => `<i class="p${l}"></i>`).join('')}<span>Build it</span></p></li>`
    const li = box.content.firstChild, img = li.querySelector('img'), n = new TextEncoder().encode(name)
    img.alt = name + ' Magic card'
    img.src = picture.replace('{side}', 'front').replace('{a}', art[0]).replace('{b}', art[1]).replace('{id}', art).replace('{stamp}', stamp)
    li.querySelector('h2').textContent = name
    li.querySelector('p').textContent = t.slice(0, 2).map(k => themes[k][1]).join(', ')
    li.querySelector('a').href = '/#d=' + btoa(String.fromCharCode(1, 1, n.length, ...n, 1, ...id.replaceAll('-', '').match(/../g).map(x => parseInt(x, 16)))).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
    words.set(li, plain(li.textContent))
    return li
  }))
  find(true)
}).catch(() => (asked = undefined))
if (location.search) join()

let wait
form.addEventListener('submit', e => e.preventDefault())
form.addEventListener('focusin', join)
form.addEventListener('input', e => {
  join()
  room = STEP
  // Colourless means no colours at all.
  if (e.target.name === 'c' && e.target.checked) for (const box of form.querySelectorAll('[name=c]')) if ((box.value === 'C') !== (e.target.value === 'C')) box.checked = false
  if (e.target.type === 'checkbox') play(e.target.checked ? 'on' : 'off')
  else if (e.target.tagName === 'SELECT') play('tab')
  clearTimeout(wait)
  e.target.type === 'search' ? (wait = setTimeout(() => find(true), 120)) : find()
})
more.onclick = () => (join(), (room += STEP), play('tap'), show())
nobody.querySelector('button').onclick = () => (form.reset(), form.querySelectorAll('input').forEach(i => (i.type === 'checkbox' ? (i.checked = false) : (i.value = ''))), selects.forEach(pick => (pick.value = '')), play('tab'), find())
form.querySelector('.luck').onclick = () => {
  const one = (fits.length ? fits : all)[Math.floor(Math.random() * (fits.length || all.length))]
  play('open')
  setTimeout(() => (location.href = one.querySelector('a').href), calm ? 0 : 380)
  form.querySelector('.luck').classList.add('go')
}
