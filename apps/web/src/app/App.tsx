import { useEffect } from 'react'
import { createBrowserRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { autoEnableDeviceModel } from '../ai/deviceModel.ts'
import { finishEmailLink, isEmailLink, startSession, useSession } from '../data/session.ts'
import '../lib/pendingConnect.ts'
import { Splash } from '../components/Splash.tsx'
import { MapPage } from '../pages/MapPage.tsx'
import { MePage } from '../pages/MePage.tsx'
import { OnboardingPage } from '../pages/OnboardingPage.tsx'
import { InboxPage } from '../pages/InboxPage.tsx'
import { NewsPage } from '../pages/NewsPage.tsx'
import { Placeholder } from '../pages/Placeholder.tsx'
import { ReachPage } from '../pages/ReachPage.tsx'
import { SignInPage } from '../pages/SignInPage.tsx'
import { ProfileGate } from './ProfileGate.tsx'
import { Shell } from './Shell.tsx'

const router = createBrowserRouter([
  {
    // Every signed-in route sits behind the profile gate.
    element: <ProfileGate />,
    children: [
      { path: 'onboarding', element: <OnboardingPage /> },
      {
        element: <Shell />,
        children: [
          { index: true, element: <MapPage /> },
          { path: 'reach', element: <ReachPage /> },
          { path: 'news', element: <NewsPage /> },
          { path: 'inbox', element: <InboxPage /> },
          { path: 'me', element: <MePage /> },
          // Lazy, so the AI SDK isn't in the first bundle.
          {
            path: 'dev/ai',
            lazy: async () => ({ Component: (await import('../pages/AiLabPage.tsx')).AiLabPage }),
          },
          { path: '*', element: <Placeholder title="Not found" gate="never" /> },
        ],
      },
    ],
  },
])

export function App() {
  const status = useSession((s) => s.status)

  useEffect(() => {
    startSession()
  }, [])
  // An emailed sign-in link opened while signed in (as a guest): add the email to this account.
  useEffect(() => {
    if (status === 'ready' && isEmailLink()) void finishEmailLink().catch((e) => console.error('[auth] email link', e))
  }, [status])
  // Private on-device AI gets ready in the background; users never have to think about it.
  useEffect(() => (status === 'ready' ? autoEnableDeviceModel() : undefined), [status])

  if (status === 'loading') return <Splash />
  if (status === 'signedOut') return <SignInPage />
  return <RouterProvider router={router} />
}
