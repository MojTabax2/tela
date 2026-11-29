import { useState } from 'react'
import { Link } from 'react-router'
import { useMyData } from '../data/myData.ts'
import { switchWorld, useSession } from '../data/session.ts'
import { DEMO_WORLD_ENABLED } from '../firebase/config.ts'
import { DeviceModelCard } from '../components/DeviceModelCard.tsx'

/**
 * The single disclosure line for Demo mode (docs/07-demo-world.md). It lives here,
 * next to the toggle, and nowhere else in the flow. Edit the wording as you like.
 */
const DEMO_DISCLOSURE =
  'Demo mode uses a synthetic network. People, contact details and relationships are fictional; public figures appear with public information only.'

export function MePage() {
  const user = useSession((s) => s.user)
  const world = useSession((s) => s.world)
  const switching = useSession((s) => s.switching)
  const profile = useMyData((s) => s.profile)
  const [error, setError] = useState<string | null>(null)

  if (!user) return null

  const onToggleDemo = async () => {
    setError(null)
    try {
      await switchWorld(world === 'demo' ? 'real' : 'demo')
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4 px-5 py-8">
      <section className="card p-5">
        <p className="hud-label">Profile</p>
        <h1 className="mt-1 text-2xl font-bold">{profile?.name}</h1>
        <dl className="mt-3 grid grid-cols-[120px_1fr] gap-y-1.5 text-[13px]">
          <dt className="text-ink-3">Email</dt>
          <dd>
            {profile?.email} {profile?.emailVerified ? <span className="text-device">✓ verified</span> : <span className="text-ink-3">(not verified)</span>}
          </dd>
          <dt className="text-ink-3">Date of birth</dt>
          <dd>{profile?.dob} <span className="text-ink-3">· private</span></dd>
          <dt className="text-ink-3">Interesting fact</dt>
          <dd>{profile?.fact?.text}</dd>
          <dt className="text-ink-3">Account</dt>
          <dd>{user.isAnonymous ? 'Guest' : 'Google'}</dd>
        </dl>
      </section>

      <DeviceModelCard />

      {DEMO_WORLD_ENABLED && (
        <section className="card p-5">
          <p className="hud-label">Settings</p>
          <label className="mt-2 flex items-center justify-between gap-4 py-1">
            <span className="font-semibold">Demo mode</span>
            <input
              type="checkbox"
              className="h-4 w-4 accent-[var(--color-gold)]"
              checked={world === 'demo'}
              disabled={switching}
              onChange={() => void onToggleDemo()}
            />
          </label>
          <p className="text-[12px] text-ink-3">{DEMO_DISCLOSURE}</p>
        </section>
      )}

      <p className="text-[12px] text-ink-3">
        Developers: <Link className="text-gold hover:underline" to="/dev/ai">AI lab</Link>
      </p>
      {error && <p className="text-sm text-coral">{error}</p>}
    </div>
  )
}
