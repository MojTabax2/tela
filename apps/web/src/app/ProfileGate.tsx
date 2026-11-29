import { useEffect, useRef, useState } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router'
import { isOnboarded } from '@tela/core'
import { callEnterDemo } from '../data/callables.ts'
import { useMyData, useMyDataSubscription } from '../data/myData.ts'
import { signOut, useSession } from '../data/session.ts'
import { Splash } from '../components/Splash.tsx'

/**
 * The profile gate (docs/03-architecture.md §2): until name, date of birth, email
 * and one interesting fact are in, every route leads to /onboarding. The rules
 * enforce the same thing server-side.
 *
 * In Demo mode it also sets up your place in the demo world (enterDemoV1): your real
 * profile is mirrored on first entry and your demo map is built from the template.
 */
export function ProfileGate() {
  useMyDataSubscription()
  const status = useMyData((s) => s.profileStatus)
  const profile = useMyData((s) => s.profile)
  const nodesReady = useMyData((s) => s.nodesReady)
  const nodeCount = useMyData((s) => s.nodes.length)
  const error = useMyData((s) => s.error)
  const world = useSession((s) => s.world)
  const { pathname } = useLocation()

  const done = isOnboarded(profile)
  const [settingUp, setSettingUp] = useState(false)
  const attempted = useRef(new Set<string>())
  useEffect(() => {
    if (world !== 'demo' || status !== 'ready' || !nodesReady) return
    // Once before onboarding (to mirror your real profile), once after (to build your map).
    const step = done ? 'map' : 'profile'
    if ((done && nodeCount > 0) || attempted.current.has(step)) return
    attempted.current.add(step)
    setSettingUp(true)
    const setUp = async () => {
      for (let attempt = 0; attempt < 8; attempt++) {
        const r = await callEnterDemo()
        // Right after onboarding, the profile you just saved may not have reached the server
        // yet ("needs onboarding"): wait a moment and ask again, so the map gets built.
        if (!(done && r.needsOnboarding)) return
        await new Promise((res) => setTimeout(res, 800 + attempt * 400))
      }
    }
    setUp()
      .catch((e) => console.error('[demo] setup failed', e))
      .finally(() => setSettingUp(false))
  }, [world, status, nodesReady, done, nodeCount])

  if (status === 'loading' || settingUp) return <Splash>{settingUp ? <p className="hud-label mt-4">Lighting up your sky…</p> : undefined}</Splash>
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

  const atOnboarding = pathname === '/onboarding'
  if (!done && !atOnboarding) return <Navigate to="/onboarding" replace />
  if (done && atOnboarding) return <Navigate to="/" replace />
  return <Outlet />
}
