import { useState } from 'react'
import { useNavigate } from 'react-router'
import { RefreshCw } from 'lucide-react'
import { upcomingBirthdays } from '@tela/core'
import { runNewsPull, useMyData } from '../data/myData.ts'
import { markNewsRead, setSuggestion, type StoredNews } from '../data/repos/news.ts'
import { useDb, useSession } from '../data/session.ts'
import { acceptSuggestion } from '../features/news/accept.ts'
import { BigNewsList, Birthdays } from '../features/news/Events.tsx'
import { bigNews } from '../features/news/select.ts'
import { NewsCard } from '../features/news/NewsCard.tsx'

const ago = (iso: string | undefined) => {
  if (!iso) return 'never'
  const m = Math.round((Date.now() - Date.parse(iso)) / 60_000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  return h < 24 ? `${h} h ago` : `${Math.round(h / 24)} d ago`
}

/** News about your people: very big news, birthdays coming up, then everything, newest first. */
export function NewsPage() {
  const news = useMyData((s) => s.news)
  const nodes = useMyData((s) => s.nodes)
  const pulling = useMyData((s) => s.pulling)
  const last = useMyData((s) => s.profile?.lastNewsPullAt)
  const uid = useSession((s) => s.user?.uid)
  const world = useSession((s) => s.world)
  const db = useDb()
  const navigate = useNavigate()
  const [result, setResult] = useState<string | null>(null)

  const openNode = (id: string) => navigate(`/?node=${encodeURIComponent(id)}`)
  const big = bigNews(news)
  const unread = news.filter((n) => !n.item.read)

  const pull = async () => {
    if (!uid) return
    setResult(null)
    try {
      const r = await runNewsPull(db, uid, world)
      setResult(r.added ? `${r.added} new item${r.added === 1 ? '' : 's'}${r.major ? `, ${r.major} big` : ''}.` : 'Nothing new since the last pull.')
    } catch (e) {
      console.error('[news] pull', e)
      setResult("Couldn't pull news right now. Try again in a minute.")
    }
  }

  const accept = async (n: StoredNews, text?: string) => {
    const stored = nodes.find((x) => x.id === n.item.nodeId)
    if (uid && stored) await acceptSuggestion(db, uid, stored, n.id, n.item, text)
  }
  const dismiss = async (n: StoredNews) => {
    if (uid) await setSuggestion(db, uid, n.id, 'dismissed')
  }

  return (
    <div className="mx-auto max-w-[760px] px-5 py-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="hud-label">Tela · News</p>
          <h1 className="mt-1 text-[22px] font-semibold">What's new with your people</h1>
          <p className="mt-1 text-[12.5px] text-ink-3">
            Last pulled {ago(last)}. Tela checks once a day when you open it. Most news waits on each person's star.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {unread.length > 0 && (
            <button className="btn btn-ghost btn-sm" onClick={() => uid && void markNewsRead(db, uid, unread.map((n) => n.id))}>
              Mark all read
            </button>
          )}
          <button className="btn btn-primary" disabled={!!pulling} onClick={() => void pull()}>
            <RefreshCw size={13} className={pulling ? 'animate-spin' : ''} /> {pulling ? 'Pulling…' : 'Pull now'}
          </button>
        </div>
      </header>
      {(pulling || result) && <p className="mt-3 rounded-lg border border-line px-3 py-2 text-[12.5px] text-ink-2">{pulling ?? result}</p>}

      {big.length > 0 && (
        <section className="mt-6">
          <h2 className="hud-label mb-2">Big news</h2>
          <BigNewsList items={big} onOpen={openNode} />
        </section>
      )}

      <section className="mt-6">
        <h2 className="hud-label mb-2">Coming up</h2>
        <Birthdays nodes={nodes} onOpen={openNode} />
        {nodes.length > 0 && upcomingBirthdays(nodes).length === 0 && <p className="text-[12.5px] text-ink-3">No birthdays in the next 10 days among the people you're close to.</p>}
      </section>

      <section className="mt-6">
        <h2 className="hud-label mb-2">All news</h2>
        {news.length === 0 ? (
          <p className="text-[12.5px] text-ink-3">
            {pulling ? 'Looking…' : 'Nothing yet. Pull now, or turn on News Pull for someone (Edit on their star).'}
          </p>
        ) : (
          news.map((n) => (
            <NewsCard key={n.id} news={n} showName onOpenNode={() => openNode(n.item.nodeId)} onAccept={(text) => accept(n, text)} onDismiss={() => dismiss(n)} />
          ))
        )}
      </section>
    </div>
  )
}
