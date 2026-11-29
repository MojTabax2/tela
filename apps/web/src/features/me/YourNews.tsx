import { useState } from 'react'
import { Megaphone, Sparkles, Trash2, Undo2 } from 'lucide-react'
import { CONNECTION_LABELS, displayName, isPostLive, POST_TTL_DAYS, postAgeDays, TEXT_MAX, type ProfilePost } from '@tela/core'
import { runAi } from '../../ai/index.ts'
import { postReviewTask, reviewPostFallback, type PostReview } from '../../ai/tasks/post.ts'
import { useMyData } from '../../data/myData.ts'
import { createNode, deleteNode, type StoredNode } from '../../data/repos/nodes.ts'
import { keepPostAsTrait, savePosts } from '../../data/repos/profile.ts'
import { useDb, useSession } from '../../data/session.ts'

const ymd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const usDate = (iso: string) => `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)}`
const fold = (s: string) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').trim().toLowerCase()

/** Is this person already on your map? First name, plus last name when both sides have one. */
function onMap(nodes: readonly StoredNode[], first: string, last: string): boolean {
  return nodes.some((s) => {
    const n = s.node
    if (n.kind !== 'person' || fold(n.firstName) !== fold(first)) return false
    return !last || !n.lastName || fold(n.lastName) === fold(last)
  })
}

/**
 * Your news: one-liners about your life ("Just got engaged to Mat"). Live for two weeks,
 * when your confirmed connections see them in their News. People a post names join your
 * map if they aren't on it. When a post wraps up, you choose whether to keep it as a trait.
 */
