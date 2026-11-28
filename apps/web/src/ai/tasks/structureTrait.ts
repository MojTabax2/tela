import { StructuredTrait } from '@tela/core'
import type { AiTask } from '../task.ts'

export interface StructureTraitInput {
  personName: string
  trait: string
}

/** Turns a private one-liner ("Dean hates spiders") into structured data. Private (T1). */
export const structureTraitTask: AiTask<StructureTraitInput, StructuredTrait> = {
  id: 'structure-trait',
  label: 'Structure a trait',
  tier: 'T1',
  output: StructuredTrait,
  system:
    'You turn short private notes about a person into structured data. ' +
    'sentiment is "likes", "dislikes" or "fact". object is the thing itself in 1-4 words and never a person\'s name. ' +
    'Pick the closest category. Reply with JSON only.',
  prompt: ({ personName, trait }) => `Person: ${personName}\nNote: "${trait}"`,
  entities: ({ personName }) => [personName],
}
