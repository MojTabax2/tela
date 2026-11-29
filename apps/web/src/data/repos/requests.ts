import { collection, onSnapshot, query, where, type Firestore, type Unsubscribe } from 'firebase/firestore'
import { ConnectionRequest } from '@tela/core'

export interface StoredRequest {
  id: string
  req: ConnectionRequest
}

/** Pending "X has you on their map" requests to you, newest first (the Inbox). */
export function watchRequests(db: Firestore, uid: string, onChange: (items: StoredRequest[]) => void, onError: (e: Error) => void): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'connectionRequests'), where('to', '==', uid), where('status', '==', 'pending')),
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
