import { Link } from 'react-router'
import { Lock } from 'lucide-react'
import { profileCompleteness, reachUnlock } from '@tela/core'
import { useMyData } from '../data/myData.ts'
import { useSession } from '../data/session.ts'
import { StarField } from '../components/StarField.tsx'

/** Reach (G2). Until then this page shows how to unlock it: a soft unlock that rewards filling things in. */
export function ReachPage() {
  const profile = useMyData((s) => s.profile)
  const nodes = useMyData((s) => s.nodes)
  const world = useSession((s) => s.world)
  const score = profileCompleteness(profile).score
  const people = nodes.filter((n) => n.node.kind === 'person').length
  const reach = reachUnlock(score, people, world === 'demo')

  return (
    <div className="sky-bg relative grid min-h-full place-items-center overflow-hidden p-6">
      <StarField />
      <div className="card relative w-full max-w-md bg-panel/90 p-6">
        <p className="hud-label">Reach</p>
        <h1 className="mt-1 text-[22px] font-bold">The warmest route to anyone</h1>
        <p className="mt-1 text-[13px] text-ink-2">
          Pick anyone and Tela finds the chain of introductions most likely to work, through the people who'd actually vouch for you.
        </p>
        {reach.unlocked ? (
          <p className="mt-4 text-[13px] text-gold">Unlocked. Route search is coming next.</p>
        ) : (
          <div className="mt-4 rounded-xl border border-line p-4 text-[13px]">
            <div className="flex items-center gap-2">
              <Lock size={13} className="text-ink-3" />
              <span className="hud-label">Unlocks when</span>
            </div>
            <Bar label={`Your star is ${reach.profile.need}% lit`} have={score} need={reach.profile.need} unit="%" />
            <Bar label={`${reach.people.need} people are on your map`} have={people} need={reach.people.need} />
            <div className="mt-3 flex gap-2">
              {!reach.profile.ok && (
                <Link to="/me" className="btn btn-sm">
                  Complete your profile
                </Link>
              )}
              {!reach.people.ok && (
                <Link to="/" className="btn btn-sm btn-ghost">
                  Add people
                </Link>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function Bar({ label, have, need, unit = '' }: { label: string; have: number; need: number; unit?: string }) {
  const ok = have >= need
  return (
    <div className="mt-3">
      <div className="flex justify-between">
        <span className={ok ? 'text-ink' : 'text-ink-2'}>
          {ok ? '✓ ' : ''}
          {label}
        </span>
        <span className={`font-mono text-[11.5px] ${ok ? 'text-gold' : 'text-ink-3'}`}>
          {have}
          {unit} / {need}
          {unit}
        </span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-line">
        <div className="h-full rounded-full bg-gold" style={{ width: `${Math.min(100, (have / need) * 100)}%` }} />
      </div>
    </div>
  )
}
