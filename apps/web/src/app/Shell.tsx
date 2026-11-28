import { NavLink, Outlet } from 'react-router'
import { signOut, useSession } from '../data/session.ts'

const NAV = [
  { to: '/', label: 'Map', end: true },
  { to: '/reach', label: 'Reach' },
  { to: '/news', label: 'News' },
  { to: '/inbox', label: 'Inbox' },
  { to: '/me', label: 'Me' },
] as const

/** Bare app shell. Real visual design comes after the Design step (docs/06-design-direction.md). */
export function Shell() {
  const warning = useSession((s) => s.warning)

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center gap-6 border-b border-zinc-800 px-4 py-3">
        <span className="font-bold">Tela</span>
        <nav className="flex gap-4 text-sm">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={'end' in item}
              className={({ isActive }) => (isActive ? 'text-white' : 'text-zinc-400 hover:text-zinc-200')}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <button className="ml-auto text-sm text-zinc-400 hover:text-zinc-200" onClick={() => void signOut()}>
          Sign out
        </button>
      </header>
      {warning && <p className="bg-amber-950 px-4 py-2 text-sm text-amber-200">{warning}</p>}
      <main className="flex-1 p-4">
        <Outlet />
      </main>
    </div>
  )
}
