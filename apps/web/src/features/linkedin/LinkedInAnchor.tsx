import { useState } from 'react'
import { ExternalLink, Plus } from 'lucide-react'
import { useMyData } from '../../data/myData.ts'
import { updateNode, type StoredNode } from '../../data/repos/nodes.ts'
import { useDb, useSession } from '../../data/session.ts'

/** The LinkedIn star: how many connections wait under it, and a way to bring one onto your sky. */
export function LinkedInAnchor({ anchorId }: { anchorId: string }) {
  const db = useDb()
  const uid = useSession((s) => s.user?.uid)
  const nodes = useMyData((s) => s.nodes)
  const [q, setQ] = useState('')
  const waiting = nodes
    .filter((s) => s.node.kind === 'person' && s.node.placeId === anchorId && s.node.hidden)
    .sort((a, b) => a.node.name.localeCompare(b.node.name))
  const shown = waiting.filter((s) => !q || s.node.name.toLowerCase().includes(q.toLowerCase())).slice(0, 30)

  const bring = async (s: StoredNode) => {
    if (uid) await updateNode(db, uid, s, { ...s.node, hidden: false, value: Math.max(s.node.value, 2) })
  }

  return (
    <div className="mb-3 rounded-xl border border-line p-3 text-[12.5px]">
      <div className="flex items-center justify-between">
        <span>
          <b className="text-ink">{waiting.length}</b> LinkedIn connections, kept off your sky until you bring them in.
        </span>
        <a className="btn btn-ghost btn-sm flex-none" href="https://www.linkedin.com/mynetwork/" target="_blank" rel="noreferrer noopener">
          <ExternalLink size={12} /> LinkedIn
        </a>
      </div>
      {waiting.length > 0 && (
        <>
          <input className="input mt-2 h-[30px] text-[12.5px]" placeholder="Find a connection" value={q} onChange={(e) => setQ(e.target.value)} />
          <ul className="mt-2 max-h-[220px] space-y-1 overflow-auto">
            {shown.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-2">
                <span className="min-w-0 truncate">
                  {s.node.name} <span className="text-ink-3">{s.node.kind === 'person' ? s.node.role : ''}</span>
                </span>
                <button className="btn btn-ghost btn-sm flex-none" onClick={() => void bring(s)} title="Put them on your sky">
                  <Plus size={12} /> Sky
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
