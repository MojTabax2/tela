import { useEffect, useState, type ReactNode } from 'react'
import type { StoredNews } from '../../data/repos/news.ts'
import { Birthdays } from '../news/Events.tsx'
import { LinkActions } from './LinkActions.tsx'
import { ContactBar } from './ContactBar.tsx'
import { CrushToggle } from '../people/CrushToggle.tsx'
import { LinkedInAnchor } from '../linkedin/LinkedInAnchor.tsx'
import { useProfile } from '../../data/profiles.ts'
import { PersonProfile } from '../people/PersonProfile.tsx'
import { NewsCard } from '../news/NewsCard.tsx'
import { Globe, Mail, Pencil, Phone, Trash2 } from 'lucide-react'
import { Link } from 'react-router'
import { formatPhone, nodeCompleteness, profileCompleteness, type Completeness, type ProfileDoc } from '@tela/core'
import type { StoredNode } from '../../data/repos/nodes.ts'
import type { GNode } from '../../map/layout.ts'
import { SECTOR_STYLE } from '../../map/theme.ts'
import { relationLabel } from './labels.ts'
import { Medal, SentimentTag, ValueBar, ValueReadout } from './parts.tsx'

/** "April 18 · in 140 days · turns 66" */
function birthdayText(dob: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dob)
  if (!m) return dob
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  let next = new Date(today.getFullYear(), mo - 1, d)
  if (next < today) next = new Date(today.getFullYear() + 1, mo - 1, d)
  const days = Math.round((next.getTime() - today.getTime()) / 86_400_000)
  const when = next.toLocaleDateString(undefined, { month: 'long', day: 'numeric' })
  return `${when} · ${days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`}${y > 1900 ? ` · turns ${next.getFullYear() - y}` : ''}`
}

/** YYYY-MM-DD → MM/DD/YYYY, as in "lives in Florida as of 11/28/2026". */
const usDate = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)}` : iso)

interface Props {
  node: GNode
  all: StoredNode[]
  /** News on this node, newest first. */
  news?: StoredNews[]
  onAcceptNews?: (n: StoredNews, text?: string) => Promise<void>
  onDismissNews?: (n: StoredNews) => Promise<void>
  onReadNews?: (ids: string[]) => void
  /** This place mirrors your workplace from your profile. */
  isWorkplace?: boolean
  onEdit: () => void
  onDelete: () => Promise<void>
  onOpen: (id: string) => void
  /** Connect to the Tela profile this star was matched to; resolves to a short status line. */
  onConnect?: () => Promise<string>
  /** Show this person's connections around their star. */
  onExpand?: () => Promise<void>
  expanded?: boolean
}

