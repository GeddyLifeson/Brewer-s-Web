// The picture galleries (commanders, precons, themes): filters what is already on the page, and remembers the choice in the address.
const form = document.querySelector('.finder'), list = document.querySelector('.gallery'), all = [...list.children]
const more = document.querySelector('.more'), nobody = document.querySelector('.nobody'), count = form.querySelector('.count')
const words = new Map(all.map(li => [li, li.textContent.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')]))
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
const find = first => {
  const f = new FormData(form), q = f.get('q').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/\s+/).filter(Boolean), c = f.getAll('c'), t = f.get('t') ?? '', s = f.get('s') ?? ''
  // Picking colours means a deck in exactly those colours.
  fits = all.filter(li => (!c.length || (li.dataset.c.length === c.length && c.every(l => li.dataset.c.includes(l)))) && (!t || li.dataset.t.includes(` ${t} `)) && q.every(w => words.get(li).includes(w)))
  if (ORDER[s]) fits = [...fits].sort(ORDER[s])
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

let wait
form.addEventListener('submit', e => e.preventDefault())
form.addEventListener('input', e => {
  room = STEP
  // Colourless means no colours at all.
  if (e.target.name === 'c' && e.target.checked) for (const box of form.querySelectorAll('[name=c]')) if ((box.value === 'C') !== (e.target.value === 'C')) box.checked = false
  if (e.target.type === 'checkbox') play(e.target.checked ? 'on' : 'off')
  else if (e.target.tagName === 'SELECT') play('tab')
  clearTimeout(wait)
  e.target.type === 'search' ? (wait = setTimeout(() => find(true), 120)) : find()
})
more.onclick = () => ((room += STEP), play('tap'), show())
nobody.querySelector('button').onclick = () => (form.reset(), form.querySelectorAll('input').forEach(i => (i.type === 'checkbox' ? (i.checked = false) : (i.value = ''))), selects.forEach(pick => (pick.value = '')), play('tab'), find())
form.querySelector('.luck').onclick = () => {
  const one = (fits.length ? fits : all)[Math.floor(Math.random() * (fits.length || all.length))]
  play('open')
  setTimeout(() => (location.href = one.querySelector('a').href), calm ? 0 : 380)
  form.querySelector('.luck').classList.add('go')
}
