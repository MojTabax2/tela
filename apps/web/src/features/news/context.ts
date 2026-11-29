import type { ProfileV1Response } from '@tela/core'
import { loadProfile } from '../../data/profiles.ts'
import type { StoredNode } from '../../data/repos/nodes.ts'

/** Your own traits for someone, as lines for a private AI task ("likes: frosting"). */
export const traitLines = (s: StoredNode) => s.node.traits.filter((t) => !t.until).map((t) => `${t.sentiment ?? 'fact'}: ${t.text}`)

/** What a connection shares with you on Tela: interests, bio, fact, traits for connections, live posts. */
export function profileLines(p: ProfileV1Response): string[] {
  const out: string[] = []
  if (p.person.interests.length) out.push(`Interests: ${p.person.interests.join(', ')}`)
  if (p.person.bio) out.push(`Bio: ${p.person.bio}`)
  if (p.person.fact) out.push(`Fun fact: ${p.person.fact}`)
  for (const t of p.traits.slice(0, 8)) out.push(`${t.sentiment ?? 'fact'}: ${t.text}`)
  for (const post of p.posts.slice(0, 3)) out.push(`Recent post: ${post.text}`)
  return out.slice(0, 14)
}

/** Their side, when you're connected on Tela (empty otherwise, or when it can't load). */
export async function theirLines(world: string, s: StoredNode): Promise<string[]> {
  const n = s.node
  if (n.kind !== 'person' || n.linkStatus !== 'confirmed' || !n.linkedUid) return []
  try {
    return profileLines(await loadProfile(world, n.linkedUid))
  } catch {
    return []
  }
}
