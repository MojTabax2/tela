/** `npm run build --workspace packages/seed`: builds the world, checks it, writes the committed fixture. */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkWorld } from './check.ts'
import { buildWorld, DEFAULT_SEED } from './world.ts'

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'demo-world.json')
const world = buildWorld(DEFAULT_SEED)
const report = checkWorld(world)
console.log(JSON.stringify(report.stats, null, 2))
if (!report.ok) {
  console.error(`✗ world check failed:\n- ${report.errors.join('\n- ')}`)
  process.exit(1)
}
mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, `${JSON.stringify(world)}\n`)
console.log(`✓ wrote ${out}`)
