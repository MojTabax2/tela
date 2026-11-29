import { useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Check, Plus, X } from 'lucide-react'
import { doc, setDoc } from 'firebase/firestore'
import {
  FACT_MAX,
  isValidDob,
  ProfileDetails,
  profileCompleteness,
  profileNameParts,
  reachUnlock,
  type ProfileDoc,
  type Social,
} from '@tela/core'
import { runAi } from '../ai/index.ts'
import { setAiInsights, useAiInsights } from '../ai/insights.ts'
import { structureTraitTask } from '../ai/tasks/structureTrait.ts'
import { useMyData } from '../data/myData.ts'
import { saveProfileDetails } from '../data/repos/profile.ts'
import { switchWorld, useDb, useSession } from '../data/session.ts'
import { DEMO_WORLD_ENABLED } from '../firebase/config.ts'
import { ActivityPanel } from '../components/ActivityPanel.tsx'
import { DeviceModelCard } from '../components/DeviceModelCard.tsx'

/**
 * The single disclosure line for Demo mode (docs/07-demo-world.md). It lives here,
 * next to the toggle, and nowhere else in the flow. Edit the wording as you like.
 */
const DEMO_DISCLOSURE =
  'Demo mode uses a synthetic network. People, contact details and relationships are fictional; public figures appear with public information only.'

const SOCIAL_PLATFORMS = ['Instagram', 'LinkedIn', 'X', 'Bluesky', 'GitHub', 'TikTok', 'Other'] as const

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
  const [phones, setPhones] = useState<string[]>(profile?.phones ?? [])
  const [emails, setEmails] = useState<string[]>(profile?.emails ?? [])
  const [city, setCity] = useState(profile?.city ?? '')
  const [company, setCompany] = useState(profile?.work?.company ?? '')
  const [title, setTitle] = useState(profile?.work?.title ?? '')
  const [school, setSchool] = useState(profile?.school ?? '')
  const [bio, setBio] = useState(profile?.bio ?? '')
  const [interests, setInterests] = useState<string[]>(profile?.interests ?? [])
  const [interestDraft, setInterestDraft] = useState('')
  const [socials, setSocials] = useState<Social[]>(profile?.socials ?? [])
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!user) return null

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
    socials: socials.filter((s) => s.handle.trim()),
  }
  const c = profileCompleteness(draft)
  const people = nodes.filter((n) => n.node.kind === 'person').length
  const reach = reachUnlock(c.score, people, world === 'demo')

  const onSave = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setSaved(false)
    const details = ProfileDetails.safeParse({
      firstName,
      lastName: lastName.trim() || undefined,
      emails: emails.filter((x) => x.trim()),
      phones: phones.filter((x) => x.trim()),
      socials: socials.filter((s) => s.handle.trim()).map((s) => ({ ...s, handle: s.handle.trim().replace(/^@/, '') })),
      city: city.trim() || undefined,
      work: company.trim() || title.trim() ? { company: company.trim() || undefined, title: title.trim() || undefined } : undefined,
      school: school.trim() || undefined,
      bio: bio.trim() || undefined,
      interests,
    })
    if (!details.success) return setError(details.error.issues.map((i) => i.message).join(' · '))
    if (!isValidDob(dob)) return setError('Enter your real date of birth.')
    if (fact.trim().length < 3) return setError('Share one interesting fact about yourself.')
    const factChanged = fact.trim() !== profile?.fact?.text
    setSaving(true)
    try {
      await saveProfileDetails(db, user.uid, details.data, {
        dob,
        ...(factChanged ? { fact: { text: fact.trim(), visible: profile?.fact?.visible ?? true } } : {}),
      })
      setSaved(true)
      if (factChanged) {
        // Re-structure the fact quietly; the saved text stands either way.
        runAi(structureTraitTask, { personName: firstName || 'me', trait: fact.trim() })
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
      <form onSubmit={onSave} className="space-y-4" noValidate>
        <section className="card p-5">
          <p className="hud-label">Your profile</p>
          <h1 className="mt-1 text-2xl font-bold">{[firstName, lastName].filter(Boolean).join(' ') || 'You'}</h1>
          <p className="text-[13px] text-ink-3">The more you add, the easier the people you know find you, and the warmer your introductions get.</p>
          <div className="mt-4 grid gap-x-3 sm:grid-cols-2">
            <F id="firstName" label="First name" done={!!firstName.trim()}>
              <input id="firstName" className="input" value={firstName} onChange={(e) => setFirstName(e.target.value)} maxLength={60} />
            </F>
            <F id="lastName" label="Last name" done={done('lastName')}>
              <input id="lastName" className="input" value={lastName} onChange={(e) => setLastName(e.target.value)} maxLength={60} />
            </F>
            <F id="dob" label="Date of birth" hint="private" done={done('dob')}>
              <input id="dob" className="input" type="date" value={dob} onChange={(e) => setDob(e.target.value)} />
            </F>
            <F id="city" label="City" done={done('city')}>
              <input id="city" className="input" value={city} onChange={(e) => setCity(e.target.value)} maxLength={80} placeholder="Oakland, CA" />
            </F>
          </div>
          <F id="fact" label="Your interesting fact" done={done('fact')}>
            <input id="fact" className="input" value={fact} onChange={(e) => setFact(e.target.value)} maxLength={FACT_MAX} />
          </F>
          <F id="bio" label="A line about you" done={done('bio')}>
            <textarea id="bio" className="input min-h-[60px]" value={bio} onChange={(e) => setBio(e.target.value)} maxLength={280} placeholder="Builder of small useful things. Sails when the wind is right." />
          </F>
        </section>

        <section className="card p-5">
          <p className="hud-label">How people find you · private</p>
          <p className="mt-1 text-[12.5px] text-ink-3">Never shown to anyone. Tela uses these only to recognize you when someone who knows you adds them.</p>
          <div className="mt-3 grid gap-x-3 sm:grid-cols-2">
            <F id="email" label="Email" hint={profile?.emailVerified ? '✓ verified' : 'primary'} done>
              <input id="email" className="input opacity-80" value={profile?.email ?? ''} readOnly />
            </F>
            <ListField id="phone" label="Phone" done={done('phone')} values={phones} onChange={setPhones} max={3} placeholder="+1 415 555 0100" type="tel" />
          </div>
          <ListField id="emails" label="Other emails (school, work, old)" values={emails} onChange={setEmails} max={3} placeholder="you@work.example" type="email" />
        </section>

        <section className="card p-5">
          <p className="hud-label">Work, school, socials</p>
          <div className="mt-3 grid gap-x-3 sm:grid-cols-2">
            <F id="work" label="Company" done={done('work')}>
              <input id="work" className="input" value={company} onChange={(e) => setCompany(e.target.value)} maxLength={80} placeholder="Northwind Labs" />
            </F>
            <F id="title" label="Title">
              <input id="title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} placeholder="Founding engineer" />
            </F>
            <F id="school" label="School" done={done('school')}>
              <input id="school" className="input" value={school} onChange={(e) => setSchool(e.target.value)} maxLength={100} placeholder="Stanford" />
            </F>
          </div>
          <F id="social" label="Socials" done={done('social')}>
            <div className="space-y-2">
              {socials.map((s, i) => (
                <div key={i} className="grid grid-cols-[130px_1fr_auto] gap-2">
                  <select className="input" value={s.platform} onChange={(e) => setSocials(socials.map((x, j) => (j === i ? { ...x, platform: e.target.value } : x)))}>
                    {SOCIAL_PLATFORMS.map((p) => (
                      <option key={p}>{p}</option>
                    ))}
                  </select>
                  <input className="input" value={s.handle} onChange={(e) => setSocials(socials.map((x, j) => (j === i ? { ...x, handle: e.target.value } : x)))} placeholder="@handle" />
                  <button type="button" className="btn btn-ghost" onClick={() => setSocials(socials.filter((_, j) => j !== i))} aria-label="Remove">
                    <X size={13} />
                  </button>
                </div>
              ))}
              {socials.length < 8 && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSocials([...socials, { platform: socials.length ? 'LinkedIn' : 'Instagram', handle: '' }])}>
                  <Plus size={12} /> Add a social handle
                </button>
              )}
            </div>
          </F>
          <F id="interests" label="Interests" hint="three or more" done={done('interests')}>
            <div className="flex gap-1.5">
              <input
                id="interests"
                className="input"
                value={interestDraft}
                onChange={(e) => setInterestDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && interestDraft.trim()) {
                    e.preventDefault()
                    if (interests.length < 12) setInterests([...interests, interestDraft.trim()])
                    setInterestDraft('')
                  }
                }}
                placeholder="Sailing, then press Enter"
                maxLength={40}
              />
            </div>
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
        </section>

        <div className="sticky bottom-3 z-10 flex items-center gap-3 rounded-xl border border-line-2 bg-panel/95 p-3 backdrop-blur">
          <button className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving…' : 'Save profile'}
          </button>
          <span className="text-[12.5px] text-ink-3">
            Your star will be <b className="text-gold">{c.score}% lit</b>
          </span>
          {saved && <span className="ml-auto text-[12.5px] text-device">Saved</span>}
          {error && <span className="ml-auto text-[12.5px] text-coral">{error}</span>}
        </div>
      </form>

      <aside className="space-y-4 lg:sticky lg:top-4 lg:self-start">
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
                  onClick={() => document.getElementById(i.key === 'social2' ? 'social' : i.key === 'interests' ? 'interests' : i.key)?.focus()}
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

