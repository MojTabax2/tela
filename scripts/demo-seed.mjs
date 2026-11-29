#!/usr/bin/env node
// Writes the demo world (packages/seed/fixtures/demo-world.json) to a Firestore database.
// It ONLY ever writes to a database named "demo"; "(default)" (real users) is refused outright.
//
//   node scripts/demo-seed.mjs                       # emulator (default): 127.0.0.1:8080, project demo-tela
//   node scripts/demo-seed.mjs --wipe                # emulator, delete the previous synthetic world first
//   node scripts/demo-seed.mjs --project tela-be8bc --database demo [--wipe]   # the real demo database (uses gcloud ADC)
//   ... add --gcloud-token to use your `gcloud auth login` session instead of ADC (Workspace reauth policies)
//
// Writes: users/{demo-…} (synthetic profiles), adj/{demo-…}, entities/{id}, demoTemplate/you.
// --wipe deletes only synthetic users/adj (ids starting "demo-"), entities and demoTemplate/you,
// never a judge's own demo profile or map.
import { readFileSync } from 'node:fs'

const args = process.argv.slice(2)
const flag = (name) => args.includes(name)
const opt = (name) => {
  const i = args.indexOf(name)
  return i >= 0 ? args[i + 1] : undefined
}

const project = opt('--project')
const database = opt('--database') ?? 'demo'
const emulator = flag('--emulator') || !project
const wipe = flag('--wipe')

if (database === '(default)' || database !== 'demo') {
  console.error(`Refusing to seed database "${database}". The demo world only ever goes to "demo".`)
  process.exit(2)
}
if (emulator) {
  if (project && project !== 'demo-tela') {
    console.error('--emulator uses the demo-tela project; drop --project or --emulator.')
    process.exit(2)
  }
  process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080'
} else if (process.env.FIRESTORE_EMULATOR_HOST) {
  console.error('FIRESTORE_EMULATOR_HOST is set but --project was given. Unset it to write to the real project.')
  process.exit(2)
}
const projectId = emulator ? 'demo-tela' : project

const world = JSON.parse(readFileSync(new URL('../packages/seed/fixtures/demo-world.json', import.meta.url), 'utf8'))

/**
 * Credentials: application-default credentials by default. With --gcloud-token, a short-lived
 * token from your `gcloud auth login` session instead (for Workspace orgs whose reauth policy
 * rejects ADC refresh tokens). Either way the target is still only ever the "demo" database.
 */
async function openDb() {
  if (!emulator && flag('--gcloud-token')) {
    const { execSync } = await import('node:child_process')
    const { createRequire } = await import('node:module')
    const token = execSync('gcloud auth print-access-token', { encoding: 'utf8', shell: process.platform === 'win32' }).trim()
    const req = createRequire(import.meta.url)
    const fsReq = createRequire(req.resolve('@google-cloud/firestore'))
    // Use the auth library that Firestore's own transport depends on (versions must match).
    const { OAuth2Client } = createRequire(fsReq.resolve('google-gax'))('google-auth-library')
    const { Firestore, FieldValue } = fsReq('@google-cloud/firestore')
    const auth = new OAuth2Client()
    auth.setCredentials({ access_token: token })
    return { db: new Firestore({ projectId, databaseId: database, authClient: auth, preferRest: true }), FieldValue }
  }
  const { initializeApp } = await import('firebase-admin/app')
  const { getFirestore, FieldValue } = await import('firebase-admin/firestore')
  return { db: getFirestore(initializeApp({ projectId }), database), FieldValue }
}
const { db, FieldValue } = await openDb()
console.log(`Seeding ${emulator ? 'EMULATOR' : 'REAL'} project ${projectId}, database "${database}"`)

async function commitAll(ops) {
  let batch = db.batch()
  let n = 0
  let total = 0
  for (const op of ops) {
    op(batch)
    n++
    total++
    if (n === 450) {
      await batch.commit()
      batch = db.batch()
      n = 0
    }
  }
  if (n) await batch.commit()
  return total
}

if (wipe) {
  const refs = []
  for (const col of ['users', 'adj']) {
    for (const ref of await db.collection(col).listDocuments()) if (ref.id.startsWith('demo-')) refs.push(ref)
  }
  refs.push(...(await db.collection('entities').listDocuments()))
  refs.push(...(await db.collection('lifeEvents').listDocuments()))
  refs.push(db.doc('demoTemplate/you'))
  const deleted = await commitAll(refs.map((ref) => (b) => b.delete(ref)))
  console.log(`wiped ${deleted} documents`)
}

const now = FieldValue.serverTimestamp()
const ops = []
for (const [uid, profile] of Object.entries(world.users)) {
  if (!uid.startsWith('demo-')) throw new Error(`refusing non-synthetic uid ${uid}`)
  ops.push((b) => b.set(db.doc(`users/${uid}`), { ...profile, seededAt: now }))
}
for (const [uid, row] of Object.entries(world.adj)) ops.push((b) => b.set(db.doc(`adj/${uid}`), { ...row, updatedAt: now }))
for (const [id, entity] of Object.entries(world.entities)) ops.push((b) => b.set(db.doc(`entities/${id}`), entity))
// Life events are public Tela posts in the demo world (rules: readable in-world when public).
for (const e of world.lifeEvents ?? []) ops.push((b) => b.set(db.doc(`lifeEvents/${e.id}`), { ...e, public: true }))
ops.push((b) => b.set(db.doc('demoTemplate/you'), { ...world.template, seed: world.seed, version: world.version, seededAt: now }))

const written = await commitAll(ops)
const adjEntries = Object.values(world.adj).reduce((s, a) => s + Object.keys(a.out).length, 0)
console.log(
  `wrote ${written} documents: ${Object.keys(world.users).length} users, ${Object.keys(world.adj).length} adj (${adjEntries} entries), ` +
    `${Object.keys(world.entities).length} entities, 1 template (${world.template.nodes.length} nodes)`,
)
