import { useEffect, useState, type FormEvent } from 'react'
import { saveDisplayName, watchProfile, type ProfileDoc } from '../data/repos/profile.ts'
import { switchWorld, useDb, useSession } from '../data/session.ts'
import { DEMO_WORLD_ENABLED } from '../firebase/config.ts'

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
  const db = useDb()

  const [profile, setProfile] = useState<ProfileDoc | null>(null)
  const [name, setName] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!user) return
    return watchProfile(db, user.uid, (p) => {
      setProfile(p)
      setName((current) => current || p?.displayName || user.displayName || '')
    })
  }, [db, user])

  if (!user) return null

  const onSave = async (e: FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      await saveDisplayName(db, user.uid, name)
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

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <section className="rounded-lg border border-zinc-800 p-4">
        <h1 className="mb-3 text-xl font-semibold">Profile</h1>
        <form className="flex gap-2" onSubmit={onSave}>
          <input
            className="flex-1 rounded border border-zinc-700 bg-zinc-900 px-3 py-1.5"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your name"
            aria-label="Your name"
          />
          <button
            className="rounded bg-zinc-100 px-3 py-1.5 font-medium text-zinc-900 disabled:opacity-50"
            disabled={saving || !name.trim()}
          >
            Save
          </button>
        </form>
        <p className="mt-2 text-xs text-zinc-500">
          Saved name: {profile?.displayName ?? '—'}
          {user.isAnonymous && ' · guest account'}
        </p>
      </section>

      {DEMO_WORLD_ENABLED && (
        <section className="rounded-lg border border-zinc-800 p-4">
          <h2 className="mb-1 font-semibold">Settings</h2>
          <label className="flex items-center justify-between gap-4 py-2">
            <span>Demo mode</span>
            <input
              type="checkbox"
              className="h-5 w-5"
              checked={world === 'demo'}
              disabled={switching}
              onChange={() => void onToggleDemo()}
            />
          </label>
          <p className="text-xs text-zinc-500">{DEMO_DISCLOSURE}</p>
        </section>
      )}

      {error && <p className="text-sm text-red-400">{error}</p>}
    </div>
  )
}
