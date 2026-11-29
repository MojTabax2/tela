import { useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Check, Plus, X } from 'lucide-react'
import { doc, setDoc } from 'firebase/firestore'
import {
  checkCity,
  checkEmail,
  checkName,
  checkOptionalName,
  checkPhone,
  FACT_MAX,
  FINDABLE_FIELDS,
  formatPhone,
  isFindable,
  isValidDob,
  ProfileDetails,
  profileCompleteness,
  profileNameParts,
  reachUnlock,
  type FindableField,
  type NodeTrait,
  type ProfileDoc,
  type Social,
} from '@tela/core'
import { runAi } from '../ai/index.ts'
import { setAiInsights, useAiInsights } from '../ai/insights.ts'
import { structureTraitTask } from '../ai/tasks/structureTrait.ts'
import { useMyData } from '../data/myData.ts'
import { saveProfileDetails, setFindable, type WorkplaceAction } from '../data/repos/profile.ts'
import { callEnterDemo } from '../data/callables.ts'
import { switchWorld, useDb, useSession } from '../data/session.ts'
import { DEMO_WORLD_ENABLED } from '../firebase/config.ts'
import { LOCAL_COUNTRY } from '../lib/locale.ts'
import { ActivityPanel } from '../components/ActivityPanel.tsx'
import { DeviceModelCard } from '../components/DeviceModelCard.tsx'
import { SocialsEditor } from '../components/SocialsEditor.tsx'
import { TraitsEditor } from '../components/TraitsEditor.tsx'
import { ConnectCode } from '../features/me/ConnectCode.tsx'
import { PushToggle } from '../features/me/PushToggle.tsx'
import { LinkedInImport } from '../features/linkedin/LinkedInImport.tsx'
import { SignInCard } from '../features/me/SignInCard.tsx'
import { YourNews } from '../features/me/YourNews.tsx'
import { cleanSocials } from '../lib/socials.ts'

/**
 * The single disclosure line for Demo mode (docs/07-demo-world.md). It lives here,
 * next to the toggle, and nowhere else in the flow. Edit the wording as you like.
 */
const DEMO_DISCLOSURE =
  'Demo mode uses a synthetic network. People, contact details and relationships are fictional; public figures appear with public information only.'

type Err = Partial<Record<'firstName' | 'lastName' | 'dob' | 'fact' | 'city' | 'phones' | 'emails' | 'socials' | 'work', string>>

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

export function MePage() {
  const profile = useMyData((s) => s.profile)
  // Remount the editor when the profile first arrives so the form starts from saved values.
  return <MeEditor key={profile ? 'loaded' : 'empty'} profile={profile} />
}