/** The node card in the HUD panel. Everything here is private to you. */
export function NodeCard({ node, all, news = [], onAcceptNews, onDismissNews, onReadNews, isWorkplace = false, onEdit, onDelete, onOpen, onConnect, onExpand, expanded = false }: Props) {
  const unreadIds = news.filter((n) => !n.item.read).map((n) => n.id)
  const [tab, setTab] = useState<'overview' | 'traits' | 'news'>(unreadIds.length ? 'news' : 'overview')
  // Opening the News tab marks this node's news as read (the star's pulse stops).
  const unreadKey = unreadIds.join('|')
  useEffect(() => {
    if (tab === 'news' && unreadKey) onReadNews?.(unreadKey.split('|'))
  }, [tab, unreadKey, onReadNews])
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  // Someone you're connected with: their own traits and news, to add to your side.
  const linkedNode = node.stored?.node
  const { profile: theirs } = useProfile(linkedNode?.linkStatus === 'confirmed' ? linkedNode.linkedUid : undefined)
  const s = node.stored
  if (!s) return null
  const n = s.node
  const place = n.kind === 'person' && n.placeId ? all.find((x) => x.id === n.placeId) : undefined
  const attached = n.kind === 'place' ? all.filter((x) => x.node.kind === 'person' && x.node.placeId === s.id) : []
  const completeness = nodeCompleteness(n, attached.length)

  return (
    <div>
      <div className="flex items-center gap-3">
        <Medal node={node} />
        <div className="min-w-0">
          <div className="truncate text-[17px] leading-tight font-bold">
            {n.name} {node.tela && <span className="member ml-1 align-[2px]">ON TELA</span>}
          </div>
          <div className="mt-1 font-mono text-[10.5px] tracking-[0.1em] text-ink-3 uppercase">
            {relationLabel(s)} · <span style={{ color: node.sector ? SECTOR_STYLE[node.sector].color : undefined }}>{node.sector}</span>
          </div>
        </div>
      </div>
      {n.kind === 'person' && <ContactBar node={n} />}

      <div className="mt-4 grid grid-cols-2 gap-4">
        <div>
          <span className="hud-label">Closeness</span>
          <ValueReadout value={n.value} />
          <ValueBar value={n.value} />
        </div>
        <div>
          <span className="hud-label">Gravity</span>
          {n.gravity != null ? (
            <>
              <ValueReadout value={n.gravity} ramp="gravity" />
              <ValueBar value={n.gravity} ramp="gravity" />
            </>
          ) : (
            <button className="mt-1.5 block text-left text-[12.5px] text-ink-3 hover:text-ink" onClick={onEdit}>
              Not rated yet. How much pull do they have?
            </button>
          )}
        </div>
      </div>
      <p className="text-[11px] text-ink-3">Only you see these.</p>
      {n.valueReason && <p className="mt-1 text-[12px] text-ink-2">Closeness, from your notes: {n.valueReason}</p>}
      {n.gravityReason && <p className="mt-1 text-[12px] text-ink-2">Gravity, from your notes: {n.gravityReason}</p>}

      <Charted completeness={completeness} onEdit={onEdit} />
      {n.kind === 'person' && n.linkStatus === 'confirmed' && n.linkedUid && n.type !== 'family' && <CrushToggle key={s.id} nodeId={s.id} first={n.firstName} />}
      {n.kind === 'person' && n.type === 'partner' && (
        <p className="mt-2 text-[12px] text-ink-2">
          <span className="text-[#ff6fb5]">{n.bond ? '♥' : '♡'}</span>{' '}
          {n.bond
            ? `You've both marked each other Partner.`
            : n.linkStatus === 'confirmed'
              ? `The heart fills in when ${n.name.split(' ')[0]} marks you as Partner too.`
              : 'The heart fills in once you’re both on Tela and mark each other Partner.'}
        </p>
      )}
      {!isWorkplace && !n.publicEntityId && !(n.kind === 'place' && n.type === 'linkedin') && (
        <LinkActions
          stored={s}
          onConnect={onConnect ?? (async () => '')}
          onExpand={onExpand ?? (async () => undefined)}
          expanded={expanded}
          onEdit={onEdit}
        />
      )}

      <div className="mt-4 mb-2 flex gap-1 border-b border-line">
        {(['overview', 'traits', 'news'] as const).map((t) => (
          <button
            key={t}
            className={`px-2.5 py-1.5 text-[12px] font-semibold ${tab === t ? 'text-ink shadow-[inset_0_-2px_0_var(--color-gold)]' : 'text-ink-3 hover:text-ink-2'}`}
            onClick={() => setTab(t)}
          >
            {t === 'overview' ? 'Overview' : t === 'traits' ? `Traits (${n.traits.length})` : 'News'}
            {t === 'news' && unreadIds.length > 0 && <span className="ml-1.5 inline-block h-1.5 w-1.5 rounded-full bg-coral align-middle" />}
          </button>
        ))}
      </div>

      {tab === 'news' ? (
        <div>
          {theirs && <PersonProfile profile={theirs} stored={s} compact only="posts" />}
          {news.length === 0 ? (
            <p className="text-[12.5px] text-ink-3">
              No news yet. {n.newsPull || n.value >= 8 ? 'Tela is watching for it.' : 'Turn on News Pull (Edit) and Tela will watch for it.'}
            </p>
          ) : (
            news.map((item) => (
              <NewsCard
                key={item.id}
                news={item}
                onAccept={(text) => onAcceptNews?.(item, text) ?? Promise.resolve()}
                onDismiss={() => onDismissNews?.(item) ?? Promise.resolve()}
              />
            ))
          )}
        </div>
      ) : tab === 'overview' ? (
        <div className="text-[13px]">
          {n.kind === 'place' && n.type === 'linkedin' && <LinkedInAnchor anchorId={s.id} />}
          {node.stored && (
            <div className="mb-3">
              <Birthdays nodes={[node.stored]} />
            </div>
          )}
          {isWorkplace && (
            <p className="mb-2 rounded-lg border border-line px-2.5 py-1.5 text-[12px] text-ink-2">
              Your workplace, from your profile. Attach coworkers to it with “Through”.
            </p>
          )}
          {n.kind === 'person' && n.role && <Row k="Does">{n.role}</Row>}
          {n.description && <p className="mb-2 whitespace-pre-wrap text-ink-2">{n.description}</p>}
          {place && (
            <Row k="Via">
              <button className="text-gold hover:underline" onClick={() => onOpen(place.id)}>
                {place.node.name}
              </button>
            </Row>
          )}
          {n.kind === 'person' &&
            n.contacts.map((c) => (
              <Row key={c.value} k={c.kind === 'email' ? 'Email' : 'Phone'}>
                <a className="inline-flex items-center gap-1.5 hover:text-gold" href={c.kind === 'email' ? `mailto:${c.value}` : `tel:${c.value}`}>
                  {c.kind === 'email' ? <Mail size={12} /> : <Phone size={12} />} {c.kind === 'phone' ? formatPhone(c.value) : c.value}
                </a>
              </Row>
            ))}
          {n.kind === 'person' && n.dob && <Row k="Birthday">{birthdayText(n.dob)}</Row>}
          {n.socials.map((so) => (
            <Row key={`${so.platform}:${so.handle}`} k={so.platform}>
              {so.handle}
            </Row>
          ))}
          {n.kind === 'place' && n.website && (
            <Row k="Website">
              <span className="inline-flex items-center gap-1.5">
                <Globe size={12} /> {n.website}
              </span>
            </Row>
          )}
          <Row k="News">{n.newsPull || n.value >= 8 ? 'Watching for news' : 'Off'}</Row>
          {n.kind === 'place' && (
            <Row k="People">
              {attached.length ? (
                <span className="flex flex-wrap gap-x-2">
                  {attached.map((a) => (
                    <button key={a.id} className="text-gold hover:underline" onClick={() => onOpen(a.id)}>
                      {a.node.name}
                    </button>
                  ))}
                </span>
              ) : (
                <span className="text-ink-3">No one attached yet</span>
              )}
            </Row>
          )}
        </div>
      ) : (
        <div>
          {n.traits.length === 0 && <p className="text-[12.5px] text-ink-3">No traits yet. Edit to add one; it’s structured on-device.</p>}
          {n.traits.map((t, i) => (
            <div key={i} className={`flex gap-2 border-b border-dashed border-line py-1.5 text-[13px] ${t.until ? 'text-ink-3' : ''}`}>
              <SentimentTag sentiment={t.sentiment} />
              <span>
                {t.text}
                {t.asOf && !t.until && <span className="ml-1.5 font-mono text-[10.5px] text-gold">as of {usDate(t.asOf)}</span>}
                {t.until && <span className="ml-1.5 font-mono text-[10.5px]">until {usDate(t.until)}</span>}
              </span>
            </div>
          ))}
          <p className="mt-2 text-[12px] text-ink-3">Traits are private to you and never leave your account unredacted.</p>
          {theirs && theirs.traits.length > 0 && (
            <div className="mt-3">
              <PersonProfile profile={theirs} stored={s} compact only="traits" />
            </div>
          )}
        </div>
      )}

      <div className="mt-5 flex gap-2">
        <button className="btn btn-sm" onClick={onEdit}>
          <Pencil size={12} /> Edit
        </button>
        {!confirming ? (
          <button className="btn btn-ghost btn-sm" onClick={() => setConfirming(true)}>
            <Trash2 size={12} /> Remove
          </button>
        ) : (
          <button
            className="btn btn-danger btn-sm"
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              try {
                await onDelete()
              } finally {
                setBusy(false)
                setConfirming(false)
              }
            }}
          >
            Remove {n.name} from your map{attached.length ? ` (${attached.length} people stay, unattached)` : ''}
          </button>
        )}
      </div>
    </div>
  )
}

