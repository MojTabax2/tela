import { collection, doc, limit, onSnapshot, orderBy, query, setDoc, updateDoc, writeBatch, type Firestore, type Unsubscribe } from 'firebase/firestore'
import { NewsItem } from '@tela/core'

/** A news item on one of your nodes (users/{uid}/news/{id}). Owner-only. */
export interface StoredNews {
  id: string
  item: NewsItem
}

const newsCol = (db: Firestore, uid: string) => collection(db, 'users', uid, 'news')

export function watchNews(db: Firestore, uid: string, onChange: (news: StoredNews[]) => void, onError: (e: Error) => void): Unsubscribe {
  return onSnapshot(
    query(newsCol(db, uid), orderBy('date', 'desc'), limit(200)),
    (snap) => {
      const out: StoredNews[] = []
      for (const d of snap.docs) {
        const parsed = NewsItem.safeParse(d.data())
        if (parsed.success) out.push({ id: d.id, item: parsed.data })
      }
      onChange(out)
    },
    onError,
  )
}

export async function saveNews(db: Firestore, uid: string, id: string, item: NewsItem): Promise<void> {
  await setDoc(doc(newsCol(db, uid), id), { ...NewsItem.parse(item), createdAt: new Date().toISOString() })
}

export async function markNewsRead(db: Firestore, uid: string, ids: readonly string[]): Promise<void> {
  if (!ids.length) return
  const batch = writeBatch(db)
  for (const id of ids) batch.update(doc(newsCol(db, uid), id), { read: true })
  await batch.commit()
}

export async function setSuggestion(db: Firestore, uid: string, id: string, suggestion: 'accepted' | 'dismissed'): Promise<void> {
  await updateDoc(doc(newsCol(db, uid), id), { suggestion, read: true })
}

/** App-wide notification (only very big news and reminders reach these). */
export async function notify(
  db: Firestore,
  uid: string,
  id: string,
  n: { kind: 'news' | 'reminder'; title: string; body?: string; nodeId?: string; newsId?: string },
): Promise<void> {
  await setDoc(doc(db, 'users', uid, 'notifications', id), { ...n, read: false, createdAt: new Date().toISOString() }, { merge: true })
}
