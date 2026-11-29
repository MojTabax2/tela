import { useState } from 'react'
import { continueAsGuest, signInWithGoogle } from '../data/session.ts'
import { StarField } from '../components/StarField.tsx'
import { TelaMark } from '../components/TelaMark.tsx'

export function SignInPage() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const run = (fn: () => Promise<void>) => async () => {
    setBusy(true)
    setError(null)
    try {
      await fn()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setBusy(false)
    }
  }

  return (
    <main className="sky-bg relative grid min-h-dvh place-items-center overflow-hidden p-6">
      <StarField />
      <div className="card relative w-full max-w-sm bg-panel/90 p-7 shadow-2xl">
        <TelaMark size={26} withWord />
        <h1 className="mt-5 text-[26px] leading-tight font-bold tracking-tight">Your people, mapped like a night sky.</h1>
        <p className="mt-2 text-ink-2">And the warmest chain of introductions to anyone.</p>
        <div className="mt-6 flex flex-col gap-2.5">
          <button disabled={busy} onClick={run(signInWithGoogle)} className="btn btn-primary py-2.5 text-[14px]">
            Continue with Google
          </button>
          <button disabled={busy} onClick={run(continueAsGuest)} className="btn btn-ghost py-2.5 text-[14px]">
            Continue as guest
          </button>
        </div>
        {error && <p className="mt-3 text-sm text-coral">{error}</p>}
        <p className="mt-5 text-[12px] text-ink-3">Your notes about people stay private to you. Values are never shown to anyone.</p>
      </div>
    </main>
  )
}
