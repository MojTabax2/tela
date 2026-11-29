import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Map as MapIcon, UserCheck } from 'lucide-react'
import { callConnect } from '../data/callables.ts'
import { useMyData } from '../data/myData.ts'
import type { StoredRequest } from '../data/repos/requests.ts'
import { RequestActions, RequestHeader } from '../features/people/RequestPanel.tsx'

/**
 * The Inbox: people on Tela who have you on their map and want to connect. Open one to see how
 * you're connected on your map and more of their profile, then accept or decline. Declining is
 * quiet: you stay on their map with a capped closeness, and you can still reach back later.
 */
export function InboxPage() {
  const requests = useMyData((s) => s.requests)
  const declined = useMyData((s) => s.declined)
  const sent = useMyData((s) => s.sent)
  const navigate = useNavigate()

  return (
    <div className="mx-auto max-w-[680px] px-5 py-6">
      <p className="hud-label">Tela · Inbox</p>
      <h1 className="mt-1 text-[22px] font-semibold">Connection requests</h1>
      <p className="mt-1 text-[12.5px] text-ink-3">
        {requests.length === 0
          ? 'No requests right now.'
          : requests.length === 1
            ? `${requests[0]!.req.fromName} already has you on their map.`
            : `${requests[0]!.req.fromName} and ${requests.length - 1} other${requests.length === 2 ? '' : 's'} already have you on their map.`}{' '}
        They only see that you connected, never your notes or how close you rate them.
      </p>
      <ul className="mt-5 space-y-2.5">
        {requests.map((r) => (
          <li key={r.id} className="rounded-xl border border-line p-3.5 hover:border-gold/50">
            <button className="w-full text-left" onClick={() => navigate('/', { state: { request: r.id } })}>
              <RequestHeader item={r} />
              {r.req.fromFact && <p className="mt-1 pl-14 text-[12.5px] text-ink-2">“{r.req.fromFact}”</p>}
            </button>
            <div className="mt-3 flex items-center justify-between gap-2 pl-14">
              <RequestActions item={r} onAdd={(prefill) => navigate('/', { state: { addPerson: prefill } })} />
              <button className="btn btn-ghost btn-sm" onClick={() => navigate('/', { state: { request: r.id } })}>
                <MapIcon size={13} /> How you're connected
              </button>
            </div>
          </li>
        ))}
      </ul>

      {declined.length > 0 && (
        <section className="mt-8">
          <h2 className="hud-label mb-2">Declined</h2>
          <p className="mb-2 text-[12px] text-ink-3">You're still on their map, with their closeness for you capped. You can reconnect any time.</p>
          <ul className="space-y-2">
            {declined.map((r) => (
              <Declined key={r.id} item={r} waiting={sent.some((s) => s.req.to === r.req.from)} />
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

function Declined({ item, waiting }: { item: StoredRequest; waiting: boolean }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return (
    <li className="flex items-center justify-between gap-3 rounded-xl border border-line px-3.5 py-2.5 text-[13px]">
      <span>
        <b>{item.req.fromName}</b> <span className="text-ink-3">{item.req.fromRole}</span>
        {error && <span className="block text-[12px] text-coral">{error}</span>}
      </span>
      {waiting ? (
        <span className="font-mono text-[11px] text-ink-3">request sent</span>
      ) : (
        <button
          className="btn btn-sm flex-none"
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            setError(null)
            try {
              await callConnect({ requestId: item.id })
            } catch (e) {
              setError(e instanceof Error ? e.message.replace(/^.*?: /, '') : 'Something went wrong.')
            } finally {
              setBusy(false)
            }
          }}
        >
          <UserCheck size={12} /> {busy ? 'Sending…' : 'Connect'}
        </button>
      )}
    </li>
  )
}
