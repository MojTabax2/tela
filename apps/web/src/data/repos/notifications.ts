import { collection, doc, limit, onSnapshot, orderBy, query, updateDoc, writeBatch, type Firestore, type Unsubscribe } from 'firebase/firestore'

/** users/{uid}/notifications/{id}: only very big news and reminders end up here. */
export interface StoredNotification {
  id: string
  kind: 'news' | 'reminder'
  title: string
  body?: string
  nodeId?: string
  newsId?: string
  read: boolean
  createdAt: string
}

const col = (db: Firestore, uid: string) => collection(db, 'users', uid, 'notifications')

export function watchNotifications(db: Firestore, uid: string, onChange: (items: StoredNotification[]) => void, onError: (e: Error) => void): Unsubscribe {
  return onSnapshot(
    query(col(db, uid), orderBy('createdAt', 'desc'), limit(100)),
    (snap) => onChange(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StoredNotification, 'id'>) }))),
    onError,
  )
}

export async function markNotificationRead(db: Firestore, uid: string, id: string): Promise<void> {
  await updateDoc(doc(col(db, uid), id), { read: true })
}

export async function markAllNotificationsRead(db: Firestore, uid: string, ids: readonly string[]): Promise<void> {
  if (!ids.length) return
  const batch = writeBatch(db)
  for (const id of ids) batch.update(doc(col(db, uid), id), { read: true })
  await batch.commit()
}
