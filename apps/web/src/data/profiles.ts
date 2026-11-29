import { useEffect, useState } from 'react'
import type { ProfileV1Response } from '@tela/core'
import { callProfile } from './callables.ts'
import { useSession } from './session.ts'

/** Other people's profiles, per world and uid, cached for a few minutes. */
const cache = new Map<string, { at: number; p: Promise<ProfileV1Response> }>()
const TTL = 3 * 60_000

export function loadProfile(world: string, uid: string, fresh = false): Promise<ProfileV1Response> {
  const key = `${world}:${uid}`
  const hit = cache.get(key)
  if (!fresh && hit && Date.now() - hit.at < TTL) return hit.p
  const p = callProfile({ uid })
  p.catch(() => cache.delete(key))
  cache.set(key, { at: Date.now(), p })
  return p
}

export const forgetProfile = (world: string, uid: string) => cache.delete(`${world}:${uid}`)

/** Someone's profile as you may see it (null while loading; error text when not allowed). */
export function useProfile(uid: string | undefined, refresh = 0): { profile: ProfileV1Response | null; error: string | null; loadedAt: number } {
  const world = useSession((s) => s.world)
  const [state, setState] = useState<{ key: string; profile: ProfileV1Response | null; error: string | null; loadedAt: number }>({ key: '', profile: null, error: null, loadedAt: 0 })
  const key = uid ? `${world}:${uid}:${refresh}` : ''
  useEffect(() => {
    if (!uid) return
    let live = true
    loadProfile(world, uid, refresh > 0).then(
      (profile) => live && setState({ key, profile, error: null, loadedAt: performance.now() }),
      (e: unknown) => live && setState({ key, profile: null, error: e instanceof Error ? e.message.replace(/^.*?: /, '') : 'Could not load their profile.', loadedAt: 0 }),
    )
    return () => {
      live = false
    }
  }, [uid, world, refresh, key])
  return state.key === key ? { profile: state.profile, error: state.error, loadedAt: state.loadedAt } : { profile: null, error: null, loadedAt: 0 }
}
