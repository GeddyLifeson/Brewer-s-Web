// The questions for somebody who has no idea yet. Each answer adds weight to a plan;
// later questions depend on earlier answers. Written ahead of time: nothing is generated live.
export type Answer = { say: string; plan?: Record<string, number>; next?: string; gems?: boolean; colors?: number | null }
export type Question = { ask: string; answers: Answer[] }

export const START = 'win'
export const QUESTIONS: Record<string, Question> = {
  win: {
    ask: 'How do you like to win?',
    answers: [
      { say: 'Attack with a lot of creatures', plan: { attack: 0.6, tokens: 0.6 }, next: 'swarm' },
      { say: 'Attack with one huge thing', plan: { power: 0.8, attack: 0.4 }, next: 'huge' },
      { say: 'Everybody slowly loses life', plan: { lifeloss: 0.9 }, next: 'drain' },
      { say: 'Find a combo and end it', plan: { untap: 0.5, draw: 0.5 }, next: 'combo' },
      { say: 'Have so much stuff nobody can keep up', plan: { draw: 0.4, bigmana: 0.5 }, next: 'value' },
      { say: 'Make the table play my strange game', plan: { theft: 0.4, instantspeed: 0.3 }, next: 'odd' },
    ],
  },
  swarm: {
    ask: 'Where do all the creatures come from?',
    answers: [
      { say: 'One creature type, all together', next: 'type' },
      { say: 'Tokens, more every turn', plan: { tokens: 1 }, next: 'fate' },
      { say: 'Small creatures with good tricks', plan: { lowpower: 1, counters: 0.4 }, next: 'color' },
      { say: 'They come back from the graveyard', plan: { graveyard: 0.8, reanimation: 0.6 }, next: 'color' },
    ],
  },
  fate: {
    ask: 'What happens to your tokens?',
    answers: [
      { say: 'They attack', plan: { attack: 0.8 }, next: 'color' },
      { say: 'I sacrifice them', plan: { fodder: 1, deaths: 0.8 }, next: 'color' },
      { say: 'They grow', plan: { counters: 0.8 }, next: 'color' },
      { say: 'I just like having them', next: 'color' },
    ],
  },
  type: {
    ask: 'Which creatures?',
    answers: [
      { say: 'Goblins', plan: { goblin: 1 }, next: 'known' },
      { say: 'Elves', plan: { elf: 1 }, next: 'known' },
      { say: 'Zombies', plan: { zombie: 1 }, next: 'known' },
      { say: 'Dragons', plan: { dragon: 1 }, next: 'known' },
      { say: 'Cats, dogs or squirrels', plan: { cat: 0.7, dog: 0.7, squirrel: 0.7 }, next: 'known' },
      { say: 'Something almost nobody plays', plan: { kavu: 0.6, spider: 0.6, homunculus: 0.6, beast: 0.3, fungus: 0.6, crab: 0.6 }, gems: true, next: 'known' },
    ],
  },
  huge: {
    ask: 'How does it get huge?',
    answers: [
      { say: 'Equipment and Auras', plan: { equipment: 0.9, auras: 0.7 }, next: 'color' },
      { say: '+1/+1 counters', plan: { counters: 1 }, next: 'color' },
      { say: 'It already is. I cheat it in', plan: { reanimation: 1, graveyard: 0.5 }, next: 'color' },
      { say: 'A mountain of mana', plan: { bigmana: 1 }, next: 'color' },
    ],
  },
  drain: {
    ask: 'What makes them lose life?',
    answers: [
      { say: 'My creatures dying', plan: { deaths: 1, fodder: 0.9 }, next: 'color' },
      { say: 'Me gaining life', plan: { lifegain: 1 }, next: 'color' },
      { say: 'Casting spells', plan: { spells: 1 }, next: 'color' },
      { say: 'Their own greed', plan: { wheels: 0.7, draw: 0.4 }, next: 'color' },
      { say: 'Lands entering', plan: { landfall: 1 }, next: 'color' },
    ],
  },
  combo: {
    ask: 'What should the combo be made of?',
    answers: [
      { say: 'Artifacts', plan: { artifacts: 1 }, next: 'color' },
      { say: 'Creatures that untap or come back', plan: { untap: 1, blink: 0.7 }, next: 'color' },
      { say: 'Instants and sorceries', plan: { spells: 1, copying: 0.7 }, next: 'color' },
      { say: 'The graveyard', plan: { graveyard: 1, fodder: 0.5 }, next: 'color' },
    ],
  },
  value: {
    ask: 'What do you want a pile of?',
    answers: [
      { say: 'Lands', plan: { landfall: 1, deadlands: 0.4 }, next: 'color' },
      { say: 'Cards in hand', plan: { draw: 1 }, next: 'color' },
      { say: 'Creatures entering again and again', plan: { blink: 1 }, next: 'color' },
      { say: 'Enchantments', plan: { enchantments: 1 }, next: 'color' },
      { say: 'Artifacts', plan: { artifacts: 1 }, next: 'color' },
      { say: 'Planeswalkers', plan: { walkers: 1 }, next: 'color' },
    ],
  },
  odd: {
    ask: 'How strange?',
    answers: [
      { say: 'I play with their cards', plan: { theft: 1 }, next: 'known' },
      { say: 'I empty their library', plan: { milling: 1 }, next: 'known' },
      { say: 'I empty their hands', plan: { wheels: 1 }, next: 'known' },
      { say: 'Everything is face down', plan: { facedown: 1 }, next: 'known' },
      { say: 'Poison', plan: { poison: 1 }, next: 'known' },
      { say: 'I only play on other people’s turns', plan: { instantspeed: 1 }, next: 'known' },
    ],
  },
  color: {
    ask: 'Any colour you want in it?',
    answers: [
      { say: 'Surprise me', colors: null, next: 'known' },
      { say: 'White', colors: 1, next: 'known' },
      { say: 'Blue', colors: 2, next: 'known' },
      { say: 'Black', colors: 4, next: 'known' },
      { say: 'Red', colors: 8, next: 'known' },
      { say: 'Green', colors: 16, next: 'known' },
    ],
  },
  known: {
    ask: 'Should people know your commander?',
    answers: [
      { say: 'No. I want them to read the card', gems: true },
      { say: 'I don’t mind' },
    ],
  },
}
