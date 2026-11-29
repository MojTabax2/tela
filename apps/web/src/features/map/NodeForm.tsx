import { useState, type FormEvent, type ReactNode } from 'react'
import { Plus, Sparkles, X } from 'lucide-react'
import {
  applyValueDelta,
  CONNECTION_LABELS,
  CONNECTION_TYPES,
  FAMILY_SUBTYPES,
  MapNode,
  normalizeValue,
  PLACE_LABELS,
  PLACE_TYPES,
  valuePrior,
  VALUE_MANUAL_MIN,
  type ConnectionType,
  type FamilySubtype,
  type NodeTrait,
  type PlaceType,
} from '@tela/core'
import { runAi, type AiResult } from '../../ai/index.ts'
import { structureTraitTask } from '../../ai/tasks/structureTrait.ts'
import { suggestValueTask, type ValueSuggestion } from '../../ai/tasks/suggestValue.ts'
import { createNode, updateNode, type StoredNode } from '../../data/repos/nodes.ts'
import { useDb, useSession } from '../../data/session.ts'
import { InferenceBadge } from '../../components/InferenceBadge.tsx'
import { ValueBar } from './parts.tsx'

const PERSON_TYPES = CONNECTION_TYPES.filter((t) => t !== 'linkedin')
const PLACE_KINDS = PLACE_TYPES.filter((t) => t !== 'linkedin')
const SOCIAL_PLATFORMS = ['Instagram', 'LinkedIn', 'X', 'Bluesky', 'GitHub', 'Other'] as const
const PLACE_PRIOR = 5

interface Props {
  kind: 'person' | 'place'
  existing?: StoredNode | undefined
  places: StoredNode[]
  onSaved: (id: string) => void
  onCancel: () => void
}

