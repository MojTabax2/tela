import { useState } from 'react'
import { Search } from 'lucide-react'
import type { StoredNode } from '../../data/repos/nodes.ts'
import { relationLabel } from './labels.ts'

const fold = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()

/** Search your map by name, role or place; picking one lights your path to them and opens their card. */
export function MapSearch({ nodes, onPick }: { nodes: readonly StoredNode[]; onPick: (id: string) => void }) {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [hi, setHi] = useState(0)
  const query = fold(q.trim())
  const hits = query
    ? nodes
        .filter((s) => {
          const n = s.node
          if (n.hidden) return false
          return fold(n.name).includes(query) || (n.kind === 'person' && fold(n.role ?? '').includes(query))
        })
        .sort((a, b) => Number(!fold(a.node.name).startsWith(query)) - Number(!fold(b.node.name).startsWith(query)) || b.node.value - a.node.value)
        .slice(0, 8)
    : []
  const pick = (id: string) => {
    onPick(id)
    setQ('')
    setOpen(false)
  }

  return (
    <div className="relative">
      <Search size={13} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-ink-3" />
      <input
        className="input h-[30px] w-[190px] py-1 pl-8 text-[12.5px]"
        placeholder="Search your map"
        value={q}
        onChange={(e) => {
          setQ(e.target.value)
          setOpen(true)
          setHi(0)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') setHi((h) => Math.min(h + 1, hits.length - 1))
          else if (e.key === 'ArrowUp') setHi((h) => Math.max(h - 1, 0))
          else if (e.key === 'Enter' && hits[hi]) pick(hits[hi].id)
          else if (e.key === 'Escape') {
            setQ('')
            ;(e.target as HTMLInputElement).blur()
          }
          e.stopPropagation()
        }}
        aria-label="Search your map"
      />
      {open && query && (
        <ul className="absolute top-[34px] left-0 z-20 w-[260px] overflow-hidden rounded-xl border border-line-2 bg-panel/95 py-1 shadow-xl backdrop-blur">
          {hits.length === 0 && <li className="px-3 py-2 text-[12.5px] text-ink-3">No one by that name on your map.</li>}
          {hits.map((s, i) => (
            <li key={s.id}>
              <button
                className={`flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-[12.5px] ${i === hi ? 'bg-white/[0.06]' : ''}`}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(s.id)}
              >
                <span className="font-semibold">{s.node.name}</span>
                <span className="truncate font-mono text-[10px] text-ink-3 uppercase">{relationLabel(s)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
