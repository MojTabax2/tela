import { z } from 'zod'
import { NEWS_ACTIONS, TRAIT_CATEGORIES, TRAIT_SENTIMENTS } from '@tela/core'
import type { AiTask } from '../task.ts'

/* ---------- 1. Search (public, T0): grounded in Google Search, cloud only ---------- */

export const NewsSearch = z.object({
  items: z
    .array(
      z.object({
        headline: z.string().min(1).max(300),
        summary: z.string().max(600).default(''),
        date: z.string().max(20).default(''),
        url: z.string().max(1000).default(''),
      }),
    )
    .max(5),
})
export type NewsSearch = z.infer<typeof NewsSearch>

/** Grounded answers can't use a response schema, so the model sometimes sends a bare list (or more than 5). */
export function coerceNewsSearch(raw: unknown): unknown {
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object'
      ? ((raw as { items?: unknown }).items ?? Object.values(raw).find(Array.isArray))
      : undefined
  const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
  const items = (Array.isArray(list) ? list : [])
    .filter((it): it is Record<string, unknown> => !!it && typeof it === 'object')
    .map((it) => ({
      headline: str(it.headline ?? it.title, 300),
      summary: str(it.summary, 600),
      date: str(it.date, 20),
      url: str(it.url ?? it.link, 1000),
    }))
    .filter((it) => it.headline)
  return { items: items.slice(0, 5) }
}

export interface NewsSearchInput {
  name: string
  /** Public disambiguators only: organization, city, website. Never private notes. */
  context: string
  today: string
}

export const newsSearchTask: AiTask<NewsSearchInput, NewsSearch> = {
  id: 'news-search',
  label: 'News search',
  tier: 'T0',
  grounded: true,
  output: NewsSearch,
  coerce: coerceNewsSearch,
  system:
    'You find recent public news about a specific person or organization using Google Search. Only include items clearly about them ' +
    '(check the context), from the last 30 days, newest first, at most 5. If nothing relevant, return an empty list. ' +
    'Reply with JSON only, no prose: {"items":[{"headline":"...","summary":"one sentence","date":"YYYY-MM-DD","url":"https://..."}]}',
  prompt: ({ name, context, today }) => `Today is ${today}.\nFind recent news about: ${name}\nContext: ${context || '(none)'}`,
}

/* ---------- 2. Review (private, T1): does it matter to me? any lasting fact? ---------- */

export const NewsReview = z.object({
  importance: z.number().int().min(1).max(5),
  major: z.boolean(),
  why: z.string().max(300),
  action: z.enum(NEWS_ACTIONS),
  hasTrait: z.boolean(),
  trait: z.object({
    text: z.string().max(100),
    sentiment: z.enum(TRAIT_SENTIMENTS),
    object: z.string().max(60),
    category: z.enum(TRAIT_CATEGORIES),
  }),
})
export type NewsReview = z.infer<typeof NewsReview>

export interface NewsReviewInput {
  name: string
  relation: string
  notes?: string | undefined
  traits: string[]
  headline: string
  summary?: string | undefined
}

export const newsReviewTask: AiTask<NewsReviewInput, NewsReview> = {
  id: 'news-review',
  label: 'News relevance',
  tier: 'T1',
  output: NewsReview,
  system:
    'You review one news item about someone the user knows, using the user\'s private notes. Reply with JSON only. ' +
    '"importance" 1-5 (how much the user would care). "major" is true ONLY for very big life or org events: engagement or wedding, a birth, ' +
    'a death, moving to another city, a new job or promotion to a senior role, founding / acquisition / IPO, a major award. ' +
    '"why": one sentence (max 20 words) connecting it to the notes. "action": congratulate, gift, reach_out or none. ' +
    '"hasTrait" true if the news states a lasting fact about the person (where they live, what they do, their status); then "trait" is that ' +
    'fact as a short phrase WITHOUT the person\'s name and without a date (e.g. "Lives in Austin, TX", "Owns a bakery"), sentiment "fact". ' +
    'If hasTrait is false, fill trait with {"text":"","sentiment":"fact","object":"","category":"other"}.',
  prompt: ({ name, relation, notes, traits, headline, summary }) =>
    [
      `Person: ${name} (${relation})`,
      `Private notes: ${notes?.trim() || '(none)'}`,
      `Traits:${traits.length ? `\n${traits.map((t) => `- ${t}`).join('\n')}` : ' (none)'}`,
      `News: ${headline}`,
      summary ? `Details: ${summary}` : '',
    ]
      .filter(Boolean)
      .join('\n'),
  entities: ({ name }) => [name],
}

