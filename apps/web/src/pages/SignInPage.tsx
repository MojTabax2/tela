import { useState } from 'react'
import { continueAsGuest, signInWithGoogle } from '../data/session.ts'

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
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-4 p-6">
      <h1 className="text-3xl font-bold">Tela</h1>
      <p className="text-zinc-400">Your relationships, mapped. And the warmest route to anyone.</p>
      <button
        disabled={busy}
        onClick={run(signInWithGoogle)}
        className="rounded bg-zinc-100 px-4 py-2 font-medium text-zinc-900 hover:bg-white disabled:opacity-50"
      >
        Continue with Google
      </button>
      <button
        disabled={busy}
        onClick={run(continueAsGuest)}
        className="rounded border border-zinc-700 px-4 py-2 hover:bg-zinc-900 disabled:opacity-50"
      >
        Continue as guest
      </button>
      {error && <p className="text-sm text-red-400">{error}</p>}
    </main>
  )
}
