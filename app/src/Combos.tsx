// Commander Spellbook writes results in players' shorthand. This puts them in plain words for showing; the data stays as it is.
const PLAIN: [RegExp, string][] = [
  [/(creature|artifact) ETB/i, '$1s entering the battlefield'],
  [/(creature|artifact) LTB/i, '$1s leaving the battlefield'],
  [/\bETB\b/, 'entering triggers'],
  [/\bLTB\b/, 'leaving triggers'],
  [/storm count/i, 'spells cast this turn (storm)'],
  [/magecraft triggers/i, 'triggers from casting or copying instants and sorceries'],
  [/landfall triggers/i, 'triggers from lands entering'],
  [/self-mill/i, 'cards from your library to your graveyard'],
  [/\bmill\b/i, 'cards from library to graveyard'],
  [/looting/i, 'draw-then-discard (looting)'],
  [/rummaging/i, 'discard-then-draw (rummaging)'],
  [/blinking( of)?/i, 'exile and return of'],
]
export const plainGain = (g: string) => PLAIN.reduce((s, [from, to]) => s.replace(from, to), g).replace(/exile and return of$/, 'exile and return of cards')
