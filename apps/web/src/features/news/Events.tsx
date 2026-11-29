import { useState } from 'react'
import { Cake, Gift, Sparkles } from 'lucide-react'
import { profileNameParts, upcomingBirthdays } from '@tela/core'
import { runAi } from '../../ai/index.ts'
import { giftIdeasTask, noteTask, type GiftIdeas as GiftIdeasOut } from '../../ai/tasks/news.ts'
import { useMyData } from '../../data/myData.ts'
import type { StoredNews } from '../../data/repos/news.ts'
import type { StoredNode } from '../../data/repos/nodes.ts'
import { relationLabel } from '../map/labels.ts'
import { useSession } from '../../data/session.ts'
import { theirLines, traitLines } from './context.ts'
import { NextSteps } from './NextSteps.tsx'

/** Feed / News page: very big news (opening the star), each with its next steps. */
export function BigNewsList({ items, onOpen }: { items: readonly StoredNews[]; onOpen: (nodeId: string) => void }) {
  return (
    <ul className="space-y-1.5">
      {items.map((n) => (
        <li key={n.id} className={`rounded-xl border p-2.5 text-[12.5px] ${n.item.read ? 'border-line' : 'border-gold/40 bg-gold/[0.05]'}`}>
          <button className="w-full text-left hover:opacity-90" onClick={() => onOpen(n.item.nodeId)}>
            <span className="flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-[0.14em] text-gold uppercase">
              <Sparkles size={11} /> Big news · {n.item.nodeName.split(' ')[0]}
              {!n.item.read && <i className="ml-auto inline-block h-1.5 w-1.5 rounded-full bg-coral" />}
            </span>
            <span className="mt-0.5 block font-semibold hover:underline">{n.item.headline}</span>
            {n.item.why && <span className="mt-0.5 block text-ink-3">{n.item.why}</span>}
          </button>
          <NextSteps news={n} />
        </li>
      ))}
    </ul>
  )
}

/** Birthdays in the next 10 days for people you're close to (closeness ≥ 7), with gift ideas. */
export function Birthdays({ nodes, onOpen }: { nodes: readonly StoredNode[]; onOpen?: (nodeId: string) => void }) {
  const soon = upcomingBirthdays(nodes)
  if (!soon.length) return null
  return (
    <ul className="space-y-2">
      {soon.map((b) => (
        <li key={b.item.id} className="rounded-xl border border-coral/30 bg-coral/[0.04] p-3 text-[12.5px]">
          <div className="flex items-center justify-between gap-2">
            <button className="flex items-center gap-1.5 text-left font-semibold hover:underline" onClick={() => onOpen?.(b.item.id)} disabled={!onOpen}>
              <Cake size={13} className="text-coral" /> {b.item.node.name}
            </button>
            <span className="font-mono text-[11px] text-ink-3">
              {b.inDays === 0 ? 'today' : b.inDays === 1 ? 'tomorrow' : `in ${b.inDays} days`} · turns {b.turns}
            </span>
          </div>
          <GiftIdeas stored={b.item} inDays={b.inDays} />
        </li>
      ))}
    </ul>
  )
}

function GiftIdeas({ stored, inDays }: { stored: StoredNode; inDays: number }) {
  const [ideas, setIdeas] = useState<GiftIdeasOut['ideas'] | null>(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const world = useSession((s) => s.world)
  const run = async () => {
    setBusy(true)
    setFailed(false)
    try {
      const out = await runAi(giftIdeasTask, {
        name: stored.node.name,
        occasion: 'birthday',
        inDays,
        traits: traitLines(stored),
        notes: stored.node.description,
        theirs: await theirLines(world, stored),
      })
      setIdeas(out.data.ideas)
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }
  if (ideas) {
    return (
      <ul className="mt-2 space-y-1.5">
        {ideas.map((g, i) => (
          <li key={i} className="flex gap-2">
            <Gift size={12} className="mt-0.5 flex-none text-coral" />
            <span>
              <b className="text-ink">{g.idea}</b> <span className="text-ink-3">· {g.why}</span>
            </span>
          </li>
        ))}
      </ul>
    )
  }
  return (
    <div className="mt-2 flex items-center gap-2">
      <button className="btn btn-sm" disabled={busy} onClick={() => void run()}>
        <Gift size={12} /> {busy ? 'Thinking…' : 'Gift ideas'}
      </button>
      {failed && <span className="text-[11.5px] text-ink-3">Couldn't think of any right now. Try again.</span>}
    </div>
  )
}

/** "Draft a note" for a news item: private, from your notes. */
export function DraftNote({ news }: { news: StoredNews }) {
  const stored = useMyData((s) => s.nodes.find((x) => x.id === news.item.nodeId))
  const profile = useMyData((s) => s.profile)
  const [text, setText] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const action = news.item.action
  if (action === 'none' || !stored) return null
  const label = action === 'congratulate' ? 'Draft congrats' : action === 'gift' ? 'Draft a note' : 'Draft a hello'
  const run = async () => {
    setBusy(true)
    try {
      setText(
        await runAi(noteTask, {
          myName: profileNameParts(profile).firstName || 'Me',
          name: stored.node.name.split(' ')[0] ?? stored.node.name,
          relation: relationLabel(stored),
          headline: news.item.headline,
          action,
          notes: stored.node.description,
          traits: traitLines(stored),
        }).then((r) => r.data.trim()),
      )
    } catch {
      setText(null)
    } finally {
      setBusy(false)
    }
  }
  if (text == null) {
    return (
      <button className="btn btn-ghost btn-sm mt-2" disabled={busy} onClick={() => void run()}>
        {busy ? 'Writing…' : label}
      </button>
    )
  }
  return (
    <div className="mt-2">
      <textarea className="input min-h-[84px] text-[12.5px]" value={text} onChange={(e) => setText(e.target.value)} />
      <button
        className="btn btn-sm mt-1.5"
        onClick={() => {
          void navigator.clipboard.writeText(text).then(() => setCopied(true))
        }}
      >
        {copied ? 'Copied' : 'Copy'}
      </button>
    </div>
  )
}
