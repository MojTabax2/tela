import { describe, expect, it } from 'vitest'
import { pseudonymize } from './pseudonymize.ts'

describe('pseudonymize', () => {
  it('replaces names, first names, emails, phones and dates, then restores them', () => {
    const input =
      'Grace Lamport (grace.l@gmail.com, +1 (415) 555-0147) was born 1984-03-09. Grace loves frosting; ask Dennis.'
    const p = pseudonymize(input, ['Grace Lamport', 'Dennis Shannon'])

    expect(p.text).not.toMatch(/Grace|Lamport|gmail|415|1984|Dennis/)
    // Longest name gets the first token: "Dennis Shannon" → [P1], "Grace Lamport" → [P2].
    expect(p.text).toContain('[P2] (')
    expect(p.text).toContain('[P2_FIRST] loves')
    expect(p.text).toContain('ask [P1_FIRST].')
    expect(p.counts.emails).toBe(1)
    expect(p.counts.phones).toBe(1)
    expect(p.counts.dates).toBe(1)
    expect(p.counts.names).toBe(3)

    expect(p.restore(p.text)).toBe(input)
  })

  it('does not treat short number runs as phone numbers', () => {
    const p = pseudonymize('Remind me 10 7 5 3 days before, value 8.5')
    expect(p.counts.phones).toBe(0)
    expect(p.text).toBe('Remind me 10 7 5 3 days before, value 8.5')
  })

  it('matches whole words only and is case-insensitive', () => {
    const p = pseudonymize('ada and ADA met Adam', ['Ada'])
    expect(p.text).toBe('[P1] and [P1] met Adam')
    expect(p.restore('[P1] says hi')).toBe('Ada says hi')
  })

  it('handles names in non-Latin scripts', () => {
    const p = pseudonymize('سلام مریم، مریم جان', ['مریم'])
    expect(p.text).toBe('سلام [P1]، [P1] جان')
  })

  it('restores first-name placeholders without breaking full ones', () => {
    const p = pseudonymize('Linus Engelbart, or just Linus', ['Linus Engelbart'])
    expect(p.text).toBe('[P1], or just [P1_FIRST]')
    expect(p.restore('Hi [P1_FIRST], meet [P1]')).toBe('Hi Linus, meet Linus Engelbart')
  })
})

describe('restore', () => {
  it('restores name parts the model split off a masked name itself', () => {
    const p = pseudonymize('Met Dana Kim at the conference', ['Dana Kim'])
    expect(p.text).toBe('Met [P1] at the conference')
    expect(p.restore('{"firstName":"[P1_FIRST]","lastName":"[P1_LAST]"}')).toBe('{"firstName":"Dana","lastName":"Kim"}')
    expect(p.restore('[P9_FIRST]')).toBe('[P9_FIRST]')
  })
})
