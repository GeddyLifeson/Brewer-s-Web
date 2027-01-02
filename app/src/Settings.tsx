import { useEffect, useState } from 'react'
import { useStatus } from './engine'
import { GetApp } from './Install'
import { Sheet } from './pieces'
import { program } from './program'
import income from '../../pages/income.json'
import { setting, useStore } from './store'

export function About({ close }: { close: () => void }) {
  const { size, light, sound } = useStore()
  const m = useStatus().manifest
  const [still, setStill] = useState(document.documentElement.dataset.still !== undefined)
  const move = (calm: boolean) => {
    setStill(calm)
    document.documentElement.toggleAttribute('data-still', calm)
    calm ? localStorage.setItem('still', '1') : localStorage.removeItem('still')
  }
  const [room, setRoom] = useState('')
  useEffect(() => void navigator.storage?.estimate?.().then(e => setRoom(`${Math.round((e.usage ?? 0) / 1e6)} MB used on this device.`)), [])
  return (
    <Sheet title="Settings and credits" close={close}>
      <section>
        <h3>Pictures</h3>
        <div className="chips">
          <button aria-pressed={size === 'small'} onClick={() => setting('size', 'small')}>Small, less data</button>
          <button aria-pressed={size === 'readable'} onClick={() => setting('size', 'readable')}>Readable</button>
        </div>
      </section>
      <section>
        <h3>Light</h3>
        <div className="chips">{[['auto', 'Like my device'], ['day', 'Day'], ['night', 'Night']].map(([v, n]) => <button key={v} aria-pressed={light === v} onClick={() => setting('light', v)}>{n}</button>)}</div>
      </section>
      <section>
        <h3>Sounds</h3>
        <div className="chips"><button aria-pressed={sound === 'on'} onClick={() => setting('sound', 'on')}>Quiet orchestra</button><button aria-pressed={sound === 'off'} onClick={() => setting('sound', 'off')}>Silent</button></div>
        <h3>Movement</h3>
        <div className="chips"><button aria-pressed={!still} onClick={() => move(false)}>Everything moves</button><button aria-pressed={still} onClick={() => move(true)}>Calm</button></div>
        <p><button className="link" onClick={() => (localStorage.removeItem('toured'), localStorage.removeItem('hints'), close())}>Show the tour and hints again</button></p>
      </section>
      {matchMedia('(pointer: fine)').matches && (
        <section>
          <h3>Keys</h3>
          <p>Type any letter to add a card or find one. <kbd>/</kbd> searches, <kbd>1</kbd> to <kbd>9</kbd> switch tabs, <kbd>Ctrl Z</kbd> undoes and <kbd>Ctrl Y</kbd> redoes. In Ideas, the right arrow adds, left passes and up keeps it as a maybe. Right-click a card for everything else. <kbd>?</kbd> opens this.</p>
        </section>
      )}
      <section>
        <h3>{program ? 'The program' : 'Get the app'}</h3>
        {program ? <p>Everything works without internet. New cards and new versions arrive by themselves when you are online.</p> : <GetApp />}
        <p>{room}</p>
      </section>
      <section>
        <h3>Thanks to</h3>
        <p><a href="https://scryfall.com">Scryfall</a> for card data, pictures and tags. <a href="https://commanderspellbook.com">Commander Spellbook</a> for the known combos. <a href="https://mtgjson.com">MTGJSON</a> for the precon lists. <a href="https://github.com/phase-rs/phase">phase</a> for the rules engine in the lab. <a href="https://versilian-studios.com/vsco-community/">Versilian Studios</a> for the recorded orchestra. Frank Karsten’s published work for the land and colour numbers. <a href="./THIRD-PARTY.txt">All licences</a>.</p>
        {m && <p>Data from {new Date(m.built).toLocaleDateString()}: {m.counts.cards.toLocaleString()} cards and {m.counts.combos.toLocaleString()} combos.</p>}
      </section>
      <section>
        <h3>The small print</h3>
        <p>Lotusweft is unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.</p>
        <p>No ads and no tracking.{income.shop && ' Some shop links are paid: the shop gives us a share when you buy, at no cost to you.'} Your decks stay on this device. If you make an account, they are also saved there, with your email address, until you delete them. The code is open under the MIT licence.</p>
      </section>
    </Sheet>
  )
}
