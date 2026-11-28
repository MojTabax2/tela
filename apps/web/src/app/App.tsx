import { useEffect } from 'react'
import { createBrowserRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { startSession, useSession } from '../data/session.ts'
import { MePage } from '../pages/MePage.tsx'
import { Placeholder } from '../pages/Placeholder.tsx'
import { SignInPage } from '../pages/SignInPage.tsx'
import { Shell } from './Shell.tsx'

const router = createBrowserRouter([
  {
    element: <Shell />,
    children: [
      { index: true, element: <Placeholder title="Map" gate="G1" /> },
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
])

export function App() {
  const status = useSession((s) => s.status)

  useEffect(() => {
    startSession()
  }, [])

  if (status === 'loading') {
    return <p className="p-6 text-zinc-500">Loading…</p>
  }
  if (status === 'signedOut') return <SignInPage />
  return <RouterProvider router={router} />
}
