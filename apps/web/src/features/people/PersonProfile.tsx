import { useState, type ReactNode } from 'react'
import { ArrowRight, Check, Plus, Sparkles } from 'lucide-react'
import type { NodeTrait, ProfileV1Response } from '@tela/core'
import type { StoredNode } from '../../data/repos/nodes.ts'
import { addToStar } from './addToStar.ts'
import { useDb, useSession } from '../../data/session.ts'

const usDate = (iso: string) => `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)}`
const BAND_CLASS: Record<string, string> = { strong: 'text-gold', good: 'text-[#9fd6ff]', fair: 'text-[#c3b3ff]', weak: 'text-coral' }

/** "You → Linus → Grace → Jean": the best chain of introductions, with each hop's band. */
export function PathLine({ route }: { route: NonNullable<ProfileV1Response['route']> }) {
  const r = route.routes[0]
  if (!r) return null
  const name = (id: string) => (id === r.path[0] ? 'You' : (route.people[id]?.name.split(' ')[0] ?? 'Someone'))
  return (
    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[12.5px]">
      {r.path.map((id, i) => (
        <span key={id} className="flex items-center gap-1.5">
          {i > 0 && (
            <span className={`flex items-center font-mono text-[9.5px] uppercase ${BAND_CLASS[r.hops[i - 1]?.band ?? 'fair'] ?? ''}`}>
              <ArrowRight size={11} /> {r.hops[i - 1]?.band}
            </span>
          )}
          <b className={i === 0 ? 'text-gold' : 'text-ink'}>{name(id)}</b>
        </span>
      ))}
    </div>
  )
}

/**
 * Someone's profile as you may see it: how you're connected, their public card, and, once
 * you're connected, their own traits and news. With `stored` (their star on your map), each
 * can be added to your side with one click.
 */
export function PersonProfile({
  profile,
  stored,
  compact = false,
  only,
}: {
  profile: ProfileV1Response
  stored?: StoredNode | undefined
  compact?: boolean
  /** Just their news or just their traits (inside a star's tabs). */
  only?: 'posts' | 'traits'
}) {
  const p = profile.person
  const first = p.name.split(' ')[0] ?? p.name
  return (
    <div className="space-y-3 text-[13px]">
      {!compact && (
        <section>
          <p className="hud-label mb-1">How you're connected</p>
          {profile.route ? <PathLine route={profile.route} /> : <p className="text-[12.5px] text-ink-3">Not through anyone you know yet.</p>}
        </section>
      )}
      {!compact && (
        <dl className="space-y-1.5">
          {p.role && <Row k="Does">{p.role}</Row>}
          {p.city && <Row k="Lives">{p.city}</Row>}
          {p.bio && <Row k="About">{p.bio}</Row>}
          {p.fact && <Row k="Fact">“{p.fact}”</Row>}
          {p.interests.length > 0 && <Row k="Into">{p.interests.join(', ')}</Row>}
        </dl>
      )}
      {only !== 'traits' && profile.posts.length > 0 && (
        <section>
          <p className="hud-label mb-1">{first}'s news</p>
          <ul className="space-y-1.5">
            {profile.posts.map((n) => (
              <Item key={`${n.date}-${n.text}`} stored={stored} trait={n.keep ? { text: n.keep, sentiment: 'fact', asOf: n.date, source: 'news' } : null}>
                {n.major && <Sparkles size={11} className="mr-1 inline text-gold" />}
                {n.text} <span className="font-mono text-[10.5px] text-ink-3">{usDate(n.date)}</span>
              </Item>
            ))}
          </ul>
        </section>
      )}
      {only !== 'posts' && profile.traits.length > 0 && (
        <section>
          <p className="hud-label mb-1">From {first}'s profile</p>
          <ul className="space-y-1.5">
            {profile.traits.map((t) => (
              <Item key={t.text} stored={stored} trait={{ text: t.text, ...(t.sentiment ? { sentiment: t.sentiment as NodeTrait['sentiment'] } : {}), ...(t.asOf ? { asOf: t.asOf } : {}), source: 'profile' }}>
                {t.text}
              </Item>
            ))}
          </ul>
        </section>
      )}
      {profile.relation !== 'connected' && !compact && <p className="text-[11.5px] text-ink-3">Their own traits and news show here once you're connected.</p>}
    </div>
  )
}

/** One line with an "Add to my star" button when it suggests a trait. */
function Item({ children, stored, trait }: { children: ReactNode; stored?: StoredNode | undefined; trait: NodeTrait | null }) {
  const db = useDb()
  const uid = useSession((s) => s.user?.uid)
  const [busy, setBusy] = useState(false)
  const has = !!trait && !!stored && stored.node.traits.some((t) => t.text.toLowerCase() === trait.text.toLowerCase())
  return (
    <li className="flex items-start gap-2 rounded-lg border border-line px-2.5 py-1.5">
      <span className="flex-1 text-ink-2">{children}</span>
      {trait && stored && uid && (
        <button
          className="btn btn-ghost btn-sm flex-none"
          disabled={busy || has}
          title={`Add “${trait.text}” to your star for them`}
          onClick={async () => {
            setBusy(true)
            await addToStar(db, uid, stored, trait).finally(() => setBusy(false))
          }}
        >
          {has ? <Check size={12} /> : <Plus size={12} />} {has ? 'Added' : 'Add'}
        </button>
      )}
    </li>
  )
}

function Row({ k, children }: { k: string; children: ReactNode }) {
  return (
    <div className="flex gap-3">
      <dt className="w-[52px] flex-none font-mono text-[10px] tracking-[0.12em] text-ink-3 uppercase">{k}</dt>
      <dd className="text-ink-2">{children}</dd>
    </div>
  )
}
