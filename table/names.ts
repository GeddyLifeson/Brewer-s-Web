// Who sits where, by commander. You are your commander too: the log's sentences are about somebody ("plays", "draws").
type Order = { seats: { commander: string[] }[] }
let order: Order | null | undefined

export function seatName(player: number): string | undefined {
  if (order === undefined) {
    try { order = JSON.parse(localStorage.getItem('table') ?? 'null') as Order | null } catch { order = null }
  }
  return order?.seats[player]?.commander[0]?.split(/,| \/\/ /)[0]
}
