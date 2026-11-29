import { useEffect, useState } from 'react'
import { Heart } from 'lucide-react'
import type { CrushV1Response } from '@tela/core'
import { callCrush } from '../../data/callables.ts'

const SAY: Record<CrushV1Response['status'], string> = {
  mutual: "It's mutual 💘 You both know now. Mark each other as partner when it's official.",
  unavailable: "They're in a relationship.",
  secret: "Saved. Nobody will know unless it's mutual.",
  off: '',
}

/**
 * Secret crush on someone you're connected with. Kept only on the server: they find out only if
 * they have a crush on you too. At most 3, and one change a day.
 */
export function CrushToggle({ nodeId, first }: { nodeId: string; first: string }) {
  const [status, setStatus] = useState<CrushV1Response['status'] | null>(null)
  const [busy, setBusy] = useState(false)
  const [asking, setAsking] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    callCrush({ nodeId }).then(
      (r) => live && setStatus(r.status),
      () => live && setStatus('off'),
    )
    return () => {
      live = false
    }
  }, [nodeId])

  const set = async (on: boolean) => {
    setBusy(true)
    setError(null)
    try {
      setStatus((await callCrush({ nodeId, on })).status)
      setAsking(false)
    } catch (e) {
      setError(e instanceof Error ? e.message.replace(/^.*?: /, '') : 'Try again later.')
    } finally {
      setBusy(false)
    }
  }

  if (status === null) return null
  const on = status !== 'off'
  return (
    <div className="mt-3 rounded-xl border border-line px-3 py-2 text-[12.5px]">
      {!asking ? (
        <button className={`flex items-center gap-1.5 ${on ? 'text-coral' : 'text-ink-3 hover:text-ink'}`} disabled={busy} onClick={() => (on ? void set(false) : setAsking(true))}>
          <Heart size={13} fill={on ? 'currentColor' : 'none'} /> {on ? 'Secret crush (tap to remove)' : 'Secret crush'}
        </button>
      ) : (
        <div>
          <p className="text-ink-2">{first} will only find out if they have a crush on you too.</p>
          <div className="mt-1.5 flex gap-1.5">
            <button className="btn btn-sm" disabled={busy} onClick={() => void set(true)}>
              <Heart size={12} /> {busy ? '…' : 'Yes, secretly'}
            </button>
            <button className="btn btn-ghost btn-sm" onClick={() => setAsking(false)}>
              Cancel
            </button>
          </div>
        </div>
      )}
      {on && SAY[status] && <p className={`mt-1 ${status === 'mutual' ? 'font-semibold text-coral' : 'text-ink-3'}`}>{SAY[status]}</p>}
      {error && <p className="mt-1 text-coral">{error}</p>}
    </div>
  )
}