/** How complete this card is, and the one thing most worth adding next. */
function Charted({ completeness, onEdit }: { completeness: Completeness; onEdit: () => void }) {
  const { score, next } = completeness
  return (
    <div className={`mt-3 rounded-xl border p-3 ${next ? 'border-gold/30 bg-gold/[0.04]' : 'border-line'}`}>
      <div className="flex items-center justify-between">
        <span className="hud-label">Charted</span>
        <span className="font-mono text-[12px] font-bold text-gold">{score}%</span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-line">
        <div className="h-full rounded-full bg-gold shadow-[0_0_8px_rgba(255,196,90,.5)]" style={{ width: `${score}%` }} />
      </div>
      {next ? (
        <div className="mt-2 flex items-start justify-between gap-2 text-[12.5px]">
          <span className="text-ink-2">{next.why}.</span>
          <button className="btn btn-sm flex-none" onClick={onEdit}>
            Add
          </button>
        </div>
      ) : (
        <p className="mt-2 text-[12.5px] text-ink-3">Fully charted.</p>
      )}
    </div>
  )
}

function Row({ k, children }: { k: string; children: ReactNode }) {
  return (
    <div className="flex gap-2 border-b border-dashed border-line py-1.5">
      <span className="w-[62px] flex-none pt-0.5 font-mono text-[9.5px] font-bold tracking-[0.1em] text-ink-3 uppercase">{k}</span>
      <span className="min-w-0 break-words">{children}</span>
    </div>
  )
}

