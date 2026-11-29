import { z } from 'zod'
import { CONNECTION_TYPES, TEXT_MAX, TRAIT_SENTIMENTS } from '@tela/core'
import type { AiTask } from '../task.ts'

const RELATIONS = CONNECTION_TYPES.filter((t) => t !== 'linkedin')

export const SmartAdd = z.object({
  firstName: z.string().max(60),
  lastName: z.string().max(60),
  role: z.string().max(120),
  relation: z.enum(RELATIONS),
  closeness: z.number().min(0.5).max(10),
  /** Where you know them from ("NeurIPS 2025", "Northwind Labs"), or "". */
  place: z.string().max(120),
  email: z.string().max(120),
  phone: z.string().max(40),
  /** As written ("March 3", "1990-03-03"), or "". */
  birthday: z.string().max(40),
  traits: z.array(z.object({ text: z.string().max(TEXT_MAX), sentiment: z.enum(TRAIT_SENTIMENTS) })).max(6),
})
export type SmartAdd = z.infer<typeof SmartAdd>

/** Capitalized words and runs ("Dana Kim", "Anthropic"): masked before any cloud fallback. */
const NOT_A_NAME = /^(I|I'm|I've|We|She|He|They|Met|My|The|A|An|At|In|On|Loves|Likes|Hates|Birthday)$/i

export function properNouns(text: string): string[] {
  const out = new Set<string>()
  for (const m of text.matchAll(/\b\p{Lu}[\p{L}'’-]+(?:\s+\p{Lu}[\p{L}'’-]+)*/gu)) {
    // "Met Dana Kim" → "Dana Kim": a leading "Met" or "My" isn't part of the name.
    const words = m[0].trim().split(/\s+/)
    while (words.length && NOT_A_NAME.test(words[0]!)) words.shift()
    const w = words.join(' ')
    if (w.length > 1 && !NOT_A_NAME.test(w)) out.add(w)
  }
  return [...out]
}

/**
 * Smart add: a few words about someone ("Met Dana Kim at NeurIPS, PM at Anthropic, loves
 * bouldering, birthday March 3") become a filled-in add form. Private (T1): runs on-device when
 * it can; the cloud fallback sees names, places, emails, phones and dates as placeholders.
 */
export const smartAddTask: AiTask<{ text: string }, SmartAdd> = {
  id: 'smart-add',
  label: 'Smart add',
  tier: 'T1',
  output: SmartAdd,
  system:
    'You turn a short note about one person the user knows into form fields. Reply with JSON only. ' +
    'Use "" for anything not stated. "role": what they do ("PM at Acme"). "relation": the closest of ' +
    `${RELATIONS.join(', ')}. "closeness" 0.5-10 from the note (partner 9.5, family 8, close friend 8, friend 6, coworker 5, ` +
    'met once 2). "place": where the user knows them from. "traits": up to 6 short one-liners about them (likes, dislikes, facts), ' +
    'without their name. If their name is a placeholder like [P1], use [P1_FIRST] as firstName and [P1_LAST] as lastName.',
  prompt: ({ text }) => `Note: ${text}`,
  entities: ({ text }) => properNouns(text),
}

/** Without AI: the name up front, an email, a phone and an ISO birthday; the rest stays in the notes. */
export function smartAddFallback(text: string): SmartAdd {
  const name = /^(?:met\s+)?(\p{Lu}[\p{L}'’-]+)(?:\s+(\p{Lu}[\p{L}'’-]+))?/iu.exec(text.trim())
  const email = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.exec(text)?.[0] ?? ''
  const phone = /\+?\d[\d\s().-]{6,}\d/.exec(text)?.[0] ?? ''
  const birthday = /\d{4}-\d{2}-\d{2}/.exec(text)?.[0] ?? ''
  return {
    firstName: name?.[1] ?? '',
    lastName: name?.[2] ?? '',
    role: '',
    relation: 'friend',
    closeness: 5,
    place: '',
    email,
    phone,
    birthday,
    traits: [],
  }
}
