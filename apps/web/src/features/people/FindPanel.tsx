import { useState, type FormEvent } from 'react'
import { Search, UserPlus } from 'lucide-react'
import { checkBirthday, checkEmail, checkPhone, MATCH_MIN_FACTS, type FindV1Response } from '@tela/core'
import { callFind } from '../../data/callables.ts'
import { LOCAL_COUNTRY } from '../../lib/locale.ts'
import type { NodePrefill } from '../map/NodeForm.tsx'

/**
 * Find someone on Tela: only with at least 4 correct facts (their name counts as one), so nobody
 * can be looked up from a name alone. A match reveals only their name and role; adding them
 * puts them on your map and sends a connection request.
 */
export function FindPanel({ onAdd, onCancel }: { onAdd: (prefill: NodePrefill) => void; onCancel: () => void }) {
  const [first, setFirst] = useState('')
  const [last, setLast] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [dob, setDob] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<FindV1Response | null>(null)
  const [error, setError] = useState<string | null>(null)

  const em = email.trim() ? checkEmail(email) : null
  const ph = phone.trim() ? checkPhone(phone, LOCAL_COUNTRY) : null
  const bd = dob ? checkBirthday(dob) : null
  const given = (first.trim() && last.trim() ? 1 : 0) + (em?.ok ? 1 : 0) + (ph?.ok ? 1 : 0) + (bd?.ok ? 1 : 0)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setResult(null)
    try {
      setResult(
        await callFind({
          firstName: first.trim(),
          ...(last.trim() ? { lastName: last.trim() } : {}),
          ...(em?.ok ? { email: em.value } : {}),
          ...(ph?.ok ? { phone: ph.value.e164 } : {}),
          ...(bd?.ok ? { dob: bd.value } : {}),
        }),
      )
    } catch (err) {
      setError(err instanceof Error ? err.message.replace(/^.*?: /, '') : 'Search failed. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 text-[13px]">
      <div>
        <p className="hud-label">Find someone on Tela</p>
        <p className="mt-1 text-[12.5px] text-ink-3">Give at least {MATCH_MIN_FACTS} things you know about them. Their full name counts as one. Tela shows only their name if they're there.</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <input className="input" placeholder="First name" value={first} onChange={(e) => setFirst(e.target.value)} />
        <input className="input" placeholder="Last name" value={last} onChange={(e) => setLast(e.target.value)} />
      </div>
      <input className="input" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
      <input className="input" placeholder="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
      <label className="block">
        <span className="font-mono text-[10px] tracking-[0.12em] text-ink-3 uppercase">Birthday</span>
        <input className="input mt-1" type="date" value={dob} onChange={(e) => setDob(e.target.value)} />
      </label>
      <div className="flex items-center gap-2">
        <button className="btn btn-primary" disabled={busy || given < MATCH_MIN_FACTS}>
          <Search size={13} /> {busy ? 'Searching…' : 'Find'}
        </button>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>
          Cancel
        </button>
        <span className={`ml-auto font-mono text-[11px] ${given >= MATCH_MIN_FACTS ? 'text-gold' : 'text-ink-3'}`}>
          {given}/{MATCH_MIN_FACTS} facts
        </span>
      </div>
      {error && <p className="text-[12px] text-coral">{error}</p>}
      {result && !result.found && <p className="rounded-lg border border-line px-3 py-2 text-[12.5px] text-ink-2">No one on Tela matches all of that. Check the details, or invite them from their star.</p>}
      {result?.found && (
        <div className="rounded-xl border border-gold/40 bg-gold/[0.06] p-3">
          <p>
            <b>{result.found.name}</b> <span className="member ml-1">ON TELA</span>
          </p>
          {result.found.role && <p className="text-[12.5px] text-ink-2">{result.found.role}</p>}
          <button
            type="button"
            className="btn btn-sm mt-2"
            onClick={() =>
              onAdd({
                firstName: first.trim(),
                lastName: last.trim() || undefined,
                role: result.found!.role,
                type: 'friend',
                linkedUid: result.found!.uid,
                linkStatus: 'suggested',
                connect: true,
                ...(em?.ok ? { email: em.value } : {}),
                ...(ph?.ok ? { phone: ph.value.display } : {}),
                ...(bd?.ok ? { dob: bd.value } : {}),
              })
            }
          >
            <UserPlus size={12} /> Add to my map and connect
          </button>
        </div>
      )}
    </form>
  )
}