export function YouCard({ profile }: { profile: ProfileDoc | null }) {
  const c = profileCompleteness(profile)
  return (
    <div>
      <div className="flex items-center gap-3">
        <Medal node={{ id: 'you', kind: 'you', name: 'You', label: 'You', value: 10, tela: true, faint: false }} />
        <div>
          <div className="text-[17px] font-bold">{profile?.name ?? 'You'}</div>
          <div className="mt-1 font-mono text-[10.5px] tracking-[0.1em] text-ink-3 uppercase">Center of your map</div>
        </div>
      </div>
      <p className="hud-label mt-5 mb-1">Your interesting fact</p>
      <div className="flex gap-2 border-b border-dashed border-line py-1.5 text-[13px]">
        <SentimentTag sentiment={profile?.fact?.sentiment ?? 'fact'} />
        {profile?.fact?.text}
      </div>
      <p className="mt-2 text-[12px] text-ink-3">Shown to your confirmed connections. Your date of birth and email stay private.</p>
      <div className="mt-4 rounded-xl border border-gold/30 bg-gold/[0.04] p-3">
        <div className="flex items-center justify-between">
          <span className="hud-label">Your star</span>
          <span className="font-mono text-[12px] font-bold text-gold">{c.score}% lit</span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-line">
          <div className="h-full rounded-full bg-gold" style={{ width: `${c.score}%` }} />
        </div>
        {c.next && (
          <p className="mt-2 text-[12.5px] text-ink-2">
            Next: <b className="text-ink">{c.next.label}</b>. {c.next.why}.
          </p>
        )}
        <Link to="/me" className="btn btn-sm mt-2">
          Complete your profile
        </Link>
      </div>
    </div>
  )
}
