import { useEffect } from 'react'
import { createBrowserRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { startSession, useSession } from '../data/session.ts'
import { Splash } from '../components/Splash.tsx'
import { MapPage } from '../pages/MapPage.tsx'
import { MePage } from '../pages/MePage.tsx'
import { OnboardingPage } from '../pages/OnboardingPage.tsx'
import { Placeholder } from '../pages/Placeholder.tsx'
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
          { path: 'reach', element: <Placeholder title="Reach" gate="G2" /> },
          { path: 'news', element: <Placeholder title="News" gate="G3" /> },
          { path: 'inbox', element: <Placeholder title="Inbox" gate="G4" /> },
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

  if (status === 'loading') return <Splash />
  if (status === 'signedOut') return <SignInPage />
  return <RouterProvider router={router} />
}
