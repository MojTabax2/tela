import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { checkEmail, checkName, checkOptionalName, FACT_MAX, FACT_MIN, OnboardingInput, splitName, type StructuredTrait } from '@tela/core'
import { runAi, type AiResult } from '../ai/index.ts'
import { useAiInsights } from '../ai/insights.ts'
import { structureTraitTask } from '../ai/tasks/structureTrait.ts'
import { completeOnboarding } from '../data/repos/profile.ts'
import { signOut, useDb, useSession } from '../data/session.ts'
import { DeviceModelCard } from '../components/DeviceModelCard.tsx'
import { InferenceBadge } from '../components/InferenceBadge.tsx'
import { StarField } from '../components/StarField.tsx'
import { TelaMark } from '../components/TelaMark.tsx'

type Field = 'firstName' | 'lastName' | 'dob' | 'email' | 'fact'

/**
 * The profile gate: "Light your star". Four fields, then the map opens.
 * The interesting fact is structured on-device as you type (the first hybrid-AI moment).
 */
export function OnboardingPage() {
  const user = useSession((s) => s.user)
  const db = useDb()
  const fromName = splitName(user?.displayName ?? '')
  const [firstName, setFirstName] = useState(fromName.firstName)
  const [lastName, setLastName] = useState(fromName.lastName ?? '')
  const insights = useAiInsights((s) => s.on)
  const [dob, setDob] = useState('')
  const [email, setEmail] = useState(user?.email ?? '')
  const [fact, setFact] = useState('')
  /** The on-device structuring of the fact, and the exact text it was made from. */
  const [structured, setStructured] = useState<{ text: string; result: AiResult<StructuredTrait> } | null>(null)
  const [structuring, setStructuring] = useState(false)
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const lastStructured = useRef('')

  const fromGoogle = !!user && !user.isAnonymous && !!user.email
  const emailVerified = !!user?.emailVerified && !!user.email && user.email === email.trim().toLowerCase()

  const parsed = useMemo(
    () => OnboardingInput.safeParse({ firstName, lastName: lastName.trim() || undefined, dob, email, fact: { text: fact } }),
    [firstName, lastName, dob, email, fact],
  )
  const issues = useMemo(() => {
    const out: Partial<Record<Field, string>> = {}
    // Format checks first (clearer messages), then the gate schema.
    const f = checkName(firstName, 'First name')
    if (!f.ok) out.firstName = f.error
    const l = checkOptionalName(lastName)
    if (!l.ok) out.lastName = l.error
    const em = checkEmail(email)
    if (!em.ok) out.email = em.error
    if (!parsed.success) for (const i of parsed.error.issues) out[i.path[0] as Field] ??= i.message
    return out
  }, [parsed, firstName, lastName, email])
  const okCount = (['firstName', 'dob', 'email', 'fact'] as const).filter((f) => !issues[f]).length

  // Structure the fact on-device once typing pauses.
  useEffect(() => {
    const text = fact.trim()
    if (text.length < FACT_MIN || text === lastStructured.current) return
    const timer = setTimeout(async () => {
      lastStructured.current = text
      setStructuring(true)
      try {
        setStructured({ text, result: await runAi(structureTraitTask, { personName: firstName.trim() || 'me', trait: text }) })
      } catch {
        setStructured(null) // still fine: the fact is saved as text
      } finally {
        setStructuring(false)
      }
    }, 900)
    return () => clearTimeout(timer)
  }, [fact, firstName])

  if (!user) return null

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setTouched({ firstName: true, lastName: true, dob: true, email: true, fact: true })
    if (!parsed.success || Object.keys(issues).length) return
    setSaving(true)
    setError(null)
    try {
      const s = structured?.text === fact.trim() ? structured.result.data : undefined
      await completeOnboarding(db, user.uid, { ...parsed.data, fact: { ...parsed.data.fact, ...s } }, emailVerified)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      setSaving(false)
    }
  }

  const show = (f: Field) => (touched[f] ? issues[f] : undefined)

  return (
    <main className="sky-bg relative grid min-h-dvh place-items-center overflow-hidden px-4 py-10">
      <StarField />
      <form onSubmit={onSubmit} noValidate className="card relative w-full max-w-[460px] bg-panel/90 p-7 shadow-2xl">
        <div className="flex items-center justify-between">
          <TelaMark withWord />
          <button type="button" className="text-xs text-ink-3 hover:text-ink" onClick={() => void signOut()}>
            Sign out
          </button>
        </div>
        <p className="hud-label mt-6">Before your map opens</p>
        <h1 className="mt-1 text-[22px] font-bold">Light your star</h1>
        <p className="text-[13px] text-ink-3">
          About a minute. Confirmed connections see your name and your fact. Date of birth and email stay private.
        </p>
        <div className="my-4 flex gap-1.5" aria-label={`${okCount} of 4 done`}>
          {[0, 1, 2, 3].map((i) => (
            <i
              key={i}
              className={`h-1 flex-1 rounded-full ${i < okCount ? 'bg-gold shadow-[0_0_10px_rgba(255,196,90,.45)]' : 'bg-line-2'}`}
            />
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <Labeled label="First name" hint={fromGoogle && fromName.firstName && firstName === fromName.firstName ? 'from Google' : undefined} error={show('firstName')}>
            <input className="input" value={firstName} onChange={(e) => setFirstName(e.target.value)} onBlur={() => setTouched((t) => ({ ...t, firstName: true }))} autoComplete="given-name" aria-invalid={!!show('firstName')} />
          </Labeled>
          <Labeled label="Last name" hint="optional" error={show('lastName')}>
            <input className="input" value={lastName} onChange={(e) => setLastName(e.target.value)} onBlur={() => setTouched((t) => ({ ...t, lastName: true }))} autoComplete="family-name" aria-invalid={!!show('lastName')} />
          </Labeled>
        </div>
        <Labeled label="Date of birth" hint="private" error={show('dob')}>
          <input className="input" type="date" value={dob} onChange={(e) => setDob(e.target.value)} onBlur={() => setTouched((t) => ({ ...t, dob: true }))} autoComplete="bday" aria-invalid={!!show('dob')} />
        </Labeled>
        <Labeled label="Email" hint={emailVerified ? '✓ verified' : 'private'} hintClass={emailVerified ? 'text-device' : undefined} error={show('email')}>
          <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} onBlur={() => setTouched((t) => ({ ...t, email: true }))} autoComplete="email" aria-invalid={!!show('email')} />
        </Labeled>
        <Labeled label="One interesting fact about you" hint="required" hintClass="text-gold" error={show('fact')}>
          <input
            className="input border-gold/45"
            value={fact}
            maxLength={FACT_MAX}
            placeholder="I sailed solo from San Francisco to Hawaii"
            onChange={(e) => setFact(e.target.value)}
            onBlur={() => setTouched((t) => ({ ...t, fact: true }))}
            aria-invalid={!!show('fact')}
          />
          <div className="mt-2 flex min-h-[22px] flex-wrap items-center gap-1.5">
            {insights && structuring && <span className="hud-label">structuring…</span>}
            {insights && !structuring && structured?.text === fact.trim() && (
              <>
                <InferenceBadge source={structured.result.source} route={structured.result.route} />
                {[structured.result.data.sentiment, structured.result.data.object, structured.result.data.category].map((v) => (
                  <span key={v} className="rounded-md bg-line px-1.5 py-0.5 font-mono text-[10.5px] text-ink-2">
                    {v}
                  </span>
                ))}
              </>
            )}
          </div>
        </Labeled>

        {insights && (
          <div className="mt-3">
            <DeviceModelCard compact />
          </div>
        )}

        <button className="btn btn-primary mt-5 w-full py-3 text-[14px]" disabled={saving}>
          {saving ? 'Lighting your star…' : 'Open my map'}
        </button>
        {error && <p className="mt-3 text-sm text-coral">{error}</p>}
        <p className="mt-3 text-center text-[12px] text-ink-3">Map, Reach, News and Inbox stay locked until these four are in.</p>
      </form>
    </main>
  )
}

function Labeled({
  label,
  hint,
  hintClass,
  error,
  children,
}: {
  label: string
  hint?: string | undefined
  hintClass?: string | undefined
  error?: string | undefined
  children: ReactNode
}) {
  return (
    <label className="mb-3 block">
      <span className="field-label">
        {label}
        {hint && <span className={hintClass ?? ''}>{hint}</span>}
      </span>
      {children}
      {error && <span className="mt-1 block text-[12px] text-coral">{error}</span>}
    </label>
  )
}
