import { CONNECTION_LABELS, PLACE_LABELS } from '@tela/core'
import type { StoredNode } from '../../data/repos/nodes.ts'

/** "Close friend", "Family · parent", "Conference". */
export function relationLabel(s: StoredNode): string {
  const n = s.node
  if (n.kind === 'place') return PLACE_LABELS[n.type]
  if (n.type === 'family' && n.subtype) return `Family · ${n.subtype}`
  return CONNECTION_LABELS[n.type]
}
