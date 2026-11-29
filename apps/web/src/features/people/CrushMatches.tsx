import { useEffect, useState } from 'react'
import { collection, doc, onSnapshot, query, updateDoc, where } from 'firebase/firestore'
import { Heart, X } from 'lucide-react'
import { useDb, useSession } from '../../data/session.ts'

interface Match {
  id: string
  title: string
  nodeId?: string
}

/** "It's mutual 💘": shown at the top of the Feed until you dismiss it. */
export function CrushMatches({ onOpen }: { onOpen: (id: string) => void }) {
  const db = useDb()
  const uid = useSession((s) => s.user?.uid)
  const [matches, setMatches] = useState<Match[]>([])
  useEffect(() => {
    if (!uid) return
    return onSnapshot(
      query(collection(db, 'users', uid, 'notifications'), where('kind', '==', 'crush'), where('read', '==', false)),
      (snap) => setMatches(snap.docs.map((d) => ({ id: d.id, title: String(d.get('title') ?? ''), ...(d.get('nodeId') ? { nodeId: String(d.get('nodeId')) } : {}) }))),
      () => setMatches([]),
    )
  }, [db, uid])
  if (!matches.length || !uid) return null
  return (
    <ul className="space-y-2">
      {matches.map((m) => (
        <li key={m.id} className="flex items-center gap-2 rounded-xl border-2 border-coral/60 bg-coral/[0.08] px-3 py-2.5 text-[13px]">
          <Heart size={15} className="flex-none text-coral" fill="currentColor" />
          <button className="flex-1 text-left font-semibold hover:underline" onClick={() => m.nodeId && onOpen(m.nodeId)}>
            {m.title}
          </button>
          <button className="text-ink-3 hover:text-ink" aria-label="Dismiss" onClick={() => void updateDoc(doc(db, 'users', uid, 'notifications', m.id), { read: true })}>
            <X size={13} />
          </button>
        </li>
      ))}
    </ul>
  )
}
