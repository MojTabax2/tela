import { useNavigate } from 'react-router'
import { Cake, Sparkles } from 'lucide-react'
import { useMyData } from '../data/myData.ts'
import { markAllNotificationsRead, markNotificationRead } from '../data/repos/notifications.ts'
import { useDb, useSession } from '../data/session.ts'

const when = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

/** The notification center: very big news and birthday reminders. Connection requests join in G4. */
export function InboxPage() {
  const items = useMyData((s) => s.notifications)
  const uid = useSession((s) => s.user?.uid)
  const db = useDb()
  const navigate = useNavigate()
  const unread = items.filter((n) => !n.read)

  return (
    <div className="mx-auto max-w-[680px] px-5 py-6">
      <header className="flex items-end justify-between gap-3">
        <div>
          <p className="hud-label">Tela · Inbox</p>
          <h1 className="mt-1 text-[22px] font-semibold">Notifications</h1>
          <p className="mt-1 text-[12.5px] text-ink-3">Only very big news and birthday reminders for the people you're close to.</p>
        </div>
        {unread.length > 0 && (
          <button className="btn btn-ghost btn-sm" onClick={() => uid && void markAllNotificationsRead(db, uid, unread.map((n) => n.id))}>
            Mark all read
          </button>
        )}
      </header>
      <ul className="mt-5 space-y-2">
        {items.length === 0 && <li className="text-[12.5px] text-ink-3">You're all caught up.</li>}
        {items.map((n) => (
          <li key={n.id}>
            <button
              className={`flex w-full gap-3 rounded-xl border p-3 text-left hover:border-gold/60 ${n.read ? 'border-line' : 'border-gold/40 bg-gold/[0.05]'}`}
              onClick={() => {
                if (uid && !n.read) void markNotificationRead(db, uid, n.id)
                if (n.nodeId) navigate(`/?node=${encodeURIComponent(n.nodeId)}`)
              }}
            >
              {n.kind === 'reminder' ? <Cake size={15} className="mt-0.5 flex-none text-coral" /> : <Sparkles size={15} className="mt-0.5 flex-none text-gold" />}
              <span className="min-w-0 flex-1">
                <span className="block text-[13.5px] font-semibold">{n.title}</span>
                {n.body && <span className="mt-0.5 block text-[12.5px] text-ink-2">{n.body}</span>}
              </span>
              <span className="flex-none font-mono text-[10.5px] text-ink-3">
                {when(n.createdAt)}
                {!n.read && <i className="ml-1.5 inline-block h-1.5 w-1.5 rounded-full bg-coral align-middle" />}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
