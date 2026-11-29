import type { NodeTrait } from '@tela/core'
import { updateNode, type StoredNode } from '../../data/repos/nodes.ts'

/** Adds a one-liner to your star for them (your side of the connection), once. */
export async function addToStar(db: Parameters<typeof updateNode>[0], uid: string, stored: StoredNode, trait: NodeTrait): Promise<void> {
  if (stored.node.traits.some((t) => t.text.toLowerCase() === trait.text.toLowerCase())) return
  await updateNode(db, uid, stored, { ...stored.node, traits: [...stored.node.traits, trait] })
}
