import { doc, collection, serverTimestamp, writeBatch, type Firestore } from 'firebase/firestore'
import { displayName, MapNode, type MapNode as MapNodeT } from '@tela/core'
import type { StoredNode } from '../../data/repos/nodes.ts'

/** One row of LinkedIn's Connections.csv export. */
export interface LinkedInRow {
  firstName: string
  lastName: string
  url: string
  email: string
  company: string
  position: string
}

/** RFC 4180-ish CSV line splitter (quotes, doubled quotes, commas inside quotes). */
function splitCsv(line: string): string[] {
  const out: string[] = []
  let cur = ''
  let q = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!
    if (q) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"'
        i++
      } else if (ch === '"') q = false
      else cur += ch
    } else if (ch === '"') q = true
    else if (ch === ',') {
      out.push(cur)
      cur = ''
    } else cur += ch
  }
  out.push(cur)
  return out.map((s) => s.trim())
}

/** Parses LinkedIn's export (it starts with a few "Notes:" lines before the header). */
export function parseConnectionsCsv(text: string): LinkedInRow[] {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/)
  const h = lines.findIndex((l) => /First Name/i.test(l) && /Last Name/i.test(l))
  if (h < 0) return []
  const head = splitCsv(lines[h]!).map((x) => x.toLowerCase())
  const col = (name: string) => head.findIndex((x) => x === name)
  const [fi, li, ui, ei, ci, pi] = ['first name', 'last name', 'url', 'email address', 'company', 'position'].map(col)
  const rows: LinkedInRow[] = []
  for (const line of lines.slice(h + 1)) {
    if (!line.trim()) continue
    const c = splitCsv(line)
    const firstName = (c[fi ?? -1] ?? '').trim()
    if (!firstName) continue
    rows.push({
      firstName,
      lastName: (c[li ?? -1] ?? '').trim(),
      url: (c[ui ?? -1] ?? '').trim(),
      email: (c[ei ?? -1] ?? '').trim(),
      company: (c[ci ?? -1] ?? '').trim(),
      position: (c[pi ?? -1] ?? '').trim(),
    })
  }
  return rows
}

const handleOf = (url: string) => /linkedin\.com\/in\/([^/?#]+)/i.exec(url)?.[1] ?? ''
const fold = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toLowerCase()

/**
 * Imports the rows: people already on your map get their LinkedIn handle and email added; everyone
 * else joins as a hidden star under your LinkedIn anchor (off the sky until you rate them).
 */
export async function importLinkedIn(
  db: Firestore,
  uid: string,
  nodes: readonly StoredNode[],
  rows: readonly LinkedInRow[],
  onProgress?: (done: number) => void,
): Promise<{ added: number; merged: number }> {
  const col = collection(db, 'users', uid, 'nodes')
  const byName = new Map(nodes.filter((s) => s.node.kind === 'person').map((s) => [fold(s.node.name), s]))
  const anchor = nodes.find((s) => s.node.kind === 'place' && s.node.type === 'linkedin')
  const writes: Array<(b: ReturnType<typeof writeBatch>) => void> = []
  let anchorId = anchor?.id
  if (!anchorId) {
    const ref = doc(col)
    anchorId = ref.id
    const place = MapNode.parse({ kind: 'place', type: 'linkedin', name: 'LinkedIn', value: 0.5, description: 'Your LinkedIn connections, imported.' })
    writes.push((b) => b.set(ref, { ...place, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }))
  }
  let added = 0
  let merged = 0
  for (const r of rows) {
    const handle = handleOf(r.url)
    const role = r.position && r.company ? `${r.position} at ${r.company}` : r.position || r.company || undefined
    const existing = byName.get(fold(displayName(r.firstName, r.lastName)))
    if (existing && existing.node.kind === 'person') {
      const n = existing.node
      const socials = handle && !n.socials.some((s) => s.platform === 'LinkedIn') ? [...n.socials, { platform: 'LinkedIn', handle }].slice(0, 6) : n.socials
      const contacts = r.email && !n.contacts.some((c) => c.value.toLowerCase() === r.email.toLowerCase()) ? [...n.contacts, { kind: 'email' as const, value: r.email }].slice(0, 6) : n.contacts
      if (socials !== n.socials || contacts !== n.contacts) {
        const next: MapNodeT = { ...n, socials, contacts, ...(n.role || !role ? {} : { role }) }
        writes.push((b) => b.set(doc(col, existing.id), { ...MapNode.parse(next), createdAt: existing.createdAt ?? serverTimestamp(), updatedAt: serverTimestamp() }))
        merged++
      }
      continue
    }
    const node = MapNode.parse({
      kind: 'person',
      name: displayName(r.firstName, r.lastName || undefined),
      firstName: r.firstName,
      ...(r.lastName ? { lastName: r.lastName } : {}),
      ...(role ? { role: role.slice(0, 120) } : {}),
      type: 'linkedin',
      value: 0.5,
      placeId: anchorId,
      hidden: true,
      source: 'linkedin',
      socials: handle ? [{ platform: 'LinkedIn', handle }] : [],
      contacts: r.email ? [{ kind: 'email', value: r.email }] : [],
    })
    writes.push((b) => b.set(doc(col), { ...node, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }))
    byName.set(fold(node.name), { id: '', node } as StoredNode)
    added++
  }
  // Rules check each node write, so keep batches modest.
  for (let i = 0; i < writes.length; i += 200) {
    const b = writeBatch(db)
    for (const w of writes.slice(i, i + 200)) w(b)
    await b.commit()
    onProgress?.(Math.min(writes.length, i + 200))
  }
  return { added, merged }
}
