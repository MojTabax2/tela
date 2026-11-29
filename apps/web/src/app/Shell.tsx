import { useEffect } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { LogOut, QrCode } from 'lucide-react'
import { useMyData, useNewsPullOnOpen } from '../data/myData.ts'
import { signOut, useSession } from '../data/session.ts'
import { TelaMark } from '../components/TelaMark.tsx'
import { callQrConnect } from '../data/callables.ts'
import { takePendingConnect } from '../lib/pendingConnect.ts'
import { MapSearch } from '../features/map/MapSearch.tsx'
import { sendMapCommand } from '../lib/mapBus.ts'

const NAV = [
  { to: '/', label: 'Map', end: true },
  { to: '/reach', label: 'Reach' },
  { to: '/news', label: 'News' },
  { to: '/inbox', label: 'Inbox' },
  { to: '/me', label: 'Me' },
] as const

/** HUD-style app frame. Pages fill the space below the bar. */
export function Shell() {
  const warning = useSession((s) => s.warning)
  const unread = useMyData((s) => s.news.filter((n) => !n.item.read).length)
  const unreadInbox = useMyData((s) => s.requests.length)
  const nodes = useMyData((s) => s.nodes)
  const navigate = useNavigate()
  const { pathname } = useLocation()
  useNewsPullOnOpen()
  usePendingConnect()

  return (
    <div className="flex h-dvh flex-col bg-night">
      <header className="z-20 flex items-center gap-6 border-b border-line bg-night/80 px-5 py-2.5 backdrop-blur">
        <TelaMark withWord />
        <nav className="flex gap-1">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={'end' in item}
              className={({ isActive }) =>
                `relative rounded-lg px-3 py-1.5 font-mono text-[11px] font-semibold tracking-[0.16em] uppercase ${
                  isActive ? 'bg-gold/10 text-gold' : 'text-ink-3 hover:text-ink'
                }`
              }
            >
              {item.label}
              {(item.to === '/news' ? unread : item.to === '/inbox' ? unreadInbox : 0) > 0 && (
                <span className="ml-1.5 rounded-full bg-coral px-1.5 py-px align-[1px] font-mono text-[9px] font-bold text-night">
                  {item.to === '/news' ? unread : unreadInbox}
                </span>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <MapSearch
            nodes={nodes}
            onPick={(id) => {
              if (pathname !== '/') void navigate('/')
              sendMapCommand({ kind: 'search', id })
            }}
          />
          <button className="btn btn-sm border-gold/50 text-gold" onClick={() => void navigate('/me#code')} title="Your Tela code: people scan it to connect with you">
            <QrCode size={13} /> My code
          </button>
        </div>
        <button className="btn btn-ghost btn-sm" onClick={() => void signOut()}>
          <LogOut size={13} /> Sign out
        </button>
      </header>
      {warning && <p className="border-b border-coral/30 bg-coral/10 px-5 py-2 text-sm text-coral">{warning}</p>}
      <main className="min-h-0 flex-1 overflow-auto">
        <Outlet />
      </main>
    </div>
  )
}

/** A scanned Tela code connects you once you're signed in with a profile, then opens them on your map. */
function usePendingConnect(): void {
  const onboarded = useMyData((s) => s.profile?.onboarded === true)
  const navigate = useNavigate()
  useEffect(() => {
    if (!onboarded) return
    const token = takePendingConnect()
    if (!token) return
    callQrConnect({ token }).then(
      (r) => navigate('/', { state: { connected: r } }),
      (e: unknown) => navigate('/', { state: { connectError: e instanceof Error ? e.message.replace(/^.*?: /, '') : 'Could not connect.' } }),
    )
  }, [onboarded, navigate])
}
