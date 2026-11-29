/** Checks the committed fixture (not a fresh build): what will actually be seeded. */
import { readFileSync } from 'node:fs'
import { checkWorld } from './check.ts'
import type { DemoWorld } from './types.ts'

const path = process.argv[2] ?? new URL('../fixtures/demo-world.json', import.meta.url)
const world = JSON.parse(readFileSync(path, 'utf8')) as DemoWorld
const report = checkWorld(world)
console.log(JSON.stringify(report.stats, null, 2))
if (report.ok) console.log('✓ demo world passes every check')
else {
  console.error(`✗ demo world check failed:\n- ${report.errors.join('\n- ')}`)
  process.exit(1)
}