export function YourNews() {
  const db = useDb()
  const uid = useSession((s) => s.user?.uid)
  const profile = useMyData((s) => s.profile)
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [added, setAdded] = useState<Array<{ id: string; label: string }>>([])
  const posts = profile?.posts ?? []
  const live = posts.filter((p) => isPostLive(p)).sort((a, b) => b.date.localeCompare(a.date))
  const wrapped = posts.filter((p) => !isPostLive(p))

  const post = async () => {
    const text = draft.trim()
    if (!uid || !text) return
    setBusy(true)
    setAdded([])
    const p: ProfilePost = { id: Date.now().toString(36), text, date: ymd(), major: false }
    try {
      await savePosts(db, uid, [...posts, p].slice(-20))
      setDraft('')
      // Private review: big news? who does it name? what's worth keeping later?
      let review: PostReview
      try {
        review = (await runAi(postReviewTask, { text })).data
      } catch {
        review = reviewPostFallback(text)
      }
      const reviewed: ProfilePost = { ...p, major: review.major, ...(review.keep ? { keep: review.keep } : {}), category: review.category }
      const latest = useMyData.getState().profile?.posts ?? [...posts, p]
      await savePosts(db, uid, latest.map((x) => (x.id === p.id ? reviewed : x)))
      // "Just got engaged to Mat": Mat joins your map if he isn't on it yet.
      const made: Array<{ id: string; label: string }> = []
      for (const person of review.people) {
        const first = person.firstName.trim()
        if (!first || onMap(useMyData.getState().nodes, first, person.lastName)) continue
        const id = await createNode(db, uid, {
          kind: 'person',
          name: displayName(first, person.lastName || undefined),
          firstName: first,
          ...(person.lastName.trim() ? { lastName: person.lastName.trim() } : {}),
          type: person.relation,
          ...(person.relation === 'family' ? { subtype: person.closeness >= 9.5 ? 'child' : 'extended' } : {}),
          value: Math.round(person.closeness * 2) / 2,
          description: `From your news: “${text}”`,
          source: 'news',
          traits: [],
          contacts: [],
          socials: [],
          newsPull: false,
          linkStatus: 'none',
          hidden: false,
        })
        made.push({ id, label: `${first} (${CONNECTION_LABELS[person.relation].toLowerCase()})` })
      }
      setAdded(made)
    } finally {
      setBusy(false)
    }
  }

  const remove = (id: string) => uid && void savePosts(db, uid, posts.filter((p) => p.id !== id))

  return (
    <section className="card p-5">
      <div className="flex items-center justify-between">
        <p className="hud-label">Your news</p>
        <span className="font-mono text-[10.5px] text-ink-3">shared with your connections for {POST_TTL_DAYS} days</span>
      </div>
      <div className="mt-3 flex gap-2">
        <input
          className="input"
          value={draft}
          maxLength={TEXT_MAX}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              void post()
            }
          }}
          placeholder="Just got engaged to Mat"
        />
        <button type="button" className="btn btn-primary flex-none" disabled={busy || !draft.trim()} onClick={() => void post()}>
          <Megaphone size={13} /> {busy ? 'Posting…' : 'Post'}
        </button>
      </div>
      <p className="mt-1 text-right font-mono text-[10px] text-ink-3">
        {draft.length}/{TEXT_MAX}
      </p>

      {added.length > 0 && (
        <div className="mt-2 rounded-lg border border-device/40 bg-device/[0.06] px-3 py-2 text-[12.5px] text-ink-2">
          Added to your map: <b className="text-ink">{added.map((a) => a.label).join(', ')}</b>.{' '}
          <button
            type="button"
            className="inline-flex items-center gap-1 text-ink-3 hover:text-ink"
            onClick={() => {
              if (uid) for (const a of added) void deleteNode(db, uid, a.id)
              setAdded([])
            }}
          >
            <Undo2 size={11} /> Undo
          </button>
        </div>
      )}

      {wrapped.map((p) => (
        <KeepCard key={p.id} post={p} />
      ))}

      <ul className="mt-2">
        {live.map((p) => (
          <li key={p.id} className="flex items-center gap-2 border-b border-dashed border-line py-1.5 text-[13px]">
            {p.major && <Sparkles size={12} className="flex-none text-gold" />}
            <span className="flex-1">{p.text}</span>
            <span className="flex-none font-mono text-[10.5px] text-ink-3">
              {usDate(p.date)} · {POST_TTL_DAYS - postAgeDays(p)}d left
            </span>
            <button type="button" className="text-ink-3 hover:text-coral" onClick={() => remove(p.id)} aria-label={`Delete ${p.text}`}>
              <Trash2 size={12} />
            </button>
          </li>
        ))}
        {!live.length && !wrapped.length && <li className="py-1 text-[12.5px] text-ink-3">Nothing yet. Big or small: a new job, a move, a marathon.</li>}
      </ul>
    </section>
  )
}

/** A post that has wrapped up: keep it as a trait (dated), or let it go. */
export function KeepCard({ post }: { post: ProfilePost }) {
  const db = useDb()
  const uid = useSession((s) => s.user?.uid)
  const profile = useMyData((s) => s.profile)
  const [text, setText] = useState(post.keep || post.text)
  const [busy, setBusy] = useState(false)
  if (!uid) return null
  return (
    <div className="mt-3 rounded-xl border border-gold/40 bg-gold/[0.06] p-3">
      <p className="font-mono text-[10px] font-semibold tracking-[0.14em] text-gold uppercase">Your news from {usDate(post.date)} has wrapped up</p>
      <p className="mt-1 text-[12.5px] text-ink-2">“{post.text}”. Keep it on your profile as a trait?</p>
      <input className="input mt-2" value={text} maxLength={TEXT_MAX} onChange={(e) => setText(e.target.value)} />
      <div className="mt-2 flex gap-1.5">
        <button
          type="button"
          className="btn btn-sm"
          disabled={busy || !text.trim()}
          onClick={async () => {
            setBusy(true)
            await keepPostAsTrait(db, uid, profile, post, text.trim()).finally(() => setBusy(false))
          }}
        >
          Keep as trait
        </button>
        <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void savePosts(db, uid, (profile?.posts ?? []).filter((p) => p.id !== post.id))}>
          Let it go
        </button>
      </div>
    </div>
  )
}
