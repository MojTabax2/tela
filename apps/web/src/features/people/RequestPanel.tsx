import { useState } from 'react'
import { Check, X } from 'lucide-react'
import { CONNECTION_LABELS } from '@tela/core'
import { callRespond } from '../../data/callables.ts'
import type { StoredRequest } from '../../data/repos/requests.ts'
import { useProfile } from '../../data/profiles.ts'
import type { NodePrefill } from '../map/NodeForm.tsx'
import { PersonProfile } from './PersonProfile.tsx'
import { asType, initials } from './util.ts'

/** Accept / Decline for one request. Accepting may hand back a pre-filled "add them to your map". */
export function RequestActions({ item, onAdd, onDone }: { item: StoredRequest; onAdd: (prefill: NodePrefill) => void; onDone?: (accepted: boolean) => void }) {
  const [busy, setBusy] = useState<'accept' | 'decline' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const respond = async (accept: boolean) => {
    setBusy(accept ? 'accept' : 'decline')
    setError(null)
    try {
      const res = await callRespond({ requestId: item.id, accept })
      if (accept && res.person) {
        onAdd({ firstName: res.person.firstName, lastName: res.person.lastName, role: res.person.role, type: asType(res.person.connectionType), linkedUid: res.person.uid })
      } else onDone?.(accept)
    } catch (e) {
      setError(e instanceof Error ? e.message.replace(/^.*?: /, '') : 'Something went wrong. Try again.')
      setBusy(null)
    }
  }
  return (
    <div>
      <div className="flex gap-2">
        <button className="btn btn-primary btn-sm" disabled={!!busy} onClick={() => void respond(true)}>
          <Check size={13} /> {busy === 'accept' ? 'Connecting…' : 'Accept'}
        </button>
        <button className="btn btn-ghost btn-sm" disabled={!!busy} onClick={() => void respond(false)}>
          <X size={13} /> {busy === 'decline' ? 'Declining…' : 'Decline'}
        </button>
      </div>
      {error && <p className="mt-2 text-[12px] text-coral">{error}</p>}
    </div>
  )
}

/** "Jean Postel has you on their map as a coworker": who they are and how you're connected. */
export function RequestHeader({ item }: { item: StoredRequest }) {
  const r = item.req
  const relation = CONNECTION_LABELS[asType(r.connectionType)].toLowerCase()
  return (
    <div className="flex gap-3">
      <span className="grid h-11 w-11 flex-none place-items-center rounded-full border border-gold/60 font-mono text-[13px] font-bold text-gold">{initials(r.fromName)}</span>
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-semibold">
          {r.fromName} <span className="member ml-1">ON TELA</span>
        </p>
        <p className="text-[12.5px] text-ink-2">
          Has you on their map as {/^[aeiou]/.test(relation) ? 'an' : 'a'} <b className="text-ink">{relation}</b>
        </p>
        <p className="mt-0.5 text-[12px] text-ink-3">{[r.fromRole, r.fromCity].filter(Boolean).join(' · ')}</p>
      </div>
    </div>
  )
}

/** The side panel when you open a request on the map: their profile, the path lit on the sky, then decide. */
export function RequestPanel({ item, onAdd, onDone }: { item: StoredRequest; onAdd: (prefill: NodePrefill) => void; onDone: (accepted: boolean) => void }) {
  const { profile, error } = useProfile(item.req.from)
  return (
    <div className="space-y-4">
      <RequestHeader item={item} />
      <RequestActions item={item} onAdd={onAdd} onDone={onDone} />
      {error && <p className="text-[12px] text-coral">{error}</p>}
      {!profile && !error && <p className="text-[12.5px] text-ink-3">Finding how you're connected…</p>}
      {profile && <PersonProfile profile={profile} />}
      <p className="text-[11.5px] text-ink-3">They only see that you connected, never your notes or how close you rate them. Declining is quiet, and you stay on their map.</p>
    </div>
  )
}
