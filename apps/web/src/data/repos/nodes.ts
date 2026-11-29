import {
  addDoc,
  collection,
  deleteField,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  writeBatch,
  type Firestore,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore'
import { MapNode, parseMapNode } from '@tela/core'

/** A node on my map, as stored at users/{uid}/nodes/{id}. Owner-only. */
export interface StoredNode {
  id: string
  node: MapNode
  createdAt?: Timestamp
}

const nodesCol = (db: Firestore, uid: string) => collection(db, 'users', uid, 'nodes')

/** Live list of my nodes. Documents that don't match the schema are skipped (and logged). */
export function watchNodes(
  db: Firestore,
  uid: string,
  onChange: (nodes: StoredNode[]) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    nodesCol(db, uid),
    (snap) => {
      const nodes: StoredNode[] = []
      for (const d of snap.docs) {
        const data = d.data()
        const parsed = parseMapNode(data)
        if (parsed.success) nodes.push({ id: d.id, node: parsed.data, createdAt: data.createdAt as Timestamp | undefined })
        else console.warn(`[nodes] skipped invalid node ${d.id}`, parsed.error.issues)
      }
      onChange(nodes)
    },
    onError,
  )
}

export async function createNode(db: Firestore, uid: string, node: MapNode): Promise<string> {
  const ref = await addDoc(nodesCol(db, uid), { ...MapNode.parse(node), createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
  return ref.id
}

/** Replaces the node (so cleared optional fields really disappear), keeping createdAt. */
export async function updateNode(db: Firestore, uid: string, stored: StoredNode, node: MapNode): Promise<void> {
  await setDoc(doc(nodesCol(db, uid), stored.id), {
    ...MapNode.parse(node),
    createdAt: stored.createdAt ?? serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
}

/** Deletes a node. Deleting a place detaches the people attached through it. */
export async function deleteNode(db: Firestore, uid: string, id: string, attachedIds: readonly string[] = []): Promise<void> {
  const batch = writeBatch(db)
  for (const personId of attachedIds) {
    batch.update(doc(nodesCol(db, uid), personId), { placeId: deleteField(), updatedAt: serverTimestamp() })
  }
  batch.delete(doc(nodesCol(db, uid), id))
  await batch.commit()
}