function MeEditor({ profile }: { profile: ProfileDoc | null }) {
  const user = useSession((s) => s.user)
  const world = useSession((s) => s.world)
  const switching = useSession((s) => s.switching)
  const nodes = useMyData((s) => s.nodes)
  const db = useDb()
  const insights = useAiInsights((s) => s.on)

  const names = profileNameParts(profile)
  const [firstName, setFirstName] = useState(names.firstName)
  const [lastName, setLastName] = useState(names.lastName ?? '')
  const [dob, setDob] = useState(profile?.dob ?? '')
  const [fact, setFact] = useState(profile?.fact?.text ?? '')
  const [phones, setPhones] = useState<string[]>((profile?.phones ?? []).map(formatPhone))
  const [emails, setEmails] = useState<string[]>(profile?.emails ?? [])
  const [city, setCity] = useState(profile?.city ?? '')
  const [company, setCompany] = useState(profile?.work?.company ?? '')
  const [title, setTitle] = useState(profile?.work?.title ?? '')
  const [jobChange, setJobChange] = useState<'new' | 'rename'>('new')
  const [school, setSchool] = useState(profile?.school ?? '')
  const [bio, setBio] = useState(profile?.bio ?? '')
  const [interests, setInterests] = useState<string[]>(profile?.interests ?? [])
  // Your traits follow the saved profile (e.g. one kept from your news) until you edit them here.
  const [traitEdits, setTraitEdits] = useState<NodeTrait[] | null>(null)
  const traits = traitEdits ?? profile?.traits ?? []
  const setTraits = (next: NodeTrait[] | ((prev: NodeTrait[]) => NodeTrait[])) =>
    setTraitEdits((prev) => (typeof next === 'function' ? next(prev ?? useMyData.getState().profile?.traits ?? []) : next))
  const [interestDraft, setInterestDraft] = useState('')
  const [socials, setSocials] = useState<Social[]>(profile?.socials?.length ? profile.socials : [{ platform: 'Instagram', handle: '' }])
  const [errors, setErrors] = useState<Err>({})
  const [submitted, setSubmitted] = useState(false)
  const [saving, setSaving] = useState(false)
  const [resetting, setResetting] = useState(false)
  const [saved, setSaved] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  if (!user) return null

  const workNode = profile?.workNodeId ? nodes.find((n) => n.id === profile.workNodeId) : undefined
  const companyChanged = !!workNode && !!company.trim() && !same(workNode.node.name, company)

  // Live preview of how lit your star will be once saved.
  const draft: ProfileDoc = {
    ...profile,
    firstName,
    lastName,
    dob,
    fact: profile?.fact ? { ...profile.fact, text: fact } : { text: fact, visible: true },
    phones: phones.filter((p) => p.trim()),
    emails: emails.filter((e) => e.trim()),
    city,
    work: { company, title },
    school,
    bio,
    interests,
    traits,
    socials: socials.filter((s) => s.handle.trim()),
  }
  const c = profileCompleteness(draft)
  const people = nodes.filter((n) => n.node.kind === 'person').length
  const reach = reachUnlock(c.score, people, world === 'demo')

  /** What saving should do to the workplace on your map. */
  const workplaceAction = (): WorkplaceAction => {
    const name = company.trim().replace(/\s+/g, ' ')
    if (!name) return { kind: 'none' }
    if (workNode) {
      if (same(workNode.node.name, name)) return { kind: 'none' }
      return jobChange === 'rename' ? { kind: 'rename', nodeId: workNode.id, company: name } : { kind: 'create', company: name, title: title.trim() || undefined }
    }
    // Linked before but you removed it from your map: respect that unless the company changed.
    if (profile?.workNodeId && profile.work?.company && same(profile.work.company, name)) return { kind: 'none' }
    const existing = nodes.find((n) => n.node.kind === 'place' && same(n.node.name, name))
    return existing ? { kind: 'adopt', nodeId: existing.id } : { kind: 'create', company: name, title: title.trim() || undefined }
  }

  const onSave = async (e: FormEvent) => {
    e.preventDefault()
    setSubmitted(true)
    setError(null)
    setSaved(null)
    const errs: Err = {}
    const f = checkName(firstName, 'First name')
    if (!f.ok) errs.firstName = f.error
    const l = checkOptionalName(lastName)
    if (!l.ok) errs.lastName = l.error
    if (!isValidDob(dob)) errs.dob = 'Enter your real date of birth'
    if (fact.trim().length < 3) errs.fact = 'Share one interesting fact about yourself'
    let cityValue: string | undefined
    if (city.trim()) {
      const cc = checkCity(city)
      if (cc.ok) cityValue = cc.value
      else errs.city = cc.error
    }
    const phoneValues: string[] = []
    for (const p of phones.filter((x) => x.trim())) {
      const pc = checkPhone(p, LOCAL_COUNTRY)
      if (pc.ok) phoneValues.push(pc.value.e164)
      else errs.phones = pc.error
    }
    const emailValues: string[] = []
    for (const m of emails.filter((x) => x.trim())) {
      const ec = checkEmail(m)
      if (ec.ok) emailValues.push(ec.value)
      else errs.emails = ec.error
    }
    const sc = cleanSocials(socials)
    if (!sc.ok) errs.socials = sc.error
    setErrors(errs)
    if (Object.keys(errs).length || !f.ok || !l.ok || !sc.ok) return setError('Fix the highlighted fields.')

    const details = ProfileDetails.safeParse({
      firstName: f.value,
      lastName: l.value || undefined,
      emails: emailValues,
      phones: phoneValues,
      socials: sc.value,
      city: cityValue,
      work: company.trim() || title.trim() ? { company: company.trim() || undefined, title: title.trim() || undefined } : undefined,
      school: school.trim() || undefined,
      bio: bio.trim() || undefined,
      interests,
      traits,
    })
    if (!details.success) return setError(details.error.issues.map((i) => i.message).join(' · '))
    const factChanged = fact.trim() !== profile?.fact?.text
    const action = workplaceAction()
    setSaving(true)
    try {
      await saveProfileDetails(
        db,
        user.uid,
        details.data,
        { dob, ...(factChanged ? { fact: { text: fact.trim(), visible: profile?.fact?.visible ?? true } } : {}) },
        action,
      )
      setPhones(phoneValues.map(formatPhone))
      setTraitEdits(null)
      if (cityValue) setCity(cityValue)
      setSaved(
        action.kind === 'create'
          ? `Saved. ${action.company} is now on your map.`
          : action.kind === 'rename'
            ? `Saved. Your workplace is now ${action.company}.`
            : 'Saved',
      )
      if (factChanged) {
        // Re-structure the fact quietly; the saved text stands either way.
        runAi(structureTraitTask, { personName: f.value || 'me', trait: fact.trim() })
          .then((res) => setDoc(doc(db, 'users', user.uid), { fact: { text: fact.trim(), visible: true, ...res.data } }, { merge: true }))
          .catch(() => {})
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setSaving(false)
    }
  }

  const onToggleDemo = async () => {
    setError(null)
    try {
      await switchWorld(world === 'demo' ? 'real' : 'demo')
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  const done = (key: string) => c.items.find((i) => i.key === key)?.done ?? false

  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-5 py-8 lg:grid-cols-[1fr_340px]">
      <div className="space-y-4">
      <YourNews />
      <form onSubmit={onSave} className="space-y-4" noValidate>
        <section className="card p-5">
          <p className="hud-label">Your profile</p>
          <h1 className="mt-1 text-2xl font-bold">{[firstName, lastName].filter(Boolean).join(' ') || 'You'}</h1>
          <p className="text-[13px] text-ink-3">The more you add, the easier the people you know find you, and the warmer your introductions get.</p>
          <div className="mt-4 grid gap-x-3 sm:grid-cols-2">
            <F id="firstName" label="First name" done={!!firstName.trim()} error={errors.firstName}>
              <input id="firstName" className="input" value={firstName} onChange={(e) => setFirstName(e.target.value)} maxLength={60} aria-invalid={!!errors.firstName} />
            </F>
            <F id="lastName" label="Last name" done={done('lastName')} error={errors.lastName}>
              <input id="lastName" className="input" value={lastName} onChange={(e) => setLastName(e.target.value)} maxLength={60} aria-invalid={!!errors.lastName} />
            </F>
            <F id="dob" label="Date of birth" hint="private" done={done('dob')} error={errors.dob}>
              <input id="dob" className="input" type="date" value={dob} onChange={(e) => setDob(e.target.value)} aria-invalid={!!errors.dob} />
            </F>
            <F id="city" label="City" done={done('city')} error={errors.city}>
              <input
                id="city"
                className="input"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                onBlur={() => {
                  if (!city.trim()) return setErrors((er) => ({ ...er, city: undefined }))
                  const cc = checkCity(city)
                  if (cc.ok) setCity(cc.value)
                  setErrors((er) => ({ ...er, city: cc.ok ? undefined : cc.error }))
                }}
                maxLength={80}
                placeholder="Oakland, CA"
                aria-invalid={!!errors.city}
              />
            </F>
          </div>
          <F id="fact" label="Your interesting fact" done={done('fact')} error={errors.fact}>
            <input id="fact" className="input" value={fact} onChange={(e) => setFact(e.target.value)} maxLength={FACT_MAX} />
          </F>
          <F id="bio" label="A line about you" done={done('bio')}>
            <textarea id="bio" className="input min-h-[60px]" value={bio} onChange={(e) => setBio(e.target.value)} maxLength={280} placeholder="Builder of small useful things. Sails when the wind is right." />
          </F>
        </section>

        <section className="card p-5">
          <p className="hud-label">Socials</p>
          <p className="mt-1 text-[12.5px] text-ink-3">The strongest signal that a match is really you. Paste a profile link or type a handle.</p>
          <div id="social" className="mt-3">
            <SocialsEditor value={socials} onChange={setSocials} max={8} showErrors={submitted} />
            {errors.socials && <p className="mt-1 text-[12px] text-coral">{errors.socials}</p>}
          </div>
        </section>

        <section className="card p-5">
          <p className="hud-label">How people find you · private</p>
          <p className="mt-1 text-[12.5px] text-ink-3">Never shown to anyone. Tela uses these only to recognize you when someone who knows you adds them.</p>
          <Findability />
          <div className="mt-3 grid gap-x-3 sm:grid-cols-2">
            <F id="email" label="Email" hint={profile?.emailVerified ? '✓ verified' : 'primary'} done>
              <input id="email" className="input opacity-80" value={profile?.email ?? ''} readOnly />
            </F>
            <ListField
              id="phone"
              label="Phone"
              done={done('phone')}
              error={errors.phones}
              values={phones}
              onChange={setPhones}
              max={3}
              placeholder="+1 415 555 0100"
              type="tel"
              normalize={(v) => {
                const pc = checkPhone(v, LOCAL_COUNTRY)
                return pc.ok ? { value: pc.value.display } : { error: pc.error }
              }}
            />
          </div>
          <ListField
            id="emails"
            label="Other emails (school, work, old)"
            error={errors.emails}
            values={emails}
            onChange={setEmails}
            max={3}
            placeholder="you@work.example"
            type="email"
            normalize={(v) => {
              const ec = checkEmail(v)
              return ec.ok ? { value: ec.value } : { error: ec.error }
            }}
          />
        </section>

        <section className="card p-5">
          <p className="hud-label">Work and school</p>
          <p className="mt-1 text-[12.5px] text-ink-3">Your workplace appears on your map, so you can attach coworkers to it.</p>
          <div className="mt-3 grid gap-x-3 sm:grid-cols-2">
            <F id="work" label="Company" done={done('work')}>
              <input id="work" className="input" value={company} onChange={(e) => setCompany(e.target.value)} maxLength={80} placeholder="Northwind Labs" />
            </F>
            <F id="title" label="Title">
              <input id="title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} placeholder="Founding engineer" />
            </F>
          </div>
          {companyChanged && workNode && (
            <div className="mb-3 rounded-xl border border-gold/30 bg-gold/[0.04] p-3 text-[12.5px]">
              <p className="text-ink-2">
                {workNode.node.name} is on your map as your workplace. Is {company.trim()} a new job?
              </p>
              <label className="mt-2 flex items-center gap-2">
                <input type="radio" name="jobChange" checked={jobChange === 'new'} onChange={() => setJobChange('new')} className="accent-[var(--color-gold)]" />
                New job: add {company.trim()}, keep {workNode.node.name} (and the people there) on your map
              </label>
              <label className="mt-1 flex items-center gap-2">
                <input type="radio" name="jobChange" checked={jobChange === 'rename'} onChange={() => setJobChange('rename')} className="accent-[var(--color-gold)]" />
                Same place, I'm fixing the name
              </label>
            </div>
          )}
          <F id="school" label="School" done={done('school')}>
            <input id="school" className="input" value={school} onChange={(e) => setSchool(e.target.value)} maxLength={100} placeholder="Stanford" />
          </F>
          <F id="interests" label="Interests" hint="three or more" done={done('interests')}>
            <input
              id="interests"
              className="input"
              value={interestDraft}
              onChange={(e) => setInterestDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && interestDraft.trim()) {
                  e.preventDefault()
                  if (interests.length < 12 && !interests.some((x) => same(x, interestDraft))) setInterests([...interests, interestDraft.trim()])
                  setInterestDraft('')
                }
              }}
              placeholder="Sailing, then press Enter"
              maxLength={40}
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {interests.map((t, i) => (
                <span key={`${t}-${i}`} className="inline-flex items-center gap-1 rounded-full border border-line-2 px-2.5 py-0.5 text-[12.5px]">
                  {t}
                  <button type="button" className="text-ink-3 hover:text-coral" onClick={() => setInterests(interests.filter((_, j) => j !== i))} aria-label={`Remove ${t}`}>
                    <X size={11} />
                  </button>
                </span>
              ))}
            </div>
          </F>
          <F id="traits" label="Your traits" hint="your connections see these · 100 characters">
            <TraitsEditor value={traits} onChange={setTraits} personName={firstName || 'me'} placeholder="Runs a supper club; allergic to cats" />
          </F>
        </section>

        <div className="sticky bottom-3 z-10 flex items-center gap-3 rounded-xl border border-line-2 bg-panel/95 p-3 backdrop-blur">
          <button className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving…' : 'Save profile'}
          </button>
          <span className="text-[12.5px] text-ink-3">
            Your star will be <b className="text-gold">{c.score}% lit</b>
          </span>
          {saved && <span className="ml-auto text-[12.5px] text-device">{saved}</span>}
          {error && <span className="ml-auto text-[12.5px] text-coral">{error}</span>}
        </div>
      </form>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-4 lg:self-start">
        <ConnectCode />
        <SignInCard />
        <LinkedInImport />
        <section className="card p-5">
          <div className="flex items-center justify-between">
            <p className="hud-label">Light your star</p>
            <span className="font-mono text-[18px] font-bold text-gold">{c.score}%</span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-line">
            <div className="h-full rounded-full bg-gold shadow-[0_0_10px_rgba(255,196,90,.5)]" style={{ width: `${c.score}%` }} />
          </div>
          <ul className="mt-3 space-y-1.5">
            {[...c.items].sort((a, b) => Number(a.done) - Number(b.done) || b.weight - a.weight).map((i) => (
              <li key={i.key}>
                <button
                  type="button"
                  className="flex w-full items-start gap-2 text-left text-[12.5px]"
                  onClick={() => {
                    const id = i.key === 'social2' || i.key === 'social' ? 'social' : i.key
                    const el = document.getElementById(id)
                    el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
                    ;(el?.querySelector('input') ?? el)?.focus?.()
                  }}
                >
                  <span className={`mt-0.5 grid h-4 w-4 flex-none place-items-center rounded-full border ${i.done ? 'border-gold bg-gold text-[#1a1205]' : 'border-line-2'}`}>
                    {i.done && <Check size={10} strokeWidth={3} />}
                  </span>
                  <span>
                    <span className={i.done ? 'text-ink-3 line-through decoration-ink-3/40' : 'text-ink'}>{i.label}</span>
                    {!i.done && <span className="block text-ink-3">{i.why}</span>}
                  </span>
                  <span className="ml-auto font-mono text-[10.5px] text-ink-3">+{i.weight}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section className="card p-5 text-[12.5px]">
          <p className="hud-label">{reach.unlocked ? 'Reach unlocked' : 'Unlock Reach'}</p>
          <p className="mt-1 text-ink-2">The warmest chain of introductions to anyone.</p>
          <Req ok={reach.profile.ok} label={`Your star ${reach.profile.need}% lit`} have={`${c.score}%`} />
          <Req ok={reach.people.ok} label={`${reach.people.need} people on your map`} have={String(people)} />
          {!reach.people.ok && (
            <Link to="/" className="btn btn-sm mt-2">
              Add people
            </Link>
          )}
        </section>

        <section className="card p-5">
          <p className="hud-label">Settings</p>
          <div className="mt-3">
            <PushToggle />
          </div>
          <Toggle
            label="Show how Tela's AI works"
            hint="See where each private task runs (on this device, or in the cloud with names removed) and a log of every AI call."
            checked={insights}
            onChange={() => setAiInsights(!insights)}
          />
          {DEMO_WORLD_ENABLED && (
            <>
              <Toggle label="Demo mode" checked={world === 'demo'} disabled={switching} onChange={() => void onToggleDemo()} />
              <p className="text-[12px] text-ink-3">{DEMO_DISCLOSURE}</p>
              {world === 'demo' && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm mt-2"
                  disabled={resetting}
                  onClick={async () => {
                    setResetting(true)
                    try {
                      await callEnterDemo({ reset: true })
                      // Fresh start: the map reloads and the day's news is pulled again.
                      window.location.assign('/')
                    } catch (err) {
                      setError(err instanceof Error ? err.message : String(err))
                    } finally {
                      setResetting(false)
                    }
                  }}
                >
                  {resetting ? 'Rebuilding…' : 'Reset demo'}
                </button>
              )}
            </>
          )}
          <p className="mt-3 text-[12px] text-ink-3">Signed in {user.isAnonymous ? 'as a guest' : 'with Google'}.</p>
        </section>

        {insights && (
          <>
            <DeviceModelCard />
            <section className="card p-4">
              <ActivityPanel />
              <Link className="mt-2 inline-block text-[12px] text-gold hover:underline" to="/dev/ai">
                Open the AI lab
              </Link>
            </section>
          </>
        )}
      </aside>
    </div>
  )
}

function F({ id, label, hint, done, error, children }: { id: string; label: string; hint?: string; done?: boolean; error?: string | undefined; children: ReactNode }) {
  return (
    <div className="mb-3">
      <label htmlFor={id} className="field-label">
        <span>
          {label} {done && <span className="text-gold">✓</span>}
        </span>
        {hint && <span>{hint}</span>}
      </label>
      {children}
      {error && <span className="mt-1 block text-[12px] text-coral">{error}</span>}
    </div>
  )
}

function ListField(props: {
  id: string
  label: string
  done?: boolean
  error?: string | undefined
  values: string[]
  onChange: (v: string[]) => void
  max: number
  placeholder: string
  type: string
  /** Checks and tidies a row on blur. */
  normalize: (v: string) => { value?: string; error?: string }
}) {
  const { id, label, done, error, values, onChange, max, placeholder, type, normalize } = props
  const [rowErrors, setRowErrors] = useState<Record<number, string | undefined>>({})
  const rows = values.length ? values : ['']
  return (
    <F id={id} label={label} done={done} error={error && !Object.values(rowErrors).some(Boolean) ? error : undefined}>
      <div className="space-y-2">
        {rows.map((v, i) => (
          <div key={i}>
            <div className="flex gap-1.5">
              <input
                id={i === 0 ? id : undefined}
                className="input"
                type={type}
                value={v}
                placeholder={placeholder}
                aria-invalid={!!rowErrors[i]}
                onChange={(e) => onChange(rows.map((x, j) => (j === i ? e.target.value : x)))}
                onBlur={() => {
                  if (!v.trim()) return setRowErrors((r) => ({ ...r, [i]: undefined }))
                  const n = normalize(v)
                  if (n.value !== undefined && n.value !== v) onChange(rows.map((x, j) => (j === i ? n.value! : x)))
                  setRowErrors((r) => ({ ...r, [i]: n.error }))
                }}
              />
              {rows.length > 1 && (
                <button type="button" className="btn btn-ghost" onClick={() => onChange(rows.filter((_, j) => j !== i))} aria-label="Remove">
                  <X size={13} />
                </button>
              )}
            </div>
            {rowErrors[i] && <p className="mt-1 text-[12px] text-coral">{rowErrors[i]}</p>}
          </div>
        ))}
        {rows.length < max && rows[rows.length - 1]!.trim() && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange([...rows, ''])}>
            <Plus size={12} /> Add another
          </button>
        )}
      </div>
    </F>
  )
}

