#!/usr/bin/env node
// Checks the committed demo-world fixture (what demo-seed.mjs will write):
// Sergey exactly 4 hops away, the Reach ranking, valid template nodes, names, rating grid.
// Usage: node scripts/demo-check.mjs [path/to/demo-world.json]
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const entry = fileURLToPath(new URL('../packages/seed/src/run-check.ts', import.meta.url))
const result = spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings', entry, ...process.argv.slice(2)], { stdio: 'inherit' })
process.exit(result.status ?? 1)
