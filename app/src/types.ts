export type Face = { n: string; m: string; y: string; x: string; p?: string; t?: string; l?: string; d?: string }
export type Card = {
  i: number; id: string; n: string; m: string; y: string; x: string; p?: string | null; t?: string | null; v: number; c: string
  pic: string; it: number; ib: boolean; gc: boolean; ban: boolean; e: string; s: string; f: Face[]
  roles: string[]; engines: string[]; rare: string; boss: boolean
}
export type Proven = { cards: number[]; verdict: string; gains: string[]; steps: Step[]; setup: string }
export type Deck = {
  id: string; name: string; changed: number
  commanders: number[]; cards: [number, number][]; maybe: number[]
  plan: Record<string, number>; liked: number[]; passed: number[]
  targets: Record<string, number>; roles: [number, string, boolean][]; never: string[]
  goal: number; proven: Proven[]; mine: number[]
  /** The player's own tags, the order of the stacks, and where things sit in the web once moved by hand. */
  tags: Tag[]; order: string[]; spots: Record<string, [number, number]>
  locks: string[]; areas: Area[]; notes: Record<number, string>
}
export type Area = { id: string; name: string; x: number; y: number; w: number; h: number; hue: number }
export type Tag = { id: string; name: string; cards: number[] }
export type Why = { text: string; cards: number[] }
export type Idea = { card: number; score: number; why: Why[]; replaces: number | null; sort: string; rarity: string; combos: number }
export type Link = { a: number; b: number; kind: 'engine' | 'commander' | 'multiplier' | 'clash' | 'tribe'; label: string; key: string; s: number }
export type Combo = {
  i: number; id: string; cards: number[]; missing: number[]; needs: string[]; fills: number[]; gives: string[]; wins: boolean; counts: boolean
  mana: number; popularity: number; zones: string[]; odds: [number, number, number]; stops: string[]; bracket: number
}
export type Role = { id: string; name: string; have: number; target: number; cards: number[]; fine: [string, string, number[]][] }
export type PlanPart = { key: string; name: string; weight: number; makers: number[]; wanters: number[] }
export type Mana = {
  lands: number; target_lands: number; three_by_three: number; four_by_four: number; average: number; curve: number[]
  wanted: number[]; land_sources: number[]; other_sources: number[]; target_sources: number[]
  hard: { card: number; chance: number; color: number; need: number; have: number; wants: number }[]
}
export type Practice = {
  games: number; win_turn: number | null; won: number; by_turn: number[]; by_combo: number; commander_turn: number | null
  stuck: [number, number][]; short_on_lands: number; flooded: number; mulligans: number; best: [number, number][]
}
export type Bracket = {
  rules: number; plays: number; name: string; plays_name: string; reasons: { at_least: number; text: string; cards: number[] }[]
  game_changers: number[]; checked: string; next_check: string; source: string
}
export type Analysis = {
  size: number; identity: number; problems: Why[]; links: Link[]; combos: Combo[]; roles: Role[]; plan: PlanPart[]; guessed: boolean
  mana: Mana; bracket: Bracket; cuts: { card: number; worth: number; reasons: Why[] }[]; loners: number[]
  practice: Practice; alone: Practice; routes: { name: string; cards: number[]; note: string; needs_commander: boolean }[]
  score: number; score_parts: [string, number][]
}
export type Step = { does: string; card: string; text: string; targets: string[] }
export type Verdict = { verdict: string; gains: string[]; win: string | null; steps: Step[]; setup: string; tried: number; exhausted: boolean; problem_cards: string[]; error?: string }
export type Hand = { hand: number[]; library: number[]; keep: boolean; value: number; usual: number; next: number; reasons: string[] }
export type About = {
  commanders: [number, number, string[]][]; similar: number[]; makes: [string, string][]; wants: [string, string][]; kinds: string[]; tags: [string, string][]
  combos: { i: number; id: string; cards: number[]; needs: string[]; gives: string[]; popularity: number }[]
}
export type Found = { cards: number[]; total: number; problems: string[]; read: string[]; ignored: string[] }
export type Manifest = {
  built: string; counts: Record<string, number>; pictures: Record<'small' | 'readable', string>
  sources: { name: string; url: string; date: string | null }[]
  files: Record<string, { file: string; bytes: number; download: number; at?: number[]; rows?: number }>
}
