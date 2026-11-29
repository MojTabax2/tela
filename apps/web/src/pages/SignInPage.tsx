import { useEffect, useState } from 'react'
import { Mail } from 'lucide-react'
import { checkEmail } from '@tela/core'
import { continueAsGuest, finishEmailLink, isEmailLink, sendEmailLink, signInWithGoogle } from '../data/session.ts'
import { StarField } from '../components/StarField.tsx'
import { TelaMark } from '../components/TelaMark.tsx'

export function SignInPage() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [emailMode, setEmailMode] = useState(false)
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState<string | null>(null)
  // Opened an emailed sign-in link: finish it (asks for the address if it was sent from another device).
  const [needEmail, setNeedEmail] = useState(false)
  useEffect(() => {
    if (!isEmailLink()) return
    finishEmailLink().then(
      (r) => r === 'needEmail' && setNeedEmail(true),
      (e: unknown) => setError(e instanceof Error ? e.message.replace(/^Firebase: /, '') : 'That link has expired. Send a new one.'),
    )
  }, [])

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
          {!emailMode && !needEmail ? (
            <button disabled={busy} onClick={() => setEmailMode(true)} className="btn py-2.5 text-[14px]">
              <Mail size={14} /> Email me a sign-in link
            </button>
          ) : sent ? (
            <p className="rounded-lg border border-line px-3 py-2 text-[12.5px] text-ink-2">Check {sent} and open the link on this device.</p>
          ) : (
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                const c = checkEmail(email)
                if (!c.ok) return setError(c.error)
                void run(async () => {
                  if (needEmail) await finishEmailLink(c.value)
                  else {
                    await sendEmailLink(c.value)
                    setSent(c.value)
                    setBusy(false)
                  }
                })()
              }}
            >
              <input className="input" type="email" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} placeholder={needEmail ? 'Confirm your email' : 'you@example.com'} />
              <button className="btn btn-primary flex-none" disabled={busy}>
                {needEmail ? 'Sign in' : 'Send'}
              </button>
            </form>
          )}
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
