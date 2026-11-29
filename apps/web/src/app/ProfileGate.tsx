import { Navigate, Outlet, useLocation } from 'react-router'
import { isOnboarded } from '@tela/core'
import { useMyData, useMyDataSubscription } from '../data/myData.ts'
import { signOut } from '../data/session.ts'
import { Splash } from '../components/Splash.tsx'

/**
 * The profile gate (docs/03-architecture.md §2): until name, date of birth, email
 * and one interesting fact are in, every route leads to /onboarding. The rules
 * enforce the same thing server-side.
 */
export function ProfileGate() {
  useMyDataSubscription()
  const status = useMyData((s) => s.profileStatus)
  const profile = useMyData((s) => s.profile)
  const error = useMyData((s) => s.error)
  const { pathname } = useLocation()

  if (status === 'loading') return <Splash />
  if (status === 'error') {
    return (
      <Splash>
        <p className="max-w-sm text-center text-ink-2">We couldn’t load your profile. {error}</p>
        <button className="btn btn-ghost mt-4" onClick={() => void signOut()}>
          Sign out
        </button>
      </Splash>
    )
  }

  const done = isOnboarded(profile)
  const atOnboarding = pathname === '/onboarding'
  if (!done && !atOnboarding) return <Navigate to="/onboarding" replace />
  if (done && atOnboarding) return <Navigate to="/" replace />
  return <Outlet />
}
