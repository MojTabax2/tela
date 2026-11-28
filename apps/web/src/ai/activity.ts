import { create } from 'zustand'
import type { DataTier, InferenceSource } from '@tela/core'
import type { Route } from './models.ts'
import type { RedactionCounts } from './pseudonymize.ts'

/**
 * The AI Activity log: what ran, where, and what was redacted. It never stores
 * prompt or answer content, so it doubles as privacy-safe AI telemetry.
 */
export interface ActivityEntry {
  id: number
  at: number
  taskId: string
  label: string
  tier: DataTier
  route: Route
  source: InferenceSource | null
  redactions: RedactionCounts
  ms: number
  ok: boolean
  error?: string
}

export type NewActivity = Omit<ActivityEntry, 'id' | 'at'>

const MAX_ENTRIES = 100
let nextId = 1

interface ActivityState {
  entries: ActivityEntry[]
  add(entry: NewActivity): void
  clear(): void
}

export const useActivity = create<ActivityState>((set) => ({
  entries: [],
  add: (entry) =>
    set((s) => ({
      entries: [{ ...entry, id: nextId++, at: Date.now() }, ...s.entries].slice(0, MAX_ENTRIES),
    })),
  clear: () => set({ entries: [] }),
}))
