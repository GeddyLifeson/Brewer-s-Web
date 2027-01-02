// Who sits where, by commander. You are your commander too: the log's sentences are about somebody ("plays", "draws").
type Order = { seats: { commander: string[] }[] }
let order: Order | null | undefined

export function seatName(player: number): string | undefined {
  if (order === undefined) {
    try { order = JSON.parse(localStorage.getItem('table') ?? 'null') as Order | null } catch { order = null }
  }
  const name = order?.seats[player]?.commander[0]?.split(/,| \/\/ /)[0]
  return name && player === 0 ? `${name} (you)` : name
}
/** "Your graveyard", "Ghave’s graveyard". */
export const whose = (player: number, zone: string) => (player === 0 ? 'Your ' : seatName(player) ? `${seatName(player)}’s ` : '') + zone.toLowerCase()
