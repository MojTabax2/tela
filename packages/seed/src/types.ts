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
  /** Only the "find me" person: contact facts so Find on Tela can match them (fictional addresses). */
  email?: string
  phones?: string[]
  dob?: string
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
  /** Organizations aren't offered as daily Reach ideas (people are). */
  kind?: 'org'
  /** How a Reach idea names them ("the President of France"); defaults to the name. */
  headline?: string
}

/**
 * A node of the judge's own demo map. `id` is a stable template id ("t-linus").
 * `dobInDays`: an evergreen birthday N days after the day you enter Demo mode
 * (enterDemoV1 rewrites the month/day, keeping the birth year), so the reminder demo never goes stale.
 */
export type TemplateNode = MapNodeInput & { id: string; dobInDays?: number }

/**
 * A Tela life event: a milestone a synthetic user "posted", which reaches the people who
 * have them on their map (News Pull's reliable source; doc 03 §6). Dates are relative
 * (`daysAgo`) so the demo stays fresh. `trait` is the deterministic fallback suggestion
 * when no AI is available; `major` marks very big news (pushed app-wide).
 */
export interface LifeEvent {
  id: string
  uid: string
  daysAgo: number
  headline: string
  kind: 'business' | 'engaged' | 'moved' | 'new_job' | 'achievement' | 'talk'
  major: boolean
  trait?: { text: string; sentiment: 'likes' | 'dislikes' | 'fact'; object: string; category: string }
}

export interface DemoTemplate {
  nodes: TemplateNode[]
  /** How each linked template neighbour rates "you" (the in-edges of your first hop). */
  inRatings: Record<string, number>
  /** Synthetic users who "already have you on their map" (G4 backfill inbox). */
  pendingRequests: Array<{ uid: string; type: string }>
  /** Linked people who have a secret crush on you (so a crush on them is mutual in the demo). */
  crushOnYou: string[]
}

export interface DemoWorld {
  version: 1
  seed: number
  users: Record<string, SynthUser>
  adj: Record<string, { out: Record<string, AdjOut> }>
  entities: Record<string, Entity>
  template: DemoTemplate
  lifeEvents: LifeEvent[]
}

/** Placeholder for the judge inside graph checks (never written to Firestore). */
export const YOU = '@you'
/** Replaced with the judge's last name by enterDemoV1. */
export const YOUR_LAST_NAME = '{{you.lastName}}'
