import { useState } from 'react'
import { UserCheck } from 'lucide-react'
import { callConnect } from '../../data/callables.ts'
import { useMyData } from '../../data/myData.ts'
import type { StoredNode } from '../../data/repos/nodes.ts'

/** Top of the Feed: people on your map who are on Tela but not connected with you yet. */
export function OnTelaNudge({ onOpen }: { onOpen: (id: string) => void }) {
  const nodes = useMyData((s) => s.nodes)
  const waiting = nodes.filter((s) => s.node.kind === 'person' && s.node.linkStatus === 'suggested' && s.node.linkedUid)
  if (!waiting.length) return null
  return (
    <section className="rounded-xl border-2 border-gold/60 bg-gold/[0.07] p-3 shadow-[0_0_22px_rgba(255,196,90,.14)]">
      <div className="flex items-center justify-between">
        <span className="hud-label text-gold">On Tela · not connected</span>
        <span className="grid h-5 min-w-5 place-items-center rounded-full bg-gold px-1.5 font-mono text-[10px] font-bold text-night">{waiting.length}</span>
      </div>
      <p className="mt-1 text-[12.5px] text-ink-2">
        {waiting.length === 1 ? 'Someone on your map is' : `${waiting.length} people on your map are`} on Tela. Connect to light up the link, share news, and open warmer introductions.
      </p>
      <ul className="mt-2 space-y-1.5">
        {waiting.slice(0, 5).map((s) => (
          <Row key={s.id} stored={s} onOpen={onOpen} />
        ))}
      </ul>
    </section>
  )
}

function Row({ stored, onOpen }: { stored: StoredNode; onOpen: (id: string) => void }) {
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const n = stored.node
  return (
    <li className="flex items-center justify-between gap-2 text-[12.5px]">
      <button className="min-w-0 text-left hover:underline" onClick={() => onOpen(stored.id)}>
        <b>{n.name}</b>
        {note && <span className="block text-[11.5px] text-ink-3">{note}</span>}
      </button>
      <button
        className="btn btn-primary btn-sm flex-none"
        disabled={busy}
        onClick={async () => {
          setBusy(true)
          try {
            const r = await callConnect({ nodeId: stored.id })
            setNote(r.status === 'connected' ? 'Connected' : 'Request sent')
          } catch (e) {
            setNote(e instanceof Error ? e.message.replace(/^.*?: /, '') : 'Try again')
          } finally {
            setBusy(false)
          }
        }}
      >
        <UserCheck size={12} /> {busy ? '…' : 'Connect'}
      </button>
    </li>
  )
}
