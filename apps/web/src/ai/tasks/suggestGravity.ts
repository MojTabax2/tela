import { z } from 'zod'
import type { AiTask } from '../task.ts'

export const GravitySuggestion = z.object({
  /** False when the role and notes give nothing to go on (then gravity is ignored). */
  known: z.boolean(),
  gravity: z.number().min(0.5).max(10),
  reason: z.string().max(160),
})
export type GravitySuggestion = z.infer<typeof GravitySuggestion>

export interface SuggestGravityInput {
  name: string
  role?: string | undefined
  relation: string
  description?: string | undefined
  traits: string[]
}

/**
 * Gravity = how much pull someone has: how connected and influential they are, and how
 * many doors they could open. Private notes about a person (T1): on-device first.
 */
export const suggestGravityTask: AiTask<SuggestGravityInput, GravitySuggestion> = {
  id: 'suggest-gravity',
  label: 'Suggest gravity',
  tier: 'T1',
  output: GravitySuggestion,
  system:
    'You estimate a person\'s "gravity" on a 0.5-10 scale: how connected and influential they are and how many doors they could open ' +
    '(1 = few connections; 5 = well connected locally or in their field; 7.5 = senior, widely connected, e.g. a partner at a well-known VC firm; ' +
    '10 = globally influential). It is NOT about how close they are to the user. Use only the role and notes given. ' +
    'Set "known" to false (and gravity to 1) if they give nothing to go on. "reason": one short sentence (at most 12 words) citing the notes. Reply with JSON only.',
  prompt: ({ name, role, relation, description, traits }) =>
    [
      `Person: ${name}`,
      `What they do: ${role?.trim() || '(unknown)'}`,
      `How the user knows them: ${relation}`,
      `Notes: ${description?.trim() || '(none)'}`,
      `Traits:${traits.length ? `\n${traits.map((t) => `- ${t}`).join('\n')}` : ' (none)'}`,
    ].join('\n'),
  entities: ({ name }) => [name],
}
