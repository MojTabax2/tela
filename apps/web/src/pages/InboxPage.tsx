import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Check, X } from 'lucide-react'
import { CONNECTION_LABELS, CONNECTION_TYPES, type ConnectionType } from '@tela/core'
import { callRespond } from '../data/callables.ts'
import { useMyData } from '../data/myData.ts'
import type { StoredRequest } from '../data/repos/requests.ts'
import type { NodePrefill } from '../features/map/NodeForm.tsx'

const asType = (t: string): ConnectionType => ((CONNECTION_TYPES as readonly string[]).includes(t) ? (t as ConnectionType) : 'friend')
const initials = (name: string) =>
  name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

/**
 * The Inbox: people on Tela who have you on their map and want to connect. Accepting links
 * your profiles (their star for you lights up as "on Tela") and offers to add them to your
 * map with your own closeness. Declining is silent.
 */
export function InboxPage() {
  const requests = useMyData((s) => s.requests)
  const navigate = useNavigate()

  return (
    <div className="mx-auto max-w-[680px] px-5 py-6">
      <p className="hud-label">Tela · Inbox</p>
      <h1 className="mt-1 text-[22px] font-semibold">Connection requests</h1>
      <p className="mt-1 text-[12.5px] text-ink-3">
        {requests.length === 0
          ? 'No requests right now.'
          : requests.length === 1
            ? `${requests[0]!.req.fromName} already has you on their map.`
            : `${requests[0]!.req.fromName} and ${requests.length - 1} other${requests.length === 2 ? '' : 's'} already have you on their map.`}{' '}
        They only see that you connected, never your notes or how close you rate them.
      </p>
      <ul className="mt-5 space-y-2.5">
        {requests.map((r) => (
          <RequestCard key={r.id} item={r} onAdd={(prefill) => navigate('/', { state: { addPerson: prefill } })} />
        ))}
      </ul>
    </div>
  )
}

function RequestCard({ item, onAdd }: { item: StoredRequest; onAdd: (prefill: NodePrefill) => void }) {
  const r = item.req
  const [busy, setBusy] = useState<'accept' | 'decline' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const relation = CONNECTION_LABELS[asType(r.connectionType)].toLowerCase()

  const respond = async (accept: boolean) => {
    setBusy(accept ? 'accept' : 'decline')
    setError(null)
    try {
      const res = await callRespond({ requestId: item.id, accept })
      if (accept && res.person) {
        onAdd({ firstName: res.person.firstName, lastName: res.person.lastName, role: res.person.role, type: asType(res.person.connectionType), linkedUid: res.person.uid })
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Try again.')
      setBusy(null)
    }
  }

  return (
    <li className="rounded-xl border border-line p-3.5">
      <div className="flex gap-3">
        <span className="grid h-10 w-10 flex-none place-items-center rounded-full border border-gold/60 font-mono text-[12px] font-bold text-gold">{initials(r.fromName)}</span>
        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-semibold">
            {r.fromName} <span className="member ml-1">ON TELA</span>
          </p>
          <p className="text-[12.5px] text-ink-2">
            Has you on their map as {/^[aeiou]/.test(relation) ? 'an' : 'a'} <b className="text-ink">{relation}</b>
          </p>
          <p className="mt-1 text-[12px] text-ink-3">
            {[r.fromRole, r.fromCity].filter(Boolean).join(' · ')}
          </p>
          {r.fromFact && <p className="mt-1 text-[12.5px] text-ink-2">“{r.fromFact}”</p>}
        </div>
      </div>
      <div className="mt-3 flex gap-2">
        <button className="btn btn-primary btn-sm" disabled={!!busy} onClick={() => void respond(true)}>
          <Check size={13} /> {busy === 'accept' ? 'Connecting…' : 'Accept'}
        </button>
        <button className="btn btn-ghost btn-sm" disabled={!!busy} onClick={() => void respond(false)}>
          <X size={13} /> {busy === 'decline' ? 'Declining…' : 'Decline'}
        </button>
      </div>
      {error && <p className="mt-2 text-[12px] text-coral">{error}</p>}
    </li>
  )
}
