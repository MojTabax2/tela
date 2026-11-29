import { useEffect, useRef } from 'react'
import { radiusOf, type GNode } from '../../map/layout.ts'
import { makePainters } from '../../map/painters.ts'
import { gravityWord } from '@tela/core'
import { gravityRgb, rgba, valueRgb, valueWord } from '../../map/theme.ts'

const EMPTY_COUNTS = {
  family: { n: 0, avg: 0, gN: 0, gAvg: 0 },
  friends: { n: 0, avg: 0, gN: 0, gAvg: 0 },
  work: { n: 0, avg: 0, gN: 0, gAvg: 0 },
  community: { n: 0, avg: 0, gN: 0, gAvg: 0 },
}
const tilePainters = makePainters({
  colorMode: 'closeness',
  hoverId: null,
  selectedId: null,
  small: false,
  dense: false,
  minValue: 0,
  sectorCounts: EMPTY_COUNTS,
  profileScore: 0,
})

/** A node drawn exactly as on the map, for cards and headers. */
export function Medal({ node, size = 56 }: { node: Pick<GNode, 'id' | 'kind' | 'name' | 'label' | 'value' | 'tela' | 'faint' | 'stored' | 'sector'>; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current
    const g = c?.getContext('2d')
    if (!c || !g) return
    const dpr = window.devicePixelRatio || 1
    c.width = size * dpr
    c.height = size * dpr
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, size, size)
    g.translate(size / 2, size / 2)
    const full = { ...node, ang: 0, tr: 0, lw: 0, newsUnread: false, x: 0, y: 0 } as GNode
    const s = Math.min(3, (size * 0.3) / radiusOf(full))
    g.scale(s, s)
    tilePainters.paintNode(full, g, 9, { tile: true })
  }, [node, size])
  return <canvas ref={ref} aria-hidden style={{ width: size, height: size }} className="flex-none" />
}

/** A 0.5–10 value as 20 half-point segments, lit along the closeness (gold) or gravity (blue) ramp. */
export function ValueBar({ value, ramp = 'closeness' }: { value: number; ramp?: 'closeness' | 'gravity' }) {
  const colorAt = ramp === 'gravity' ? gravityRgb : valueRgb
  return (
    <div className="my-1.5 grid grid-cols-20 gap-0.5" aria-hidden>
      {Array.from({ length: 20 }, (_, i) => {
        const v = (i + 1) / 2
        const on = v <= value
        const c = colorAt(v)
        return (
          <i
            key={i}
            className="h-2 rounded-[2px]"
            style={on ? { background: rgba(c, 1), boxShadow: `0 0 6px ${rgba(c, 0.5)}` } : { background: 'rgba(140,160,200,.12)' }}
          />
        )
      })}
    </div>
  )
}

export function ValueReadout({ value, ramp = 'closeness' }: { value: number; ramp?: 'closeness' | 'gravity' }) {
  return (
    <div className="flex items-baseline justify-between">
      <span className={`font-mono text-[22px] font-bold ${ramp === 'gravity' ? 'text-[#7fd6f7]' : 'text-gold'}`}>{value.toFixed(1)}</span>
      <span className="text-[12px] text-ink-3">{ramp === 'gravity' ? gravityWord(value) : valueWord(value)}</span>
    </div>
  )
}

export function SentimentTag({ sentiment }: { sentiment?: string | undefined }) {
  return (
    <span className="w-[62px] flex-none pt-0.5 font-mono text-[9.5px] font-bold tracking-[0.1em] text-ink-3 uppercase">
      {sentiment ?? 'note'}
    </span>
  )
}
