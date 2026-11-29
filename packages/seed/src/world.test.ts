import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { checkWorld } from './check.ts'
import { YOUR_LAST_NAME } from './types.ts'
import { EXTRA_CAST } from './story.ts'
import { buildWorld, DEFAULT_SEED, WORLD_SIZE } from './world.ts'

const world = buildWorld(DEFAULT_SEED)

describe('demo world', () => {
  it('passes every story and safety check', () => {
    const report = checkWorld(world)
    expect(report.errors).toEqual([])
    expect(report.stats.sergeyDistance).toBe(4)
    expect(report.stats.users).toBe(WORLD_SIZE + EXTRA_CAST.length)
    expect(report.stats.baconHops).toBe(6)
  })

  it('reproduces the calibrated Reach story: Linus ≈ 50%, then Mom, then Radia', () => {
    const { routes, overall } = checkWorld(world).stats
    expect(routes?.slice(0, 3).map((r) => r.via)).toEqual(['demo-linus-engelbart', 'demo-family-hedy', 'demo-radia-knuth'])
    expect(routes?.[0]?.pct).toBeGreaterThanOrEqual(45)
    expect(overall).toBeGreaterThan(70)
  })

  it('is deterministic, and the committed fixture is up to date', () => {
    expect(JSON.stringify(buildWorld(DEFAULT_SEED))).toBe(JSON.stringify(world))
    const fixture = readFileSync(new URL('../fixtures/demo-world.json', import.meta.url), 'utf8')
    expect(fixture.trim()).toBe(JSON.stringify(world))
  })

  it('keeps public figures to public facts and family names personal', () => {
    expect(world.entities['sergey-brin']).toEqual({ name: 'Sergey Brin', role: 'Co-founder, Google', publicLinks: ['https://en.wikipedia.org/wiki/Sergey_Brin'] })
    expect(Object.values(world.adj).some((a) => Object.keys(a.out).some((k) => k === 'u:sergey-brin'))).toBe(false)
    const mom = world.template.nodes.find((n) => n.id === 't-hedy')
    expect(mom?.kind === 'person' && mom.lastName).toBe(YOUR_LAST_NAME)
    // No outbound-contactable domains: work and personal emails use the reserved .example TLD
    for (const n of world.template.nodes) {
      if (n.kind !== 'person') continue
      for (const c of n.contacts ?? []) if (c.kind === 'email') expect(c.value.endsWith('.example')).toBe(true)
    }
  })
})
