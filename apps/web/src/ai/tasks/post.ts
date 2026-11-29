import { z } from 'zod'
import { CONNECTION_TYPES, TEXT_MAX, TRAIT_CATEGORIES } from '@tela/core'
import type { AiTask } from '../task.ts'

const RELATIONS = CONNECTION_TYPES.filter((t) => t !== 'linkedin')

export const PostReview = z.object({
  major: z.boolean(),
  keep: z.string().max(TEXT_MAX),
  category: z.enum(TRAIT_CATEGORIES),
  people: z
    .array(
      z.object({
        firstName: z.string().max(40),
        lastName: z.string().max(40),
        relation: z.enum(RELATIONS),
        closeness: z.number().min(0.5).max(10),
      }),
    )
    .max(3),
})
export type PostReview = z.infer<typeof PostReview>

/**
 * Reads one piece of news you posted about yourself ("Just got engaged to Mat"):
 * is it big news, what lasting trait it suggests for later, and who it names, so they
 * can join your map. Runs on-device when it can (T1).
 */
export const postReviewTask: AiTask<{ text: string }, PostReview> = {
  id: 'post-review',
  label: 'Your news',
  tier: 'T1',
  output: PostReview,
  system:
    'You read one short news post a person wrote about their own life. Reply with JSON only. ' +
    '"major": true only for very big life events (engagement, wedding, a birth, a death, moving to another city, a new job or promotion, ' +
    'founding or selling a company, a major award). "keep": the lasting fact as a short trait phrase without dates and without "I" ' +
    '(e.g. "Engaged to Mat", "Lives in Austin, TX", "Runs a bakery"); "" if nothing lasting. "category": food, gifts, hobbies, work, family, ' +
    'health, travel or other. "people": people the post names who are close to the writer (first name, last name or "", relation, ' +
    'closeness 0.5-10: partner or fiance 9.5, own child 10, parent 9, sibling 8.5, close friend 8, friend 6, coworker 5); [] if none.',
  prompt: ({ text }) => `Post: ${text}`,
  entities: () => [],
}

/** Without AI: the common cases ("engaged to Mat", "married Sam Lee", "welcomed our daughter Ivy"). */
export function reviewPostFallback(text: string): PostReview {
  const t = text.trim()
  const people: PostReview['people'] = []
  const name = String.raw`([A-Z][\p{L}'-]+)(?:\s([A-Z][\p{L}'-]+))?`
  const partner = new RegExp(String.raw`\b(?:engaged to|married(?: to)?|dating|moved in with)\s+${name}`, 'u').exec(t)
  if (partner) people.push({ firstName: partner[1]!, lastName: partner[2] ?? '', relation: 'partner', closeness: 9.5 })
  const child = new RegExp(String.raw`\bwelcomed (?:our |a |my )?(?:baby |new )?(?:son|daughter|boy|girl)?,?\s*${name}`, 'u').exec(t)
  if (child) people.push({ firstName: child[1]!, lastName: child[2] ?? '', relation: 'family', closeness: 10 })
  const major = /\b(engaged|married|wedding|welcomed|baby|passed away|moved to|new job|promoted|promotion|founded|launched|acquired)\b/i.test(t)
  const keep = t
    .replace(/^(just|finally|so excited:?|big news:?)\s+/i, '')
    .replace(/^got (engaged|married)/i, '$1')
    .replace(/[.!]+$/, '')
  return { major, keep: (keep.charAt(0).toUpperCase() + keep.slice(1)).slice(0, TEXT_MAX), category: partner || child ? 'family' : 'other', people }
}