/* ---------- 3. Gift ideas (private, T1) for reminders ---------- */

export const GiftIdeas = z.object({
  ideas: z.array(z.object({ idea: z.string().max(120), why: z.string().max(160) })).min(1).max(3),
})
export type GiftIdeas = z.infer<typeof GiftIdeas>

export interface GiftIdeasInput {
  name: string
  occasion: string
  inDays: number
  traits: string[]
  notes?: string | undefined
  /** What they share with you on Tela (interests, bio, traits for connections, recent posts). */
  theirs?: string[] | undefined
}

export const giftIdeasTask: AiTask<GiftIdeasInput, GiftIdeas> = {
  id: 'gift-ideas',
  label: 'Gift ideas',
  tier: 'T1',
  output: GiftIdeas,
  system:
    'You suggest 3 thoughtful, specific gift or gesture ideas from private notes about a person. Each idea must use a note or trait, ' +
    'be doable in the time left, fit the occasion, and avoid anything the notes say they dislike or are allergic to. ' +
    '"idea" max 12 words, "why" max 18 words citing the note. JSON only.',
  prompt: ({ name, occasion, inDays, traits, notes, theirs }) =>
    [
      `Person: ${name}`,
      `Occasion: ${occasion}, ${inDays <= 0 ? 'now' : `in ${inDays} day${inDays === 1 ? '' : 's'}`}`,
      `Traits (the user's notes):${traits.length ? `\n${traits.map((t) => `- ${t}`).join('\n')}` : ' (none)'}`,
      `Notes: ${notes?.trim() || '(none)'}`,
      theirs?.length ? `What they share on their own profile:\n${theirs.map((t) => `- ${t}`).join('\n')}` : '',
    ]
      .filter(Boolean)
      .join('\n'),
  entities: ({ name }) => [name],
}

/* ---------- 4. A short note (private, T1): congratulate or reach out ---------- */

export interface NoteInput {
  myName: string
  name: string
  relation: string
  headline: string
  action: 'congratulate' | 'reach_out' | 'gift' | 'condolences'
  notes?: string | undefined
  /** Your traits for them ("likes: frosting"). */
  traits?: string[] | undefined
  /** What they share with you on Tela (interests, bio, traits for connections, recent posts). */
  theirs?: string[] | undefined
}

export const noteTask: AiTask<NoteInput, string> = {
  id: 'news-note',
  label: 'Draft a note',
  tier: 'T1',
  system:
    'You write a short, warm, personal text message (25 to 55 words) from the user to someone they know, about news in that person\'s life. ' +
    'Plain text, no subject, no emojis, no placeholders. Sound like a friend, not a brand. Weave in one specific detail from the ' +
    'notes or their profile when it fits naturally (never more than two). For condolences: gentle, short, no silver linings.',
  prompt: ({ myName, name, relation, headline, action, notes, traits, theirs }) =>
    [
      `From ${myName} to ${name} (${relation}).`,
      `News: ${headline}`,
      `Goal: ${
        action === 'congratulate'
          ? 'congratulate them'
          : action === 'gift'
            ? 'mark the occasion'
            : action === 'condolences'
              ? 'offer condolences and support'
              : 'reach out and reconnect'
      }.`,
      notes?.trim() ? `Private notes: ${notes.trim()}` : '',
      traits?.length ? `What the user knows about them:\n${traits.map((t) => `- ${t}`).join('\n')}` : '',
      theirs?.length ? `What they share on their own profile:\n${theirs.map((t) => `- ${t}`).join('\n')}` : '',
    ]
      .filter(Boolean)
      .join('\n'),
  entities: ({ myName, name }) => [myName, name],
}