/** Add or edit a person or place. Value starts from the type prior; on-device AI can nudge it. */
export function NodeForm({ kind, existing, places, onSaved, onCancel }: Props) {
  const db = useDb()
  const uid = useSession((s) => s.user?.uid)
  const e = existing?.node
  const person = e?.kind === 'person' ? e : undefined
  const placeNode = e?.kind === 'place' ? e : undefined

  const [name, setName] = useState(e?.name ?? '')
  const [ptype, setPtype] = useState<ConnectionType>(person?.type ?? 'friend')
  const [subtype, setSubtype] = useState<FamilySubtype>(person?.subtype ?? 'parent')
  const [placeType, setPlaceType] = useState<PlaceType>(placeNode?.type ?? 'work')
  const [placeId, setPlaceId] = useState(person?.placeId ?? '')
  const [value, setValue] = useState(e?.value ?? (kind === 'person' ? valuePrior('friend') : PLACE_PRIOR))
  const [valueTouched, setValueTouched] = useState(!!e)
  const [valueReason, setValueReason] = useState(e?.valueReason)
  const [suggestion, setSuggestion] = useState<AiResult<ValueSuggestion> | null>(null)
  const [suggesting, setSuggesting] = useState(false)
  const [description, setDescription] = useState(e?.description ?? '')
  const [traits, setTraits] = useState<NodeTrait[]>(e?.traits ?? [])
  const [traitDraft, setTraitDraft] = useState('')
  const [traitRun, setTraitRun] = useState<{ busy: boolean; last: AiResult<unknown> | null }>({ busy: false, last: null })
  const firstEmail = person?.contacts.find((c) => c.kind === 'email')
  const firstPhone = person?.contacts.find((c) => c.kind === 'phone')
  const [email, setEmail] = useState(firstEmail?.value ?? '')
  const [phone, setPhone] = useState(firstPhone?.value ?? '')
  const [dob, setDob] = useState(person?.dob ?? '')
  const firstSocial = e?.socials[0]
  const [platform, setPlatform] = useState(firstSocial?.platform ?? 'Instagram')
  const [handle, setHandle] = useState(firstSocial?.handle ?? '')
  const [website, setWebsite] = useState(placeNode?.website ?? '')
  const [newsPull, setNewsPull] = useState(e?.newsPull ?? false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const prior = kind === 'person' ? valuePrior(ptype, ptype === 'family' ? subtype : undefined) : PLACE_PRIOR
  const relation = kind === 'person' ? (ptype === 'family' ? `Family (${subtype})` : CONNECTION_LABELS[ptype]) : PLACE_LABELS[placeType]

  const onType = (t: ConnectionType, st: FamilySubtype = subtype) => {
    setPtype(t)
    if (!valueTouched) setValue(valuePrior(t, t === 'family' ? st : undefined))
  }

  const suggest = async () => {
    setSuggesting(true)
    setError(null)
    try {
      const res = await runAi(suggestValueTask, {
        name: name.trim() || 'this person',
        relation,
        prior,
        description,
        traits: traits.map((t) => t.text),
      })
      setSuggestion(res)
      setValue(applyValueDelta(prior, res.data.delta))
      setValueReason(res.data.reason)
      setValueTouched(true)
    } catch (err) {
      setError(`Couldn’t suggest a value: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setSuggesting(false)
    }
  }

  const addTrait = async () => {
    const text = traitDraft.trim()
    if (!text) return
    setTraitDraft('')
    setTraits((ts) => [...ts, { text, source: 'manual' }])
    setTraitRun({ busy: true, last: traitRun.last })
    try {
      const res = await runAi(structureTraitTask, { personName: name.trim() || 'this person', trait: text })
      setTraits((ts) => ts.map((t) => (t.text === text && !t.sentiment ? { ...t, ...res.data } : t)))
      setTraitRun({ busy: false, last: res })
    } catch {
      setTraitRun({ busy: false, last: null }) // the trait is kept as plain text
    }
  }

  const onSubmit = async (ev: FormEvent) => {
    ev.preventDefault()
    if (!uid) return
    const socials = [
      ...(handle.trim() ? [{ platform, handle: handle.trim().replace(/^@/, '') }] : []),
      ...(e?.socials.slice(1) ?? []),
    ]
    const base = {
      name,
      value: normalizeValue(value, kind === 'person' ? VALUE_MANUAL_MIN : 0.5),
      valueReason: valueReason || undefined,
      description: description.trim() || undefined,
      traits,
      socials,
      newsPull,
      linkStatus: e?.linkStatus ?? 'none',
      linkedUid: e?.linkedUid,
      publicEntityId: e?.publicEntityId,
      hidden: e?.hidden ?? false,
      source: e?.source ?? 'manual',
    }
    const candidate =
      kind === 'person'
        ? {
            ...base,
            kind: 'person' as const,
            type: ptype,
            subtype: ptype === 'family' ? subtype : undefined,
            placeId: placeId || undefined,
            dob: dob || undefined,
            contacts: [
              ...(email.trim() ? [{ kind: 'email' as const, value: email.trim().toLowerCase() }] : []),
              ...(phone.trim() ? [{ kind: 'phone' as const, value: phone.trim() }] : []),
              ...(person?.contacts.filter((c) => c !== firstEmail && c !== firstPhone) ?? []),
            ],
          }
        : { ...base, kind: 'place' as const, type: placeType, website: website.trim() || undefined }
    const parsed = MapNode.safeParse(candidate)
    if (!parsed.success) {
      setError(parsed.error.issues.map((i) => `${i.path.join('.') || 'node'}: ${i.message}`).join(' · '))
      return
    }
    setSaving(true)
    setError(null)
    try {
      if (existing) {
        await updateNode(db, uid, existing, parsed.data)
        onSaved(existing.id)
      } else {
        onSaved(await createNode(db, uid, parsed.data))
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      setSaving(false)
    }
  }

  return (
    <form onSubmit={onSubmit} className="text-[13px]">
      <p className="hud-label mb-3">{existing ? `Edit ${kind}` : kind === 'person' ? 'Add a person' : 'Add a place'}</p>

      <Field label="Name">
        <input className="input" value={name} onChange={(ev) => setName(ev.target.value)} autoFocus required maxLength={120} placeholder={kind === 'person' ? 'Linus Engelbart' : 'Northwind Labs'} />
      </Field>

      {kind === 'person' ? (
        <>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Connection">
              <select className="input" value={ptype} onChange={(ev) => onType(ev.target.value as ConnectionType)}>
                {PERSON_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {CONNECTION_LABELS[t]}
                  </option>
                ))}
              </select>
            </Field>
            {ptype === 'family' ? (
              <Field label="Family">
                <select
                  className="input"
                  value={subtype}
                  onChange={(ev) => {
                    const st = ev.target.value as FamilySubtype
                    setSubtype(st)
                    onType('family', st)
                  }}
                >
                  {FAMILY_SUBTYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </Field>
            ) : (
              <Field label="Through">
                <select className="input" value={placeId} onChange={(ev) => setPlaceId(ev.target.value)}>
                  <option value="">Directly to you</option>
                  {places.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.node.name}
                    </option>
                  ))}
                </select>
              </Field>
            )}
          </div>
        </>
      ) : (
        <Field label="Type">
          <select className="input" value={placeType} onChange={(ev) => setPlaceType(ev.target.value as PlaceType)}>
            {PLACE_KINDS.map((t) => (
              <option key={t} value={t}>
                {PLACE_LABELS[t]}
              </option>
            ))}
          </select>
        </Field>
      )}

      <div className="card mb-3 p-3">
        <div className="flex items-center justify-between">
          <span className="field-label mb-0">Your value · private</span>
          <span className="font-mono text-[20px] font-bold text-gold">{value.toFixed(1)}</span>
        </div>
        <input
          className="value-range mt-1"
          type="range"
          min={kind === 'person' ? VALUE_MANUAL_MIN : 0.5}
          max={10}
          step={0.5}
          value={value}
          onChange={(ev) => {
            setValue(Number(ev.target.value))
            setValueTouched(true)
            setValueReason(undefined)
          }}
          aria-label="Value"
        />
        <ValueBar value={value} />
        <div className="mt-1 flex items-center justify-between gap-2 text-[12px] text-ink-3">
          <span>
            {kind === 'person' ? `${relation} usually starts at ${prior}` : 'How tied you are to this place'}
            {valueTouched && value !== prior && !valueReason ? ' · set by you' : ''}
          </span>
          {kind === 'person' && (
            <button type="button" className="btn btn-sm" onClick={() => void suggest()} disabled={suggesting}>
              <Sparkles size={12} /> {suggesting ? 'Thinking…' : 'Suggest'}
            </button>
          )}
        </div>
        {valueReason && (
          <div className="mt-2 flex items-start gap-2 text-[12px] text-ink-2">
            {suggestion && <InferenceBadge source={suggestion.source} route={suggestion.route} />}
            <span>{valueReason}</span>
          </div>
        )}
      </div>

      <Field label="Notes · private">
        <textarea className="input min-h-[64px]" value={description} onChange={(ev) => setDescription(ev.target.value)} maxLength={2000} placeholder={kind === 'person' ? 'We met at Hack the Bay; shipped 4 projects together…' : 'What this place means to you'} />
      </Field>

      {kind === 'person' && (
        <Field label="Traits · structured on-device" hint={traitRun.busy ? 'structuring…' : undefined}>
          <div className="flex gap-1.5">
            <input
              className="input"
              value={traitDraft}
              onChange={(ev) => setTraitDraft(ev.target.value)}
              onKeyDown={(ev) => {
                if (ev.key === 'Enter') {
                  ev.preventDefault()
                  void addTrait()
                }
              }}
              placeholder="Hates spiders"
              maxLength={200}
            />
            <button type="button" className="btn btn-ghost" onClick={() => void addTrait()} aria-label="Add trait">
              <Plus size={14} />
            </button>
          </div>
          {traitRun.last && (
            <div className="mt-1.5">
              <InferenceBadge source={traitRun.last.source} route={traitRun.last.route} />
            </div>
          )}
          <ul className="mt-1.5">
            {traits.map((t, i) => (
              <li key={`${t.text}-${i}`} className="flex items-center gap-2 border-b border-dashed border-line py-1">
                <span className="w-[62px] flex-none font-mono text-[9.5px] font-bold tracking-[0.1em] text-ink-3 uppercase">{t.sentiment ?? '…'}</span>
                <span className="flex-1">
                  {t.text}
                  {t.object && <span className="ml-1.5 font-mono text-[10.5px] text-ink-3">{t.object} · {t.category}</span>}
                </span>
                <button type="button" className="text-ink-3 hover:text-coral" onClick={() => setTraits((ts) => ts.filter((_, j) => j !== i))} aria-label={`Remove ${t.text}`}>
                  <X size={13} />
                </button>
              </li>
            ))}
          </ul>
        </Field>
      )}

      <details className="mb-3 rounded-xl border border-line px-3 py-2" open={!!(email || phone || dob || handle || website)}>
        <summary className="cursor-pointer font-mono text-[10.5px] font-semibold tracking-[0.12em] text-ink-3 uppercase">
          {kind === 'person' ? 'Contact, birthday, socials' : 'Website and socials'}
        </summary>
        <div className="mt-2">
          {kind === 'person' ? (
            <div className="grid grid-cols-2 gap-2">
              <Field label="Email">
                <input className="input" type="email" value={email} onChange={(ev) => setEmail(ev.target.value)} />
              </Field>
              <Field label="Phone">
                <input className="input" type="tel" value={phone} onChange={(ev) => setPhone(ev.target.value)} />
              </Field>
              <Field label="Birthday">
                <input className="input" type="date" value={dob} onChange={(ev) => setDob(ev.target.value)} />
              </Field>
            </div>
          ) : (
            <Field label="Website">
              <input className="input" value={website} onChange={(ev) => setWebsite(ev.target.value)} placeholder="northwind.example" />
            </Field>
          )}
          <div className="grid grid-cols-[110px_1fr] gap-2">
            <Field label="Social">
              <select className="input" value={platform} onChange={(ev) => setPlatform(ev.target.value)}>
                {SOCIAL_PLATFORMS.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </Field>
            <Field label="Handle">
              <input className="input" value={handle} onChange={(ev) => setHandle(ev.target.value)} placeholder="@handle" />
            </Field>
          </div>
        </div>
      </details>

      <label className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-line px-3 py-2.5">
        <span>
          <span className="block font-semibold">News Pull</span>
          <span className="text-[12px] text-ink-3">Watch the public web for news{value >= 8 ? ' (always on at 8 and up)' : ''}</span>
        </span>
        <input type="checkbox" className="h-4 w-4 accent-[var(--color-gold)]" checked={newsPull} onChange={(ev) => setNewsPull(ev.target.checked)} />
      </label>

      {error && <p className="mb-3 text-[12.5px] text-coral">{error}</p>}
      <div className="flex gap-2">
        <button className="btn btn-primary flex-1" disabled={saving || !name.trim()}>
          {saving ? 'Saving…' : existing ? 'Save changes' : kind === 'person' ? 'Add to my map' : 'Add place'}
        </button>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}

function Field({ label, hint, children }: { label: string; hint?: string | undefined; children: ReactNode }) {
  return (
    <label className="mb-3 block">
      <span className="field-label">
        {label}
        {hint && <span>{hint}</span>}
      </span>
      {children}
    </label>
  )
}
