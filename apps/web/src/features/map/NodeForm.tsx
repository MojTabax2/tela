import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Plus, Search, Sparkles, UserCheck, X } from 'lucide-react'
import { callFind } from '../../data/callables.ts'
import { useMyData } from '../../data/myData.ts'
import {
  applyValueDelta,
  CONNECTION_LABELS,
  CONNECTION_TYPES,
  displayName,
  FAMILY_SUBTYPES,
  MapNode,
  normalizeValue,
  PLACE_LABELS,
  PLACE_TYPES,
  valuePrior,
  VALUE_MANUAL_MIN,
  checkBirthday,
  checkEmail,
  checkName,
  checkOptionalName,
  checkPhone,
  checkWebsite,
  formatPhone,
  type ConnectionType,
  type FamilySubtype,
  type NodeTrait,
  type PlaceType,
  type Social,
} from '@tela/core'
import { SocialsEditor } from '../../components/SocialsEditor.tsx'
import { cleanSocials } from '../../lib/socials.ts'
import { LOCAL_COUNTRY } from '../../lib/locale.ts'
import { runAi, type AiResult } from '../../ai/index.ts'
import { structureTraitTask } from '../../ai/tasks/structureTrait.ts'
import { smartAddFallback, smartAddTask, type SmartAdd } from '../../ai/tasks/smartAdd.ts'
import { suggestValueTask, type ValueSuggestion } from '../../ai/tasks/suggestValue.ts'
import { suggestGravityTask, type GravitySuggestion } from '../../ai/tasks/suggestGravity.ts'
import { createNode, updateNode, type StoredNode } from '../../data/repos/nodes.ts'
import { useDb, useSession } from '../../data/session.ts'
import { InferenceBadge } from '../../components/InferenceBadge.tsx'
import { ValueBar } from './parts.tsx'

const PERSON_TYPES = CONNECTION_TYPES.filter((t) => t !== 'linkedin')
const PLACE_KINDS = PLACE_TYPES.filter((t) => t !== 'linkedin')
const PLACE_PRIOR = 5

export interface NodePrefill {
  firstName: string
  lastName?: string | undefined
  role?: string | undefined
  type: ConnectionType
  linkedUid: string
  /** "confirmed" (an accepted request, the default) or "suggested" (found on Tela; connect after saving). */
  linkStatus?: 'confirmed' | 'suggested'
  /** Send the connection request once they're saved. */
  connect?: boolean
  email?: string
  phone?: string
  dob?: string
}

interface Props {
  kind: 'person' | 'place'
  existing?: StoredNode | undefined
  /** A new person you just connected with (an accepted Inbox request): linked to their profile. */
  prefill?: NodePrefill | undefined
  places: StoredNode[]
  onSaved: (id: string, opts?: { connect?: boolean }) => void
  /** Open Find on Tela instead (shown on top of a new person or place). */
  onFind?: () => void
  onCancel: () => void
}

/**
 * Add or edit a person or place. The value starts from the type prior and is quietly
 * refined from your notes; traits are structured privately. AI never shows errors here:
 * if it can't help, the form simply works without it.
 */
