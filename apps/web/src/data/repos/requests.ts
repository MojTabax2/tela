import { collection, onSnapshot, query, where, type Firestore, type Unsubscribe } from 'firebase/firestore'
import { ConnectionRequest } from '@tela/core'

export interface StoredRequest {
  id: string
  req: ConnectionRequest
}

/**
 * Requests by field and status: to you and pending (the Inbox), to you and declined (you can
 * still reach back), from you and pending (sent). Newest first.
 */
export function watchRequests(
  db: Firestore,
  uid: string,
  side: 'to' | 'from',
  status: 'pending' | 'declined',
  onChange: (items: StoredRequest[]) => void,
  onError: (e: Error) => void,
): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'connectionRequests'), where(side, '==', uid), where('status', '==', status)),
    (snap) => {
      const out: StoredRequest[] = []
      for (const d of snap.docs) {
        const r = ConnectionRequest.safeParse(d.data())
        if (r.success) out.push({ id: d.id, req: r.data })
      }
      onChange(out.sort((a, b) => b.req.createdAt.localeCompare(a.req.createdAt)))
    },
    onError,
  )
}