function F({ id, label, hint, done, children }: { id: string; label: string; hint?: string; done?: boolean; children: ReactNode }) {
  return (
    <div className="mb-3">
      <label htmlFor={id} className="field-label">
        <span>
          {label} {done && <span className="text-gold">✓</span>}
        </span>
        {hint && <span>{hint}</span>}
      </label>
      {children}
    </div>
  )
}

function ListField(props: { id: string; label: string; done?: boolean; values: string[]; onChange: (v: string[]) => void; max: number; placeholder: string; type: string }) {
  const { id, label, done, values, onChange, max, placeholder, type } = props
  const rows = values.length ? values : ['']
  return (
    <F id={id} label={label} done={done}>
      <div className="space-y-2">
        {rows.map((v, i) => (
          <div key={i} className="flex gap-1.5">
            <input
              id={i === 0 ? id : undefined}
              className="input"
              type={type}
              value={v}
              placeholder={placeholder}
              onChange={(e) => onChange(rows.map((x, j) => (j === i ? e.target.value : x)))}
            />
            {rows.length > 1 && (
              <button type="button" className="btn btn-ghost" onClick={() => onChange(rows.filter((_, j) => j !== i))} aria-label="Remove">
                <X size={13} />
              </button>
            )}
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
        <span className="block font-semibold text-[13.5px]">{label}</span>
        {hint && <span className="block text-[12px] text-ink-3">{hint}</span>}
      </span>
      <input type="checkbox" className="mt-1 h-4 w-4 flex-none accent-[var(--color-gold)]" checked={checked} disabled={disabled} onChange={onChange} />
    </label>
  )
}
