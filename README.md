# Lotusweft

Build Commander decks as a web of cards that work together. Works offline. Use it in the browser, install it on a phone, or [download it for Windows](https://files.lotusweft.com/Lotusweft-Setup.exe). Decks stay on your device, unless you choose to make an account.

**Open it:** https://lotusweft.com/

On an iPhone: open the link in Safari, tap Share, then Add to Home Screen.

## What it does

- **The web.** Cards that work together are joined. Drag cards, junctions and your own tags, make named areas, and light up one card's links.
- **Ideas.** An endless list that fits your deck, hidden gems first, each with the reason it fits and what it could replace.
- **Combos.** Every combo Commander Spellbook knows, with steps, odds and what stops it.
- **The lab.** Plays cards with a full rules engine to look for loops, including unknown ones. "Not proven" does not mean "not a combo".
- **Numbers.** Bracket, mana, speed, ways to win and practice hands.

## How it is made

| Folder | What it is |
|---|---|
| `app/` | The screens (React, TypeScript) |
| `core/` | Our small engine, always on: search, links, odds, ideas (Rust, 1 MB) |
| `lab/` | A thin layer over [phase](https://github.com/phase-rs/phase), loaded only when you open the lab or let the bots play. `lab/build.sh` rebuilds it |
| `table/` | The game table: phase's own game screen with our entry page, cards, sounds and colours. The one change to phase itself is `table/fair.patch`, which stops computer players from seeing hidden cards and makes them use their cards at a table of three or four. `table/build.sh` rebuilds it, and [its licences](table/built/THIRD-PARTY.txt) are beside it |
| `downloads/` | Hands out the Windows program at files.lotusweft.com. `downloads/publish.sh` puts a new one there |
| `data-job/` | Turns public card data into the files the app reads, once a day |

Run it:

```sh
python3 data-job/build.py                                       # card data, a few minutes
cd app && npm ci && npm run dev
```

`./build-core.sh` rebuilds the small engine. `lab/build.sh` rebuilds `lab/built`.

Tests: `python3 -m unittest` in `data-job/`, `cargo test --release` in `core/`.

## Thanks

Card data, pictures and tags: [Scryfall](https://scryfall.com). Combos: [Commander Spellbook](https://commanderspellbook.com). Precon lists: [MTGJSON](https://mtgjson.com). Rules engine, game table and computer players: [phase](https://github.com/phase-rs/phase). Land and colour numbers: Frank Karsten's published work. None of them endorse this project. Licences are in [THIRD-PARTY.txt](THIRD-PARTY.txt).

Our own code is [MIT](LICENSE).

Lotusweft is unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.
