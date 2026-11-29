/**
 * Replaces private details with placeholders before a T1 prompt goes to the cloud,
 * and puts them back into the answer locally. The cloud never sees names,
 * emails, phone numbers or dates that identify the user's people.
 */
export type RedactionKind = 'names' | 'emails' | 'phones' | 'dates'
export type RedactionCounts = Record<RedactionKind, number>

export const NO_REDACTIONS: RedactionCounts = Object.freeze({ names: 0, emails: 0, phones: 0, dates: 0 })

export interface Pseudonymized {
  text: string
  counts: RedactionCounts
  /** Put the original values back into a model answer. */
  restore(output: string): string
}

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi
const MONTH = '(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\\.?'
const DATE = new RegExp(
  `\\b(?:\\d{4}-\\d{2}-\\d{2}|\\d{1,2}/\\d{1,2}/\\d{2,4}|${MONTH}\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?)\\b`,
  'gi',
)
const PHONE_CANDIDATE = /\+?\d[\d\s().-]{5,}\d/g
const MIN_PHONE_DIGITS = 7

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** Whole-word match for any script (no letter or digit on either side). */
const wordPattern = (s: string) =>
  new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(s)}(?![\\p{L}\\p{N}])`, 'giu')

export const PLACEHOLDER_NOTE =
  'Tokens in square brackets such as [P1], [P1_FIRST] or [EMAIL1] are placeholders for private details. Keep them exactly as written.'

export function pseudonymize(text: string, entities: readonly string[] = []): Pseudonymized {
  const originals = new Map<string, string>()
  const counts: RedactionCounts = { names: 0, emails: 0, phones: 0, dates: 0 }
  let out = text

  const swap = (pattern: RegExp, kind: RedactionKind, prefix: string, accept?: (m: string) => boolean) => {
    const seen = new Map<string, string>()
    out = out.replace(pattern, (match) => {
      if (accept && !accept(match)) return match
      const key = match.toLowerCase()
      let token = seen.get(key)
      if (!token) {
        token = `[${prefix}${seen.size + 1}]`
        seen.set(key, token)
        originals.set(token, match)
      }
      counts[kind]++
      return token
    })
  }

  // Order matters: emails contain digits, and ISO dates look like phone numbers.
  swap(EMAIL, 'emails', 'EMAIL')
  swap(DATE, 'dates', 'DATE')
  swap(PHONE_CANDIDATE, 'phones', 'PHONE', (m) => (m.match(/\d/g)?.length ?? 0) >= MIN_PHONE_DIGITS)

  // Names: longest first, so "Grace Lamport" wins over "Grace".
  const names = [...new Set(entities.map((e) => e.trim()).filter((e) => e.length > 1))].sort(
    (a, b) => b.length - a.length,
  )
  names.forEach((name, i) => {
    const token = `[P${i + 1}]`
    const before = out
    out = out.replace(wordPattern(name), () => {
      counts.names++
      return token
    })
    if (out !== before) originals.set(token, name)

    const first = name.split(/\s+/)[0]
    if (first && first !== name && first.length > 1) {
      const firstToken = `[P${i + 1}_FIRST]`
      const beforeFirst = out
      out = out.replace(wordPattern(first), () => {
        counts.names++
        return firstToken
      })
      if (out !== beforeFirst) originals.set(firstToken, first)
    }
  })

  return {
    text: out,
    counts,
    restore(output: string) {
      // Models sometimes split a masked name themselves ("[P2]" → "[P2_FIRST]" "[P2_LAST]").
      let restored = output.replace(/\[P(\d+)_(FIRST|LAST)\]/g, (token, n: string, part: string) => {
        const known = originals.get(token)
        if (known) return known
        const full = originals.get(`[P${n}]`)
        if (!full) return token
        const words = full.split(/\s+/)
        return part === 'FIRST' ? words[0]! : words.slice(1).join(' ') || words[0]!
      })
      // Longest tokens first so [P1_FIRST] isn't broken by [P1].
      for (const [token, original] of [...originals].sort((a, b) => b[0].length - a[0].length)) {
        restored = restored.split(token).join(original)
      }
      return restored
    },
  }
}
