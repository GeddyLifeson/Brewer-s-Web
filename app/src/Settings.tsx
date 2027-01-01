import { useEffect, useState } from 'react'
import { useStatus } from './engine'
import { Sheet } from './pieces'
import { setting, useStore } from './store'

export function About({ close }: { close: () => void }) {
  const { size, light, sound } = useStore()
  const m = useStatus().manifest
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
        <div className="chips"><button aria-pressed={sound === 'on'} onClick={() => setting('sound', 'on')}>Quiet card sounds</button><button aria-pressed={sound === 'off'} onClick={() => setting('sound', 'off')}>Silent</button></div>
        <p><button className="link" onClick={() => (localStorage.removeItem('toured'), localStorage.removeItem('hints'), close())}>Show the tour and hints again</button></p>
      </section>
      <section>
        <h3>Without internet</h3>
        <p>{localStorage.getItem('offline') ? 'The app, the cards and the combos are on this device and work without internet.' : 'Still saving to this device.'} {room}</p>
        <p>On an iPhone, use Share, then Add to Home Screen. Without that, Safari may delete your decks after a week away.</p>
      </section>
      <section>
        <h3>Thanks to</h3>
        <p><a href="https://scryfall.com">Scryfall</a> for card data, pictures and tags. <a href="https://commanderspellbook.com">Commander Spellbook</a> for the known combos. <a href="https://mtgjson.com">MTGJSON</a> for the precon lists. <a href="https://github.com/phase-rs/phase">phase</a> for the rules engine in the lab. Frank Karsten’s published work for the land and colour numbers. <a href="./THIRD-PARTY.txt">All licences</a>.</p>
        {m && <p>Data from {new Date(m.built).toLocaleDateString()}: {m.counts.cards.toLocaleString()} cards and {m.counts.combos.toLocaleString()} combos.</p>}
      </section>
      <section>
        <h3>The small print</h3>
        <p>Brewer’s Web is unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.</p>
        <p>Free, with no accounts and no tracking. Your decks stay on this device. The code is open under the MIT licence.</p>
      </section>
    </Sheet>
  )
}
