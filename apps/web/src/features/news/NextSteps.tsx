import { useState } from 'react'
import { Gift, HeartHandshake, Mail, MessageCircle, MessageSquare, PenLine } from 'lucide-react'
import { messageChannels, newsSteps, profileNameParts } from '@tela/core'
import { runAi } from '../../ai/index.ts'
import { giftIdeasTask, noteTask, type GiftIdeas } from '../../ai/tasks/news.ts'
import { useMyData } from '../../data/myData.ts'
import type { StoredNews } from '../../data/repos/news.ts'
import { useSession } from '../../data/session.ts'
import { relationLabel } from '../map/labels.ts'
import { theirLines, traitLines } from './context.ts'

const ICONS = { email: Mail, sms: MessageSquare, whatsapp: MessageCircle } as const

/**
 * Very big news: what to do next ("Draft a congratulations note", "Engagement gift ideas").
 * Drafted by the private AI from your notes and traits for them, plus what they share with you
 * on Tela when you're connected (their interests, bio, traits for connections, recent posts).
 */
export function NextSteps({ news }: { news: StoredNews }) {
  const stored = useMyData((s) => s.nodes.find((x) => x.id === news.item.nodeId))
  const profile = useMyData((s) => s.profile)
  const world = useSession((s) => s.world)
  const [busy, setBusy] = useState<'note' | 'gift' | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [ideas, setIdeas] = useState<GiftIdeas['ideas'] | null>(null)
  const [failed, setFailed] = useState(false)
  const [copied, setCopied] = useState(false)
  const steps = newsSteps(news.item)
  if (!steps || !stored) return null
  const n = stored.node
  const first = n.name.split(' ')[0] ?? n.name
  const linked = n.kind === 'person' && n.linkStatus === 'confirmed' && !!n.linkedUid

  const run = async (what: 'note' | 'gift') => {
    setBusy(what)
    setFailed(false)
    try {
      const theirs = await theirLines(world, stored)
      if (what === 'note') {
        const r = await runAi(noteTask, {
          myName: profileNameParts(profile).firstName || 'Me',
          name: first,
          relation: relationLabel(stored),
          headline: news.item.headline,
          action: steps.tone === 'sad' ? 'condolences' : 'congratulate',
          notes: n.description,
          traits: traitLines(stored),
          theirs,
        })
        setNote(r.data.trim())
        setCopied(false)
      } else {
        const r = await runAi(giftIdeasTask, { name: n.name, occasion: steps.gift.occasion, inDays: 0, traits: traitLines(stored), notes: n.description, theirs })
        setIdeas(r.data.ideas)
      }
    } catch {
      setFailed(true)
    } finally {
      setBusy(null)
    }
  }

  const send =
    note && n.kind === 'person'
      ? messageChannels({
          emails: n.contacts.filter((c) => c.kind === 'email').map((c) => c.value),
          phones: n.contacts.filter((c) => c.kind === 'phone').map((c) => c.value),
          subject: steps.tone === 'sad' ? 'Thinking of you' : 'Congratulations!',
          body: note,
        }).filter((c) => c.kind in ICONS)
      : []

  return (
    <div className="mt-2 rounded-xl border border-gold/30 bg-gold/[0.04] p-2.5">
      <p className="font-mono text-[10px] font-semibold tracking-[0.14em] text-gold uppercase">Next steps</p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        <button className="btn btn-sm" disabled={!!busy} onClick={() => void run('note')}>
          <PenLine size={12} /> {busy === 'note' ? 'Writing…' : note ? 'Redraft the note' : steps.note}
        </button>
        <button className="btn btn-sm" disabled={!!busy} onClick={() => void run('gift')}>
          {steps.tone === 'sad' ? <HeartHandshake size={12} /> : <Gift size={12} />} {busy === 'gift' ? 'Thinking…' : steps.gift.label}
        </button>
      </div>
      {failed && <p className="mt-1.5 text-[11.5px] text-coral">Couldn't draft that right now. Try again.</p>}
      {note != null && (
        <div className="mt-2">
          <textarea className="input min-h-[92px] text-[12.5px]" value={note} onChange={(e) => setNote(e.target.value)} aria-label={`Note to ${first}`} />
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <button className="btn btn-sm" onClick={() => void navigator.clipboard.writeText(note).then(() => setCopied(true))}>
              {copied ? 'Copied' : 'Copy'}
            </button>
            {send.slice(0, 3).map((c) => {
              const Icon = ICONS[c.kind as keyof typeof ICONS]
              return (
                <a key={c.id} className="btn btn-ghost btn-sm" href={c.href} target={c.kind === 'whatsapp' ? '_blank' : undefined} rel="noreferrer noopener">
                  <Icon size={12} /> {c.kind === 'email' ? 'Email it' : c.kind === 'sms' ? 'Text it' : 'WhatsApp'}
                </a>
              )
            })}
          </div>
        </div>
      )}
      {ideas && (
        <ul className="mt-2 space-y-1.5 text-[12.5px]">
          {ideas.map((g, i) => (
            <li key={i} className="flex gap-2">
              <Gift size={12} className="mt-0.5 flex-none text-gold" />
              <span>
                <b className="text-ink">{g.idea}</b> <span className="text-ink-3">· {g.why}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-1.5 text-[11px] text-ink-3">
        Drafted from your notes on {first}
        {linked ? ' and what they share with you on Tela' : ''}. Private: on your device when it can.
      </p>
    </div>
  )
}
