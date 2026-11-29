import type { Firestore } from 'firebase/firestore'
import type { NewsItem, NodeTrait } from '@tela/core'
import { setSuggestion } from '../../data/repos/news.ts'
import { updateNode, type StoredNode } from '../../data/repos/nodes.ts'

const words = (text: string) => text.toLowerCase().split(/\s+/).filter(Boolean)

/** "Lives in Seattle" and "Lives in Austin" describe the same kind of fact; so do two "work" facts that start alike. */
export function sameKindOfFact(older: NodeTrait, newer: NodeTrait): boolean {
  if (older.sentiment !== 'fact' || newer.sentiment !== 'fact') return false
  const [a1, a2] = words(older.text)
  const [b1, b2] = words(newer.text)
  if (!a1 || a1 !== b1) return false
  return (!!a2 && a2 === b2) || (!!older.category && older.category === newer.category && older.category !== 'other')
}

/**
 * Adds a news-suggested dated trait to the node. A newer dated fact of the same kind
 * (see sameKindOfFact) closes the older one ("lived in Boston until …"), which is kept as history.
 */
export async function acceptSuggestion(db: Firestore, uid: string, stored: StoredNode, newsId: string, item: NewsItem, text?: string): Promise<void> {
  const suggested = item.suggestedTrait
  if (!suggested) return
  const trait: NodeTrait = { ...suggested, text: (text ?? suggested.text).trim() || suggested.text }
  const traits = stored.node.traits.map((t) => (t.asOf && !t.until && sameKindOfFact(t, trait) ? { ...t, until: trait.asOf } : t))
  await updateNode(db, uid, stored, { ...stored.node, traits: [...traits, trait] })
  await setSuggestion(db, uid, newsId, 'accepted')
}
