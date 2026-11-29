import { CalendarHeart } from 'lucide-react'
import { keepInMind, localToday, upcomingHolidays } from '@tela/core'
import type { StoredNode } from '../../data/repos/nodes.ts'

const when = (d: number) => (d === 0 ? 'today' : d === 1 ? 'tomorrow' : `in ${d} days`)

/** Holidays in the next 30 days, each with the people worth a note (closeness 6+, or partner / parents). */
export function Holidays({ nodes, onOpen }: { nodes: readonly StoredNode[]; onOpen: (id: string) => void }) {
  const list = upcomingHolidays(localToday())
    .map((h) => ({ h, people: keepInMind(h, nodes) }))
    .filter((x) => x.people.length > 0)
  if (!list.length) return null
  return (
    <ul className="space-y-2">
      {list.map(({ h, people }) => (
        <li key={h.id} className="rounded-xl border border-[#c3b3ff]/35 bg-[#c3b3ff]/[0.05] p-3 text-[12.5px]">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 font-semibold">
              <CalendarHeart size={13} className="text-[#c3b3ff]" /> {h.name}
            </span>
            <span className="font-mono text-[11px] text-ink-3">{when(h.inDays)}</span>
          </div>
          <p className="mt-1 text-ink-3">People to keep in mind:</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {people.map((s) => (
              <button key={s.id} className="btn btn-ghost btn-sm" onClick={() => onOpen(s.id)}>
                {s.node.name}
              </button>
            ))}
          </div>
        </li>
      ))}
    </ul>
  )
}
