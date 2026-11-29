import { z } from 'zod'
import type { AiTask } from '../task.ts'

export const ValueSuggestion = z.object({
  /** Adjustment to the connection-type prior, -3..3 (snapped to 0.5 later). */
  delta: z.number().min(-3).max(3),
  reason: z.string().min(1).max(160),
})
export type ValueSuggestion = z.infer<typeof ValueSuggestion>

export interface SuggestValueInput {
  name: string
  relation: string
  prior: number
  description?: string | undefined
  traits: string[]
}

/** Reads private notes about a person and nudges the type prior. Private (T1): on-device first. */
export const suggestValueTask: AiTask<SuggestValueInput, ValueSuggestion> = {
  id: 'suggest-value',
  label: 'Suggest a value',
  tier: 'T1',
  output: ValueSuggestion,
  system:
    'You estimate how close a relationship is on a 1-10 scale. You get a starting value for the relationship type and private notes. ' +
    'Reply with "delta": how much to adjust the starting value, between -3 and 3 in steps of 0.5 (0 when the notes say nothing about closeness), ' +
    'and "reason": one short sentence (at most 15 words) that cites the notes. Never invent facts. Reply with JSON only.',
  prompt: ({ name, relation, prior, description, traits }) =>
    [
      `Person: ${name}`,
      `Relationship: ${relation}`,
      `Starting value: ${prior}`,
      `Notes: ${description?.trim() || '(none)'}`,
      `Traits:${traits.length ? `\n${traits.map((t) => `- ${t}`).join('\n')}` : ' (none)'}`,
    ].join('\n'),
  entities: ({ name }) => [name],
}
