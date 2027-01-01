import type { CSSProperties } from 'react'

// A commander's colours set the table: the first tints the surface, the next one accents it.
const hue: [number, number][] = [[88, 0.045], [248, 0.07], [315, 0.026], [27, 0.085], [150, 0.065]]
export const COLORS = ['White', 'Blue', 'Black', 'Red', 'Green']
export const LETTERS = ['W', 'U', 'B', 'R', 'G']

export const mask = (c: string) => LETTERS.reduce((m, l, i) => m | (c.includes(l) ? 1 << i : 0), 0)

export function table(identity: number): CSSProperties {
  const on = hue.filter((_, i) => (identity >> i) & 1)
  const [a, b] = on.length === 0 ? [[240, 0.012], [240, 0.03]] : on.length === 1 ? [on[0], on[0]] : [on[0], on[1]]
  const c = on[2] ?? b
  return { '--h': a[0], '--c': a[1], '--h2': b[0], '--c2': b[1] * 1.7, '--h3': c[0], '--c3': c[1] * 1.7 } as CSSProperties
}
