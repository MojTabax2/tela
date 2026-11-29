import { collection, doc, getDoc, getDocs, query, setDoc, where, type Firestore } from 'firebase/firestore'
import { CONNECTION_LABELS, newsId, PLACE_LABELS, type NewsItem, type NodeTrait, type World } from '@tela/core'
import { runAi } from '../../ai/index.ts'
import { newsReviewTask, newsSearchTask, type NewsReview } from '../../ai/tasks/news.ts'
import type { StoredNode } from '../../data/repos/nodes.ts'
import { notify, saveNews } from '../../data/repos/news.ts'

/** Re-pull on open when the last run is older than this. */
export const PULL_EVERY_MS = 20 * 3600 * 1000
/** Web searches per run (free-tier friendly). */
const MAX_WEB_NODES = 3

interface Candidate {
  stored: StoredNode
  key: string
  headline: string
  summary?: string | undefined
  url?: string | undefined
  date: string
  source: NewsItem['source']
  sources: NewsItem['sources']
  searchHtml?: string | undefined
  /** Used when the private review can't run (no AI): life events carry their own. */
  fallback: { importance: number; major: boolean; action: NewsItem['action']; trait?: NodeTrait | undefined }
}

const iso = (d: Date) => d.toISOString().slice(0, 10)

function relationOf(s: StoredNode): string {
  const n = s.node
  return n.kind === 'place' ? PLACE_LABELS[n.type] : CONNECTION_LABELS[n.type]
}

/**
 * News Pull (docs/03-architecture.md §6), client-side as the hackathon rules require for AI.
 * 1. Tela life events from people you're linked to (reliable, no AI needed).
 * 2. Public web news via Google Search grounding (T0, cloud). Demo world: public figures and
 *    organizations only, never synthetic people. Real world: nodes with News Pull on or value ≥ 8.
 * 3. Each new item gets a private review (T1, on-device first): importance, very-big-news flag,
 *    why it matters, and a dated trait suggestion. Saved on its node; very big news also notifies.
 */
