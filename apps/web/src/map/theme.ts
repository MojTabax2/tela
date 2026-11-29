import type { Sector } from '@tela/core'

/** Map colors from the approved "Constellation" proposal (docs/06-design-direction.md). */
export type Rgb = readonly [number, number, number]

export const hexRgb = (hex: string): Rgb => {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
export const rgba = (c: Rgb, a: number) => `rgba(${c[0]},${c[1]},${c[2]},${a})`

export const SECTOR_STYLE: Readonly<Record<Sector, { label: string; color: string; angle: number }>> = {
  family: { label: 'FAMILY', color: '#f08a9b', angle: -135 },
  friends: { label: 'FRIENDS', color: '#a994ff', angle: -45 },
  work: { label: 'WORK', color: '#4fd1c5', angle: 45 },
  community: { label: 'COMMUNITY', color: '#73b7ff', angle: 135 },
}

export const GOLD: Rgb = [255, 210, 116]
export const LIT: Rgb = [255, 240, 194]
export const CORAL: Rgb = [255, 107, 91]
export const FAINT: Rgb = [107, 117, 144]
export const QUIET: Rgb = [84, 92, 112]

/** Star color by value: unlit slate → lit gold. Paired with ring distance, never color alone. */
const VALUE_STOPS: ReadonlyArray<readonly [number, Rgb]> = (
  [
    [0.5, '#3f4659'],
    [2, '#4d556b'],
    [4, '#7a7560'],
    [6, '#b39a5c'],
    [7.5, '#e2b65a'],
    [9, '#ffd474'],
    [10, '#fff0c2'],
  ] as const
).map(([v, h]) => [v, hexRgb(h)] as const)

export function valueRgb(v: number): Rgb {
  const first = VALUE_STOPS[0]!
  if (v <= first[0]) return first[1]
  for (let i = 1; i < VALUE_STOPS.length; i++) {
    const [v1, c1] = VALUE_STOPS[i]!
    if (v <= v1) {
      const [v0, c0] = VALUE_STOPS[i - 1]!
      const t = (v - v0) / (v1 - v0)
      return [0, 1, 2].map((k) => Math.round(c0[k]! + (c1[k]! - c0[k]!) * t)) as unknown as Rgb
    }
  }
  return VALUE_STOPS[VALUE_STOPS.length - 1]![1]
}

/** CSS gradient matching the value ramp (legend, value bars). */
export const VALUE_GRADIENT =
  'linear-gradient(90deg, #3f4659, #4d556b 16%, #7a7560 37%, #b39a5c 58%, #e2b65a 74%, #ffd474 89%, #fff0c2)'

export function valueWord(v: number): string {
  return v >= 8 ? 'inner circle' : v >= 6 ? 'close' : v >= 4 ? 'in touch' : 'loose tie'
}
