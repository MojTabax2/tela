import type { ReactNode } from 'react'
import { StarField } from './StarField.tsx'
import { TelaMark } from './TelaMark.tsx'

/** Full-screen star field with the Tela mark: loading, errors, sign-in. */
export function Splash({ children }: { children?: ReactNode }) {
  return (
    <main className="sky-bg relative grid min-h-dvh place-items-center overflow-hidden">
      <StarField />
      <div className="relative flex flex-col items-center">
        <TelaMark size={34} />
        {children ?? <p className="hud-label mt-4">Loading your sky…</p>}
      </div>
    </main>
  )
}