export function NodeForm({ kind, existing, prefill, places, onSaved, onCancel, onFind }: Props) {
  const db = useDb()
  const uid = useSession((s) => s.user?.uid)
  const allNodes = useMyData((s) => s.nodes)
  const e = existing?.node
  const person = e?.kind === 'person' ? e : undefined
  const placeNode = e?.kind === 'place' ? e : undefined
  const pre = e ? undefined : prefill
  const cap = e?.cap

  const [firstName, setFirstName] = useState(person?.firstName ?? pre?.firstName ?? '')
  const [lastName, setLastName] = useState(person?.lastName ?? pre?.lastName ?? '')
  const [placeName, setPlaceName] = useState(placeNode?.name ?? '')
  const [ptype, setPtype] = useState<ConnectionType>(person?.type ?? pre?.type ?? 'friend')
  const [subtype, setSubtype] = useState<FamilySubtype>(person?.subtype ?? 'parent')
  const [placeType, setPlaceType] = useState<PlaceType>(placeNode?.type ?? 'work')
  const [placeId, setPlaceId] = useState(person?.placeId ?? '')
  const [value, setValue] = useState(e?.value ?? (kind === 'person' ? valuePrior(pre?.type ?? 'friend') : PLACE_PRIOR))
  /** Set when you move the slider yourself; suggestions never override you. */
  const [valueTouched, setValueTouched] = useState(!!e)
  const [valueReason, setValueReason] = useState(e?.valueReason)
  const [suggestion, setSuggestion] = useState<AiResult<ValueSuggestion> | null>(null)
  const [role, setRole] = useState(person?.role ?? pre?.role ?? '')
  /** Gravity stays unrated (undefined) until you or the quiet suggestion set it. */
  const [gravity, setGravity] = useState<number | undefined>(e?.gravity)
  const [gravityTouched, setGravityTouched] = useState(e?.gravity != null)
  const [gravityReason, setGravityReason] = useState(e?.gravityReason)
  const [gravitySuggestion, setGravitySuggestion] = useState<AiResult<GravitySuggestion> | null>(null)
  const gravitySeq = useRef(0)
  const [description, setDescription] = useState(e?.description ?? '')
  const [traits, setTraits] = useState<NodeTrait[]>(e?.traits ?? [])
  const [traitDraft, setTraitDraft] = useState('')
  const [lastTraitRun, setLastTraitRun] = useState<AiResult<unknown> | null>(null)
  const firstEmail = person?.contacts.find((c) => c.kind === 'email')
  const firstPhone = person?.contacts.find((c) => c.kind === 'phone')
  const [email, setEmail] = useState(firstEmail?.value ?? pre?.email ?? '')
  const [phone, setPhone] = useState(firstPhone ? formatPhone(firstPhone.value) : (pre?.phone ?? ''))
  const [dob, setDob] = useState(person?.dob ?? pre?.dob ?? '')
  const [socials, setSocials] = useState<Social[]>(e?.socials.length ? e.socials : [{ platform: 'Instagram', handle: '' }])
  const [website, setWebsite] = useState(placeNode?.website ?? '')
  const [errors, setErrors] = useState<Partial<Record<'firstName' | 'lastName' | 'name' | 'email' | 'phone' | 'dob' | 'website' | 'socials', string>>>({})
  const [submitted, setSubmitted] = useState(false)
  const [newsPull, setNewsPull] = useState(e?.newsPull ?? false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const suggestSeq = useRef(0)

  const first = firstName.trim() || 'them'
  const prior = kind === 'person' ? valuePrior(ptype, ptype === 'family' ? subtype : undefined) : PLACE_PRIOR
  const relation = kind === 'person' ? (ptype === 'family' ? `Family (${subtype})` : CONNECTION_LABELS[ptype]) : PLACE_LABELS[placeType]
  const hasContact = !!(email.trim() || phone.trim())

  const onType = (t: ConnectionType, st: FamilySubtype = subtype) => {
    setPtype(t)
    if (!valueTouched) {
      setValue(valuePrior(t, t === 'family' ? st : undefined))
      setValueReason(undefined)
    }
  }

  // Quietly refine the value from your notes and traits (unless you've set it yourself).
  const notesKey = `${description.trim()}|${traits.map((t) => t.text).join('|')}|${ptype}|${subtype}`
  useEffect(() => {
    if (kind !== 'person' || valueTouched || (!description.trim() && traits.length === 0)) return
    const seq = ++suggestSeq.current
    const timer = setTimeout(async () => {
      try {
        const res = await runAi(suggestValueTask, {
          name: firstName.trim() || 'this person',
          relation,
          prior,
          description,
          traits: traits.map((t) => t.text),
        })
        if (seq !== suggestSeq.current) return
        setSuggestion(res)
        setValue(applyValueDelta(prior, res.data.delta))
        setValueReason(res.data.reason)
      } catch {
        // No suggestion: the type prior stands. Failures show only in the AI view.
      }
    }, 1200)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notesKey, valueTouched, kind])

  // Quietly suggest gravity from what they do and your notes (unless you've set it yourself).
  const gravityKey = `${role.trim()}|${description.trim()}|${traits.map((t) => t.text).join('|')}`
  useEffect(() => {
    if (kind !== 'person' || gravityTouched || (!role.trim() && !description.trim())) return
    const seq = ++gravitySeq.current
    const timer = setTimeout(async () => {
      try {
        const res = await runAi(suggestGravityTask, {
          name: firstName.trim() || 'this person',
          role,
          relation,
          description,
          traits: traits.map((t) => t.text),
        })
        if (seq !== gravitySeq.current || !res.data.known) return
        setGravitySuggestion(res)
        setGravity(normalizeValue(res.data.gravity))
        setGravityReason(res.data.reason)
      } catch {
        // No suggestion: gravity stays unrated.
      }
    }, 1200)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gravityKey, gravityTouched, kind])

  const addTrait = async () => {
    const text = traitDraft.trim()
    if (!text) return
    setTraitDraft('')
    setTraits((ts) => [...ts, { text, source: 'manual' }])
    try {
      const res = await runAi(structureTraitTask, { personName: firstName.trim() || 'this person', trait: text })
      setTraits((ts) => ts.map((t) => (t.text === text && !t.sentiment ? { ...t, ...res.data } : t)))
      setLastTraitRun(res)
    } catch {
      // Kept as plain text.
    }
  }

  /** Checks every field; returns cleaned values or records inline errors. */
  const validate = () => {
    const errs: typeof errors = {}
    const out = { firstName: '', lastName: '', name: '', email: '', phone: '', dob: '', website: '', socials: [] as Social[] }
    if (kind === 'person') {
      const f = checkName(firstName, 'First name')
      if (f.ok) out.firstName = f.value
      else errs.firstName = f.error
      const l = checkOptionalName(lastName)
      if (l.ok) out.lastName = l.value
      else errs.lastName = l.error
      if (email.trim()) {
        const c = checkEmail(email)
        if (c.ok) out.email = c.value
        else errs.email = c.error
      }
      if (phone.trim()) {
        const c = checkPhone(phone, LOCAL_COUNTRY)
        if (c.ok) out.phone = c.value.e164
        else errs.phone = c.error
      }
      if (dob) {
        const c = checkBirthday(dob)
        if (c.ok) out.dob = c.value
        else errs.dob = c.error
      }
    } else {
      if (!placeName.trim()) errs.name = 'Name is required'
      out.name = placeName.trim().replace(/\s+/g, ' ')
      if (website.trim()) {
        const c = checkWebsite(website)
        if (c.ok) out.website = c.value
        else errs.website = c.error
      }
    }
    const s = cleanSocials(socials)
    if (s.ok) out.socials = s.value
    else errs.socials = s.error
    setErrors(errs)
    return Object.keys(errs).length ? null : out
  }

  // Auto-find: with 4 facts (full name, email, phone, birthday) Tela quietly checks whether they're
  // on Tela and offers to link and connect when you save. Never for someone already linked.
  const [found, setFound] = useState<{ uid: string; name: string; role?: string | undefined } | null>(null)
  const [linkFound, setLinkFound] = useState(false)
  const canLink = kind === 'person' && !pre && (!e || e.linkStatus === 'none' || e.linkStatus === 'suggested')
  const em = checkEmail(email)
  const ph = phone.trim() ? checkPhone(phone, LOCAL_COUNTRY) : null
  const findQuery = {
    firstName: firstName.trim(),
    ...(lastName.trim() ? { lastName: lastName.trim() } : {}),
    ...(em.ok ? { email: em.value } : {}),
    ...(ph?.ok ? { phone: ph.value.e164 } : {}),
    ...(/^\d{4}-\d{2}-\d{2}$/.test(dob) ? { dob } : {}),
  }
  const factCount = (findQuery.firstName && findQuery.lastName ? 1 : 0) + (findQuery.email ? 1 : 0) + (findQuery.phone ? 1 : 0) + (findQuery.dob ? 1 : 0)
  const findKey = canLink && factCount >= 4 ? JSON.stringify(findQuery) : ''
  useEffect(() => {
    if (!findKey) return
    let live = true
    const timer = setTimeout(() => {
      callFind(JSON.parse(findKey) as Parameters<typeof callFind>[0]).then(
        (r) => {
          if (!live) return
          setFound(r.found && r.found.uid !== e?.linkedUid ? r.found : null)
          setLinkFound(false)
        },
        () => undefined,
      )
    }, 800)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [findKey, e?.linkedUid])
  const onTela = findKey ? found : null
  // Already linked to one of your stars: say so instead of offering a duplicate.
  const already = onTela ? allNodes.find((x) => x.node.linkedUid === onTela.uid && x.id !== existing?.id) : undefined

  // Smart add: describe them in a sentence; the private AI fills in the form (you review and save).
  const [smartText, setSmartText] = useState('')
  const [smartBusy, setSmartBusy] = useState(false)
  const [smartNote, setSmartNote] = useState<string | null>(null)
  const runSmartAdd = async () => {
    const text = smartText.trim()
    if (!text) return
    setSmartBusy(true)
    setSmartNote(null)
    try {
      let r: SmartAdd
      let viaAi = true
      try {
        r = (await runAi(smartAddTask, { text })).data
      } catch {
        r = smartAddFallback(text)
        viaAi = false
      }
      if (r.firstName) setFirstName(r.firstName)
      if (r.lastName) setLastName(r.lastName)
      if (r.role) setRole(r.role)
      onType(r.relation)
      setValue(Math.round(r.closeness * 2) / 2)
      setValueTouched(true)
      setValueReason('From your note')
      const placeHit = r.place ? places.find((pl) => pl.node.name.toLowerCase().includes(r.place.toLowerCase()) || r.place.toLowerCase().includes(pl.node.name.toLowerCase())) : undefined
      if (placeHit) setPlaceId(placeHit.id)
      if (r.email && checkEmail(r.email).ok) setEmail(r.email)
      if (r.phone && checkPhone(r.phone, LOCAL_COUNTRY).ok) setPhone(r.phone)
      if (/^\d{4}-\d{2}-\d{2}$/.test(r.birthday)) setDob(r.birthday)
      if (r.traits.length) setTraits((ts) => [...ts, ...r.traits.filter((t) => !ts.some((x) => x.text === t.text)).map((t) => ({ text: t.text, sentiment: t.sentiment, source: 'manual' }))])
      if (!description.trim()) setDescription(r.place && !placeHit ? `${text}\n(Known from ${r.place}.)` : text)
      setSmartNote(viaAi ? 'Filled in from your note. Check it over, then add them.' : 'Filled in what I could. Check the rest below.')
    } catch {
      setSmartNote("Couldn't read that right now. Fill in the form below.")
    } finally {
      setSmartBusy(false)
    }
  }

  const onSubmit = async (ev: FormEvent) => {
    ev.preventDefault()
    setSubmitted(true)
    if (!uid) return
    const v = validate()
    if (!v) return
    const base = {
      value: Math.min(normalizeValue(value, kind === 'person' ? VALUE_MANUAL_MIN : 0.5), cap ?? 10),
      // Set by Functions after a declined request; kept as is (rules refuse any change).
      ...(cap != null ? { cap } : {}),
      ...(e?.crush ? { crush: e.crush } : {}),
      ...(e?.bond ? { bond: e.bond } : {}),
      valueReason: valueReason || undefined,
      gravity: gravity != null ? normalizeValue(gravity) : undefined,
      gravityReason: gravity != null ? gravityReason || undefined : undefined,
      description: description.trim() || undefined,
      traits,
      socials: v.socials,
      newsPull,
      linkStatus: onTela && !already && linkFound ? ('suggested' as const) : (e?.linkStatus ?? (pre ? (pre.linkStatus ?? 'confirmed') : 'none')),
      linkedUid: onTela && !already && linkFound ? onTela.uid : (e?.linkedUid ?? pre?.linkedUid),
      publicEntityId: e?.publicEntityId,
      hidden: e?.hidden ?? false,
      source: e?.source ?? (pre ? 'backfill' : 'manual'),
    }
    const candidate =
      kind === 'person'
        ? {
            ...base,
            kind: 'person' as const,
            name: displayName(v.firstName, v.lastName),
            firstName: v.firstName,
            lastName: v.lastName || undefined,
            role: role.trim() || undefined,
            type: ptype,
            subtype: ptype === 'family' ? subtype : undefined,
            placeId: placeId || undefined,
            dob: v.dob || undefined,
            contacts: [
              ...(v.email ? [{ kind: 'email' as const, value: v.email }] : []),
              ...(v.phone ? [{ kind: 'phone' as const, value: v.phone }] : []),
              ...(person?.contacts.filter((c) => c !== firstEmail && c !== firstPhone) ?? []),
            ],
          }
        : { ...base, kind: 'place' as const, name: v.name, type: placeType, website: v.website || undefined }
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
        onSaved(existing.id, { connect: !!(onTela && !already && linkFound) })
      } else {
        onSaved(await createNode(db, uid, parsed.data), { connect: !!(onTela && !already && linkFound) })
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      setSaving(false)
    }
  }

  const canSave = kind === 'person' ? !!firstName.trim() : !!placeName.trim()

  return (
    <form onSubmit={onSubmit} className="text-[13px]">
      {!existing && !pre && onFind && (
        <button type="button" className="mb-3 flex w-full items-center gap-2 rounded-xl border border-gold/40 bg-gold/[0.06] px-3 py-2 text-left text-[12.5px] hover:border-gold" onClick={onFind}>
          <Search size={14} className="text-gold" />
          <span className="flex-1">
            <b className="text-ink">{kind === 'person' ? 'Already on Tela?' : 'Looking for a person?'}</b> <span className="text-ink-2">Find them on Tela and connect.</span>
          </span>
          <span className="font-mono text-[10px] font-bold tracking-[0.12em] text-gold uppercase">Find on Tela</span>
        </button>
      )}
      <p className="hud-label mb-3">{existing ? `Edit ${kind}` : kind === 'person' ? 'Add a person' : 'Add a place'}</p>
      {kind === 'person' && !existing && !pre && (
        <div className="mb-3 rounded-xl border border-device/40 bg-device/[0.05] p-3">
          <p className="flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-[0.14em] text-device uppercase">
            <Sparkles size={12} /> Smart add
          </p>
          <textarea
            className="input mt-2 min-h-[56px] text-[12.5px]"
            value={smartText}
            onChange={(ev) => setSmartText(ev.target.value)}
            maxLength={600}
            placeholder="Met Dana Kim at NeurIPS, PM at Northwind, loves bouldering, birthday 1994-03-03"
          />
          <div className="mt-1.5 flex items-center gap-2">
            <button type="button" className="btn btn-sm" disabled={smartBusy || !smartText.trim()} onClick={() => void runSmartAdd()}>
              <Sparkles size={12} /> {smartBusy ? 'Reading…' : 'Fill in the form'}
            </button>
            <span className="text-[11.5px] text-ink-3">{smartNote ?? 'Stays private: read on your device when possible.'}</span>
          </div>
        </div>
      )}
      {onTela && already && (
        <p className="mb-3 rounded-xl border border-line px-3 py-2 text-[12.5px] text-ink-2">
          {onTela.name} is on Tela and already on your map as <b className="text-ink">{already.node.name}</b>.
        </p>
      )}
      {onTela && !already && (
        <div className="mb-3 rounded-xl border-2 border-gold/60 bg-gold/[0.08] p-3 shadow-[0_0_18px_rgba(255,196,90,.15)]">
          <p className="text-[13px]">
            <b className="text-ink">{onTela.name}</b> <span className="member ml-1">ON TELA</span>
            {onTela.role && <span className="block text-[12px] text-ink-2">{onTela.role}</span>}
          </p>
          <label className="mt-2 flex items-center gap-2 text-[12.5px]">
            <input type="checkbox" className="accent-[var(--color-gold)]" checked={linkFound} onChange={(ev) => setLinkFound(ev.target.checked)} />
            <UserCheck size={13} className="text-gold" /> That's them: connect when I save
          </label>
        </div>
      )}

      {kind === 'person' ? (
        <div className="grid grid-cols-2 gap-2">
          <Field label="First name" error={errors.firstName}>
            <input className="input" value={firstName} onChange={(ev) => setFirstName(ev.target.value)} autoFocus required maxLength={60} placeholder="Linus" aria-invalid={!!errors.firstName} />
          </Field>
          <Field label="Last name" hint="optional" error={errors.lastName}>
            <input className="input" value={lastName} onChange={(ev) => setLastName(ev.target.value)} maxLength={60} placeholder="Engelbart" aria-invalid={!!errors.lastName} />
          </Field>
        </div>
      ) : (
        <Field label="Name" error={errors.name}>
          <input className="input" value={placeName} onChange={(ev) => setPlaceName(ev.target.value)} autoFocus required maxLength={120} placeholder="Northwind Labs" />
        </Field>
      )}

      {kind === 'person' && (
        <Field label="What they do" hint="optional">
          <input className="input" value={role} onChange={(ev) => setRole(ev.target.value)} maxLength={100} placeholder="Partner at a16z" />
        </Field>
      )}

      {kind === 'person' ? (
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

      {kind === 'person' && (
        <div className={`mb-3 rounded-xl border p-3 ${hasContact ? 'border-line' : 'border-gold/40 bg-gold/[0.04]'}`}>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Email" error={errors.email}>
              <input
                className="input"
                type="email"
                value={email}
                onChange={(ev) => setEmail(ev.target.value)}
                onBlur={() => email.trim() && setErrors((er) => ({ ...er, email: checkEmailError(email) }))}
                placeholder="linus@example.com"
                aria-invalid={!!errors.email}
              />
            </Field>
            <Field label="Phone" error={errors.phone}>
              <input
                className="input"
                type="tel"
                value={phone}
                onChange={(ev) => setPhone(ev.target.value)}
                onBlur={() => {
                  if (!phone.trim()) return setErrors((er) => ({ ...er, phone: undefined }))
                  const c = checkPhone(phone, LOCAL_COUNTRY)
                  if (c.ok) setPhone(c.value.display)
                  setErrors((er) => ({ ...er, phone: c.ok ? undefined : c.error }))
                }}
                placeholder="+1 415 555 0100"
                aria-invalid={!!errors.phone}
              />
            </Field>
          </div>
          <p className={`-mt-1 text-[12px] ${hasContact || e?.linkStatus === 'confirmed' ? 'text-ink-3' : 'text-gold'}`}>
            {(pre && pre.linkStatus !== 'suggested') || e?.linkStatus === 'confirmed'
              ? `Private to you. You're already connected with ${first} on Tela; this is for invites and reminders.`
              : hasContact
                ? `Private to you. If ${first} joins Tela, this is how you'll be connected.`
                : `Add at least one. It's how Tela connects you when ${first} joins.`}
          </p>
        </div>
      )}

      <div className={`mb-3 rounded-xl border p-3 ${socials.some((s) => s.handle.trim()) ? 'border-line' : 'border-gold/25'}`}>
        <span className="field-label">
          Socials <span>{kind === 'person' ? 'helps confirm it’s really them' : 'for news'}</span>
        </span>
        <SocialsEditor value={socials} onChange={setSocials} max={4} showErrors={submitted} />
        {errors.socials && <p className="mt-1 text-[12px] text-coral">{errors.socials}</p>}
      </div>

      <div className="card mb-3 p-3">
        <div className="flex items-center justify-between">
          <span className="field-label mb-0">Closeness · private</span>
          <span className="font-mono text-[20px] font-bold text-gold">{value.toFixed(1)}</span>
        </div>
        <input
          className="value-range mt-1"
          type="range"
          min={kind === 'person' ? VALUE_MANUAL_MIN : 0.5}
          max={cap ?? 10}
          step={0.5}
          value={Math.min(value, cap ?? 10)}
          onChange={(ev) => {
            setValue(Number(ev.target.value))
            setValueTouched(true)
            setValueReason(undefined)
          }}
          aria-label="How close you are"
        />
        <ValueBar value={value} />
        {cap != null && <p className="mt-1 text-[12px] text-coral">Capped at {cap} until you're connected with {first}.</p>}
        <div className="mt-1 text-[12px] text-ink-3">
          {valueReason ? (
            <span className="flex items-start gap-2 text-ink-2">
              {suggestion && <InferenceBadge source={suggestion.source} route={suggestion.route} />}
              <span>Based on your notes: {valueReason}</span>
            </span>
          ) : kind === 'person' ? (
            valueTouched ? 'Set by you' : `${relation} usually starts at ${prior}. Add notes and it adjusts.`
          ) : (
            'How tied you are to this place'
          )}
        </div>
      </div>

      <div className="card mb-3 p-3">
        <div className="flex items-center justify-between">
          <span className="field-label mb-0">Gravity · private</span>
          {gravity != null ? (
            <span className="font-mono text-[20px] font-bold text-[#7fd6f7]">{gravity.toFixed(1)}</span>
          ) : (
            <span className="font-mono text-[12px] text-ink-3">not rated</span>
          )}
        </div>
        <input
          className={`gravity-range mt-1 ${gravity == null ? 'opacity-40' : ''}`}
          type="range"
          min={0.5}
          max={10}
          step={0.5}
          value={gravity ?? 5}
          onChange={(ev) => {
            setGravity(Number(ev.target.value))
            setGravityTouched(true)
            setGravityReason(undefined)
          }}
          aria-label="Gravity"
        />
        {gravity != null && <ValueBar value={gravity} ramp="gravity" />}
        <div className="mt-1 flex items-start justify-between gap-2 text-[12px] text-ink-3">
          {gravityReason ? (
            <span className="flex items-start gap-2 text-ink-2">
              {gravitySuggestion && <InferenceBadge source={gravitySuggestion.source} route={gravitySuggestion.route} />}
              <span>Based on what you wrote: {gravityReason}</span>
            </span>
          ) : (
            <span>
              {kind === 'person'
                ? 'How much pull they have: how connected they are, how many doors they could open. Not how close you are.'
                : 'How much pull this place has (a well-known firm, a big conference).'}
            </span>
          )}
          {gravity != null && (
            <button
              type="button"
              className="flex-none text-ink-3 hover:text-ink"
              onClick={() => {
                setGravity(undefined)
                setGravityReason(undefined)
                setGravityTouched(true)
              }}
            >
              Clear
            </button>
          )}
        </div>
      </div>

      <Field label="Notes · private">
        <textarea className="input min-h-[64px]" value={description} onChange={(ev) => setDescription(ev.target.value)} maxLength={2000} placeholder={kind === 'person' ? 'Met at a hackathon; we shipped 4 projects together…' : 'What this place means to you'} />
      </Field>

      {kind === 'person' && (
        <Field label="Traits · private">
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
              placeholder="Loves blue hydrangeas"
              maxLength={100}
            />
            <button type="button" className="btn btn-ghost" onClick={() => void addTrait()} aria-label="Add trait">
              <Plus size={14} />
            </button>
          </div>
          {lastTraitRun && (
            <div className="mt-1.5">
              <InferenceBadge source={lastTraitRun.source} route={lastTraitRun.route} />
            </div>
          )}
          <ul className="mt-1.5">
            {traits.map((t, i) => (
              <li key={`${t.text}-${i}`} className="flex items-center gap-2 border-b border-dashed border-line py-1">
                <span className="w-[62px] flex-none font-mono text-[9.5px] font-bold tracking-[0.1em] text-ink-3 uppercase">{t.sentiment ?? 'note'}</span>
                <span className="flex-1">{t.text}</span>
                <button type="button" className="text-ink-3 hover:text-coral" onClick={() => setTraits((ts) => ts.filter((_, j) => j !== i))} aria-label={`Remove ${t.text}`}>
                  <X size={13} />
                </button>
              </li>
            ))}
          </ul>
        </Field>
      )}

      {kind === 'person' ? (
        <Field label="Birthday" hint="for reminders" error={errors.dob}>
          <input className="input" type="date" value={dob} onChange={(ev) => setDob(ev.target.value)} aria-invalid={!!errors.dob} />
        </Field>
      ) : (
        <Field label="Website" error={errors.website}>
          <input
            className="input"
            value={website}
            onChange={(ev) => setWebsite(ev.target.value)}
            onBlur={() => {
              if (!website.trim()) return
              const c = checkWebsite(website)
              if (c.ok) setWebsite(c.value)
              setErrors((er) => ({ ...er, website: c.ok ? undefined : c.error }))
            }}
            placeholder="northwind.example"
            aria-invalid={!!errors.website}
          />
        </Field>
      )}

      <label className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-line px-3 py-2.5">
        <span>
          <span className="block font-semibold">News Pull</span>
          <span className="text-[12px] text-ink-3">Watch the public web for news{value >= 8 ? ' (always on at 8 and up)' : ''}</span>
        </span>
        <input type="checkbox" className="h-4 w-4 accent-[var(--color-gold)]" checked={newsPull} onChange={(ev) => setNewsPull(ev.target.checked)} />
      </label>

      {error && <p className="mb-3 text-[12.5px] text-coral">{error}</p>}
      <div className="flex gap-2">
        <button className="btn btn-primary flex-1" disabled={saving || !canSave}>
          {saving ? 'Saving…' : existing ? 'Save changes' : kind === 'person' ? 'Add to my map' : 'Add place'}
        </button>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}

function Field({ label, hint, error, children }: { label: string; hint?: string | undefined; error?: string | undefined; children: ReactNode }) {
  return (
    <label className="mb-3 block">
      <span className="field-label">
        {label}
        {hint && <span>{hint}</span>}
      </span>
      {children}
      {error && <span className="mt-1 block text-[12px] text-coral">{error}</span>}
    </label>
  )
}

function checkEmailError(email: string): string | undefined {
  const c = checkEmail(email)
  return c.ok ? undefined : c.error
}
