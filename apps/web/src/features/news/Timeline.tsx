import { useMyData } from '../../data/myData.ts'
import { setSuggestion, type StoredNews } from '../../data/repos/news.ts'
import { useDb, useSession } from '../../data/session.ts'
import { acceptSuggestion } from './accept.ts'
import { Birthdays } from './Events.tsx'
import { Holidays } from './Holidays.tsx'
import { NewsCard } from './NewsCard.tsx'

const SHOWN = 30

/**
 * The Feed's timeline: birthdays coming up, then everything new with your people, newest
 * first (big news marked). Each item can add its dated fact to your star for them.
 */
export function Timeline({ onOpen }: { onOpen: (nodeId: string) => void }) {
  const db = useDb()
  const uid = useSession((s) => s.user?.uid)
  const news = useMyData((s) => s.news)
  const nodes = useMyData((s) => s.nodes)
  const pulling = useMyData((s) => s.pulling)

  const accept = async (n: StoredNews, text?: string) => {
    const stored = nodes.find((x) => x.id === n.item.nodeId)
    if (uid && stored) await acceptSuggestion(db, uid, stored, n.id, n.item, text)
  }
  const dismiss = async (n: StoredNews) => {
    if (uid) await setSuggestion(db, uid, n.id, 'dismissed')
  }
  const items = [...news].sort((a, b) => b.item.date.localeCompare(a.item.date) || Number(b.item.major) - Number(a.item.major)).slice(0, SHOWN)

  return (
    <section>
      <h2 className="hud-label mb-2">Timeline</h2>
      <div className="space-y-2">
        <Birthdays nodes={nodes} onOpen={onOpen} />
        <Holidays nodes={nodes} onOpen={onOpen} />
      </div>
      {items.length === 0 ? (
        <p className="mt-2 text-[12.5px] text-ink-3">{pulling ?? 'Nothing new with your people yet. News, milestones and posts from your connections land here.'}</p>
      ) : (
        <div className="mt-2">
          {items.map((n) => (
            <NewsCard key={n.id} news={n} showName onOpenNode={() => onOpen(n.item.nodeId)} onAccept={(text) => accept(n, text)} onDismiss={() => dismiss(n)} />
          ))}
        </div>
      )}
    </section>
  )
}
