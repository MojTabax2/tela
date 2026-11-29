import { useState } from 'react'
import { ExternalLink } from 'lucide-react'
import type { StoredNews } from '../../data/repos/news.ts'
import { newsSteps } from '@tela/core'
import { DraftNote } from './Events.tsx'
import { NextSteps } from './NextSteps.tsx'

const fmt = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
/** MM/DD/YYYY, as in "lives in Florida as of 11/28/2026". */
const asOf = (iso: string) => {
  const [y, m, d] = iso.split('-')
  return `${m}/${d}/${y}`
}

/**
 * One news item: what happened, why it matters to you (private review), sources, and the
 * suggested dated trait. Used on the node card and on the News page.
 */
export function NewsCard({
  news,
  showName = false,
  onAccept,
  onDismiss,
  onOpenNode,
}: {
  news: StoredNews
  showName?: boolean
  onAccept: (text?: string) => Promise<void>
  onDismiss: () => Promise<void>
  onOpenNode?: (() => void) | undefined
}) {
  const n = news.item
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(n.suggestedTrait?.text ?? '')
  const [busy, setBusy] = useState(false)
  const first = n.nodeName.split(' ')[0]

  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    try {
      await fn()
    } finally {
      setBusy(false)
    }
  }

  return (
    <article className={`mb-3 rounded-xl border p-3 ${n.major ? 'border-gold/40' : 'border-line'} ${n.read ? '' : 'shadow-[inset_2px_0_0_var(--color-coral)]'}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          {showName && (
            <button className="text-[12px] font-semibold text-gold hover:underline" onClick={onOpenNode}>
              {n.nodeName}
            </button>
          )}
          <h3 className="text-[13.5px] leading-snug font-semibold">{n.headline}</h3>
          <p className="mt-0.5 text-[11.5px] text-ink-3">
            {n.source === 'life_event' ? `${first}'s Tela post` : 'Web'} · {fmt(n.date)}
            {n.major && <span className="ml-1.5 rounded bg-gold px-1 font-mono text-[9px] font-bold text-night">BIG NEWS</span>}
          </p>
        </div>
      </div>
      {n.summary && <p className="mt-1.5 text-[12.5px] text-ink-2">{n.summary}</p>}
      {n.why && <p className="mt-1.5 border-l-2 border-device/40 pl-2 text-[12.5px] text-ink-2">{n.why}</p>}
      {(n.url || n.sources.length > 0) && (
        <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11.5px]">
          {[...(n.url ? [{ uri: n.url, title: 'Article' }] : []), ...n.sources.filter((s) => s.uri !== n.url)].slice(0, 4).map((s) => (
            <a key={s.uri} href={s.uri} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-cloud hover:underline">
              <ExternalLink size={11} /> {s.title ?? new URL(s.uri).hostname}
            </a>
          ))}
        </div>
      )}
      {n.searchHtml && <SearchSuggestions html={n.searchHtml} />}
      {newsSteps(n) ? <NextSteps news={news} /> : <DraftNote news={news} />}

      {n.suggestedTrait && n.suggestion === 'pending' && (
        <div className="mt-3 rounded-xl border border-gold/40 bg-gold/[0.06] p-3">
          <p className="font-mono text-[10px] font-semibold tracking-[0.14em] text-gold uppercase">Add to {first}'s profile?</p>
          {editing ? (
            <input className="input mt-2" value={text} onChange={(e) => setText(e.target.value)} maxLength={120} autoFocus />
          ) : (
            <p className="mt-1.5 text-[14px] font-semibold">
              {first} · {n.suggestedTrait.text} <span className="text-gold">as of {asOf(n.suggestedTrait.asOf ?? n.date)}</span>
            </p>
          )}
          <div className="mt-2 flex gap-1.5">
            <button className="btn btn-sm" disabled={busy} onClick={() => void run(() => onAccept(editing ? text : undefined))}>
              Add trait
            </button>
            {!editing && (
              <button className="btn btn-ghost btn-sm" onClick={() => setEditing(true)}>
                Edit
              </button>
            )}
            <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void run(onDismiss)}>
              Dismiss
            </button>
          </div>
        </div>
      )}
      {n.suggestion === 'accepted' && n.suggestedTrait && (
        <p className="mt-2 text-[12px] text-device">✓ Added to {first}'s traits: {n.suggestedTrait.text} (as of {asOf(n.suggestedTrait.asOf ?? n.date)})</p>
      )}
    </article>
  )
}

/**
 * Google Search suggestions that came with a grounded result. Shown as Google renders them,
 * in a sandboxed frame (no scripts, no access to the app); links open in a new tab.
 */
function SearchSuggestions({ html }: { html: string }) {
  return (
    <iframe
      title="Google Search suggestions"
      className="mt-2 h-[54px] w-full rounded-lg border-0 bg-transparent"
      sandbox="allow-popups allow-popups-to-escape-sandbox"
      srcDoc={`<!doctype html><base target="_blank"><style>body{margin:0;background:transparent}</style>${html}`}
    />
  )
}
