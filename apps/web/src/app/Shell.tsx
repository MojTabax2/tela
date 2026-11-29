import { NavLink, Outlet } from 'react-router'
import { LogOut } from 'lucide-react'
import { signOut, useSession } from '../data/session.ts'
import { TelaMark } from '../components/TelaMark.tsx'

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
                `rounded-lg px-3 py-1.5 font-mono text-[11px] font-semibold tracking-[0.16em] uppercase ${
                  isActive ? 'bg-gold/10 text-gold' : 'text-ink-3 hover:text-ink'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <button className="btn btn-ghost btn-sm ml-auto" onClick={() => void signOut()}>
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
