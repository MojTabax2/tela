import type { ConnectionType, MapNodeInput } from '@tela/core'

/** A synthetic user's profile (users/{uid} in the demo database). */
export interface SynthUser {
  firstName: string
  lastName: string
  name: string
  role: string
  city: string
  bio?: string
  interests: string[]
  fact: { text: string; visible: true }
  work: { company: string; title: string }
  synthetic: true
  onboarded: true
}

/** One routing entry, keyed exactly like functions/src/lib/adj.ts (`u:<uid>`, `e:<entityId>`). */
export interface AdjOut {
  r: number
  kind: 'person'
  type: ConnectionType
  faint: boolean
  g?: number
}

export interface Entity {
  name: string
  role: string
  publicLinks: string[]
}

/** A node of the judge's own demo map. `id` is a stable template id ("t-linus"). */
export type TemplateNode = MapNodeInput & { id: string }

export interface DemoTemplate {
  nodes: TemplateNode[]
  /** How each linked template neighbour rates "you" (the in-edges of your first hop). */
  inRatings: Record<string, number>
  /** Synthetic users who "already have you on their map" (G4 backfill inbox). */
  pendingRequests: string[]
}

export interface DemoWorld {
  version: 1
  seed: number
  users: Record<string, SynthUser>
  adj: Record<string, { out: Record<string, AdjOut> }>
  entities: Record<string, Entity>
  template: DemoTemplate
}

/** Placeholder for the judge inside graph checks (never written to Firestore). */
export const YOU = '@you'
/** Replaced with the judge's last name by enterDemoV1. */
export const YOUR_LAST_NAME = '{{you.lastName}}'
