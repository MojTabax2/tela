import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInAnonymously,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth'
import { create } from 'zustand'
import { hasWorldClaim, worldFromClaims, type World } from '@tela/core'
import { auth } from '../firebase/app.ts'
import { callSetWorld } from './callables.ts'
import { firestoreFor } from './world.ts'

type SessionStatus = 'loading' | 'signedOut' | 'ready'

interface SessionState {
  status: SessionStatus
  user: User | null
  world: World
  /** Set when the session works but something degraded (e.g. world init failed). */
  warning: string | null
  switching: boolean
}

export const useSession = create<SessionState>(() => ({
  status: 'loading',
  user: null,
  world: 'real',
  warning: null,
  switching: false,
}))

/**
 * Resolves the session's world once per sign-in. First sign-in has no claim,
 * so the server applies the default (demo during judging, else real).
 */
async function resolveWorld(user: User): Promise<{ world: World; warning: string | null }> {
  let token = await user.getIdTokenResult()
  if (hasWorldClaim(token.claims)) return { world: worldFromClaims(token.claims), warning: null }
  try {
    const result = await callSetWorld({})
    if (result.changed) token = await user.getIdTokenResult(true)
    return { world: worldFromClaims(token.claims), warning: null }
  } catch (error) {
    console.error('[session] could not initialize world', error)
    return { world: 'real', warning: 'Could not reach the server. Some features may not work.' }
  }
}

let started = false

/** Call once at startup. */
export function startSession(): void {
  if (started) return
  started = true
  onAuthStateChanged(auth, async (user) => {
    if (!user) {
      useSession.setState({ status: 'signedOut', user: null, world: 'real', warning: null })
      return
    }
    useSession.setState({ status: 'loading', user })
    const { world, warning } = await resolveWorld(user)
    useSession.setState({ status: 'ready', user, world, warning })
  })
}

export async function signInWithGoogle(): Promise<void> {
  await signInWithPopup(auth, new GoogleAuthProvider())
}

export async function continueAsGuest(): Promise<void> {
  await signInAnonymously(auth)
}

export async function signOut(): Promise<void> {
  await firebaseSignOut(auth)
}

/**
 * The Demo mode toggle: the server flips the claim, the client refreshes its token,
 * then reloads so no listener, cache or store from the other world survives.
 */
export async function switchWorld(target: World): Promise<void> {
  const user = auth.currentUser
  if (!user) throw new Error('Not signed in')
  useSession.setState({ switching: true })
  try {
    await callSetWorld({ world: target })
    await user.getIdToken(true)
    window.location.reload()
  } catch (error) {
    useSession.setState({ switching: false })
    throw error
  }
}

/** Firestore handle for the current session's world. */
export function useDb() {
  const world = useSession((s) => s.world)
  return firestoreFor(world)
}