export async function pullNews(args: {
  db: Firestore
  uid: string
  world: World
  nodes: StoredNode[]
  existingIds: ReadonlySet<string>
  onProgress?: (msg: string) => void
  /** false: only your people's posts and milestones (cheap; runs on every open). */
  web?: boolean
}): Promise<{ added: number; major: number }> {
  const { db, uid, world, nodes, existingIds, onProgress, web = true } = args
  const today = new Date()
  const candidates: Candidate[] = []

  // 1. Life events.
  const linked = nodes.filter((n) => n.node.linkStatus === 'confirmed' && n.node.linkedUid)
  const uids = [...new Set(linked.map((n) => n.node.linkedUid!))]
  const lifeDocs: Array<{ id: string; data: () => unknown }> = []
  if (uids.length) onProgress?.('Checking what your people posted…')
  // Seeded public milestones (demo) from people you're linked to…
  for (let i = 0; i < uids.length; i += 30) {
    const snap = await getDocs(query(collection(db, 'lifeEvents'), where('public', '==', true), where('uid', 'in', uids.slice(i, i + 30)))).catch(() => null)
    lifeDocs.push(...(snap?.docs ?? []))
  }
  // …and news your confirmed connections posted on their profiles (shared with you, live for 2 weeks).
  const shared = await getDocs(query(collection(db, 'lifeEvents'), where('audience', 'array-contains', uid))).catch(() => null)
  const since = iso(new Date(today.getTime() - 14 * 86_400_000))
  lifeDocs.push(...(shared?.docs ?? []).filter((d) => String(d.get('date') ?? '') >= since))
  {
    for (const d of lifeDocs) {
      const ev = d.data() as { id?: string; uid: string; daysAgo?: number; date?: string; headline: string; major?: boolean; kind?: string; trait?: Omit<NodeTrait, 'asOf' | 'source'> }
      const stored = linked.find((n) => n.node.linkedUid === ev.uid)
      if (!stored) continue
      const date = ev.date ?? iso(new Date(today.getTime() - (ev.daysAgo ?? 0) * 86_400_000))
      candidates.push({
        stored,
        key: `le:${d.id}`,
        headline: ev.headline,
        date,
        source: 'life_event',
        sources: [],
        fallback: {
          importance: ev.major ? 5 : 3,
          major: !!ev.major,
          action: ev.kind === 'talk' ? 'none' : 'congratulate',
          trait: ev.trait ? { ...ev.trait, asOf: date, source: 'life_event' } : undefined,
        },
      })
    }
  }

  // 2. Web news (grounded).
  const webNodes = !web ? [] : (world === 'demo' ? nodes.filter((n) => n.node.publicEntityId) : nodes.filter((n) => n.node.newsPull || n.node.value >= 8)).slice(0, MAX_WEB_NODES)
  for (const stored of webNodes) {
    const n = stored.node
    let name = n.name
    if (n.publicEntityId) {
      const e = await getDoc(doc(db, 'entities', n.publicEntityId)).catch(() => null)
      name = (e?.get('name') as string | undefined) ?? name
    }
    const context = [n.kind === 'person' ? n.role : PLACE_LABELS[n.type], n.kind === 'place' ? n.website : undefined].filter(Boolean).join(', ')
    onProgress?.(`Searching the news for ${name}…`)
    try {
      const res = await runAi(newsSearchTask, { name, context, today: iso(today) })
      for (const it of res.data.items.slice(0, 2)) {
        const date = /^\d{4}-\d{2}-\d{2}$/.test(it.date) ? it.date : iso(today)
        candidates.push({
          stored,
          key: `web:${it.url || it.headline}`,
          headline: it.headline,
          summary: it.summary || undefined,
          url: it.url || undefined,
          date,
          source: 'web',
          sources: res.grounding?.sources.slice(0, 5) ?? [],
          searchHtml: (res.grounding?.searchEntryPointHtml?.length ?? 0) <= 40000 ? res.grounding?.searchEntryPointHtml : undefined,
          fallback: { importance: 2, major: false, action: 'none' },
        })
      }
    } catch {
      // No web news this run (no AI, rate limit, or nothing found). Life events still work.
    }
  }

  // 3. Private review + save.
  const fresh = candidates.filter((c) => !existingIds.has(newsId(c.stored.id, c.key)))
  let added = 0
  let major = 0
  for (const c of fresh) {
    onProgress?.(`Reading what's new with ${c.stored.node.name}…`)
    let review: NewsReview | null = null
    try {
      review = (
        await runAi(newsReviewTask, {
          name: c.stored.node.name,
          relation: relationOf(c.stored),
          notes: c.stored.node.description,
          traits: c.stored.node.traits.map((t) => t.text),
          headline: c.headline,
          summary: c.summary,
        })
      ).data
    } catch {
      review = null
    }
    const trait: NodeTrait | undefined =
      review?.hasTrait && review.trait.text
        ? { text: review.trait.text, sentiment: review.trait.sentiment, object: review.trait.object, category: review.trait.category, asOf: c.date, source: c.url ?? (c.source === 'life_event' ? 'life_event' : 'web') }
        : c.fallback.trait
    // Life events are labelled at the source; keep their very-big flag even if the review disagrees.
    const isMajor = c.source === 'life_event' ? c.fallback.major : (review?.major ?? c.fallback.major)
    const item: NewsItem = {
      nodeId: c.stored.id,
      nodeName: c.stored.node.name,
      headline: c.headline,
      ...(c.summary ? { summary: c.summary } : {}),
      ...(c.url ? { url: c.url } : {}),
      date: c.date,
      source: c.source,
      sources: c.sources,
      ...(c.searchHtml ? { searchHtml: c.searchHtml } : {}),
      importance: review?.importance ?? c.fallback.importance,
      major: isMajor,
      ...(review?.why ? { why: review.why } : {}),
      action: review?.action ?? c.fallback.action,
      ...(trait ? { suggestedTrait: trait } : {}),
      suggestion: trait ? 'pending' : 'none',
      read: false,
    }
    const id = newsId(c.stored.id, c.key)
    await saveNews(db, uid, id, item)
    added++
    if (isMajor) {
      major++
      await notify(db, uid, `news-${id}`, { kind: 'news', title: `${c.stored.node.name}: ${c.headline}`, nodeId: c.stored.id, newsId: id })
    }
  }
  if (web) await setDoc(doc(db, 'users', uid), { lastNewsPullAt: new Date().toISOString() }, { merge: true })
  return { added, major }
}