function Req({ ok, label, have }: { ok: boolean; label: string; have: string }) {
  return (
    <div className="mt-1.5 flex items-center justify-between">
      <span className={ok ? 'text-ink' : 'text-ink-2'}>
        {ok ? '✓ ' : '○ '}
        {label}
      </span>
      <span className={`font-mono text-[11px] ${ok ? 'text-gold' : 'text-ink-3'}`}>{have}</span>
    </div>
  )
}

function Toggle({ label, hint, checked, disabled, onChange }: { label: string; hint?: string; checked: boolean; disabled?: boolean; onChange: () => void }) {
  return (
    <label className="mt-3 flex items-start justify-between gap-4">
      <span>
        <span className="block text-[13.5px] font-semibold">{label}</span>
        {hint && <span className="block text-[12px] text-ink-3">{hint}</span>}
      </span>
      <input type="checkbox" className="mt-1 h-4 w-4 flex-none accent-[var(--color-gold)]" checked={checked} disabled={disabled} onChange={onChange} />
    </label>
  )
}

/** Which details people who already know you can find you by (matching). Saved right away. */
function Findability() {
  const db = useDb()
  const uid = useSession((s) => s.user?.uid)
  const profile = useMyData((s) => s.profile)
  const labels: Record<FindableField, string> = { email: 'Emails', phone: 'Phones', socials: 'Socials', dob: 'Birthday' }
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12.5px]">
      <span className="text-ink-3">Find me by:</span>
      {FINDABLE_FIELDS.map((f) => (
        <label key={f} className="flex items-center gap-1.5">
          <input
            type="checkbox"
            className="accent-[var(--color-gold)]"
            checked={isFindable(profile, f)}
            onChange={(e) => uid && void setFindable(db, uid, { ...profile?.findable, [f]: e.target.checked })}
          />
          {labels[f]}
        </label>
      ))}
    </div>
  )
}
