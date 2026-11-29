import type { ReachIdeaV1 } from '@tela/core'

/** Roles that read well with "the" ("the VP of Research at Riverbend AI"). */
const TITLED = /^(VP|SVP|EVP|Head|Director|Chief|CEO|CTO|COO|CFO|Founder|Co-founder|Partner|Managing|General|President|Dean|Professor|Principal)\b/i

/** Who an idea is about, as it reads in a sentence. */
export function ideaWho(i: ReachIdeaV1): string {
  if (i.headline) return i.headline
  if (i.kind === 'person' && i.role && TITLED.test(i.role)) return `the ${i.role}`
  return i.name
}

/** "You have a strong connection to the VP of Research at Riverbend AI", "Kevin Bacon is 6 strong intros away". */
export function ideaLine(i: ReachIdeaV1): string {
  const who = ideaWho(i)
  const Who = who.charAt(0).toUpperCase() + who.slice(1)
  if (i.weakest === 'strong') return i.hops <= 3 ? `You have a strong connection to ${who}` : `${Who} is ${i.hops} strong intros away`
  return i.hops <= 3 ? `You can connect with ${who}` : `You can reach ${who} in ${i.hops} warm intros`
}

/** The small print: who they are (when the line doesn't say), the route, and the odds. */
export function ideaDetail(i: ReachIdeaV1): string {
  const who = ideaWho(i)
  const name = who === i.name ? i.role : who.startsWith('the ') && i.kind === 'person' ? i.name : i.role
  const bits = [name, `${i.hops} intros`, `${Math.round(i.probability * 100)}%`, i.hops === 6 ? 'six degrees' : i.weakest === 'strong' ? 'all strong' : undefined]
  return bits.filter(Boolean).join(' · ')
}

/** Today's date on this device (ideas change daily, at your midnight). */
export const ideasDay = () => new Date().toLocaleDateString('en-CA')
