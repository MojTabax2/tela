import { useState } from 'react'
import { Mail, ShieldCheck } from 'lucide-react'
import { checkEmail } from '@tela/core'
import { useMyData } from '../../data/myData.ts'
import { sendEmailLink, useSession } from '../../data/session.ts'

/**
 * How you sign back in. A guest account lives only in this browser until you add an email:
 * Tela emails a one-tap link, and opening it keeps your map and lets you sign in anywhere.
 */
export function SignInCard() {
  const user = useSession((s) => s.user)
  const profile = useMyData((s) => s.profile)
  const [email, setEmail] = useState(profile?.email ?? '')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  if (!user) return null

  if (!user.isAnonymous) {
    const how = user.providerData.map((p) => (p.providerId === 'google.com' ? 'Google' : 'an email link')).join(' or ') || 'an email link'
    return (
      <section className="card p-5">
        <p className="hud-label">Sign-in</p>
        <p className="mt-1 flex items-center gap-1.5 text-[12.5px] text-ink-2">
          <ShieldCheck size={13} className="text-device" /> You sign in as <b className="text-ink">{user.email}</b> with {how}.
        </p>
      </section>
    )
  }

  const send = async () => {
    const c = checkEmail(email)
    if (!c.ok) return setError(c.error)
    setBusy(true)
    setError(null)
    try {
      await sendEmailLink(c.value)
      setSent(c.value)
    } catch (e) {
      setError(e instanceof Error ? e.message.replace(/^Firebase: /, '') : 'Could not send the link.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card border-gold/40 p-5">
      <p className="hud-label">Keep your account</p>
      <p className="mt-1 text-[12.5px] text-ink-2">You're signed in as a guest, so your map lives only in this browser. Add your email and you can sign back in anywhere.</p>
      {sent ? (
        <p className="mt-3 text-[12.5px] text-device">
          Check {sent}: open the link we sent (on this device) and you're set. Next time, choose "Email me a sign-in link".
        </p>
      ) : (
        <div className="mt-3 flex gap-2">
          <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
          <button className="btn btn-primary flex-none" disabled={busy} onClick={() => void send()}>
            <Mail size={13} /> {busy ? 'Sending…' : 'Send link'}
          </button>
        </div>
      )}
      {error && <p className="mt-2 text-[12px] text-coral">{error}</p>}
    </section>
  )
}
