import {
  EmailAuthProvider,
  GoogleAuthProvider,
  isSignInWithEmailLink,
  linkWithCredential,
  onAuthStateChanged,
  sendSignInLinkToEmail,
  signInWithEmailLink,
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
    // Quiet fallback: the real world works without the server; we retry on the next load.
    console.error('[session] could not initialize world', error)
    return { world: 'real', warning: null }
  }
}

/** Errors meaning the remembered sign-in can never work again (revoked, deleted, disabled). */
const DEAD_SESSION_CODES = new Set([
  'auth/invalid-refresh-token',
  'auth/user-token-expired',
  'auth/user-disabled',
  'auth/user-not-found',
])

function errorCode(error: unknown): string | undefined {
  return typeof error === 'object' && error !== null && 'code' in error
    ? String((error as { code: unknown }).code)
    : undefined
}

let started = false
/** Bumped on every auth event, so a slow resolve can't overwrite a newer session. */
let authEpoch = 0

/** Call once at startup. */
export function startSession(): void {
  if (started) return
  started = true
  onAuthStateChanged(auth, async (user) => {
    const epoch = ++authEpoch
    if (!user) {
      useSession.setState({ status: 'signedOut', user: null, world: 'real', warning: null, switching: false })
      return
    }
    useSession.setState({ status: 'loading', user })
    try {
      const { world, warning } = await resolveWorld(user)
      if (epoch === authEpoch) useSession.setState({ status: 'ready', user, world, warning })
    } catch (error) {
      if (epoch !== authEpoch) return
      if (DEAD_SESSION_CODES.has(errorCode(error) ?? '')) {
        // Firebase only auto-signs-out for some of these; do it for all so the app never hangs.
        console.warn('[session] stored sign-in is no longer valid; signing out', errorCode(error))
        await firebaseSignOut(auth)
        return
      }
      console.error('[session] could not read the session token', error)
      useSession.setState({
        status: 'ready',
        user,
        world: 'real',
        warning: 'You seem to be offline. Changes will sync when you reconnect.',
      })
    }
  })
}

export async function signInWithGoogle(): Promise<void> {
  await signInWithPopup(auth, new GoogleAuthProvider())
}

export async function continueAsGuest(): Promise<void> {
  await signInAnonymously(auth)
}

/* ---------- Email sign-in links (passwordless) ---------- */

const EMAIL_KEY = 'tela.emailForSignIn'

/** Emails a one-tap sign-in link. Opening it signs you in, or adds the email to the guest account you're in. */
export async function sendEmailLink(email: string): Promise<void> {
  await sendSignInLinkToEmail(auth, email, { url: `${window.location.origin}/`, handleCodeInApp: true })
  window.localStorage.setItem(EMAIL_KEY, email)
}

export const isEmailLink = () => isSignInWithEmailLink(auth, window.location.href)

/**
 * Finishes an emailed sign-in link on this page. A guest keeps their account (same uid, same
 * map) and can now sign back in with that email; otherwise it's a normal sign-in. Returns
 * "needEmail" when the link was opened on another device (we ask for the address again).
 */
export async function finishEmailLink(emailOverride?: string): Promise<'none' | 'needEmail' | 'done'> {
  if (!isEmailLink()) return 'none'
  const email = emailOverride ?? window.localStorage.getItem(EMAIL_KEY)
  if (!email) return 'needEmail'
  await auth.authStateReady()
  const href = window.location.href
  const current = auth.currentUser
  if (current?.isAnonymous) {
    await linkWithCredential(current, EmailAuthProvider.credentialWithLink(email, href))
    await current.getIdToken(true)
  } else if (!current || current.email?.toLowerCase() !== email.toLowerCase()) {
    await signInWithEmailLink(auth, email, href)
  }
  window.localStorage.removeItem(EMAIL_KEY)
  window.history.replaceState(null, '', '/')
  return 'done'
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
