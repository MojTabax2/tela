import * as core from '@tela/core'
import { BLOCKED_FULL_NAMES, BLOCKED_SURNAMES, PIONEERS } from './names.ts'
import { YOU, YOUR_LAST_NAME, type DemoWorld } from './types.ts'

export interface CheckReport {
  ok: boolean
  errors: string[]
  stats: {
    users: number
    adjEntries: number
    templateNodes: number
    sergeyDistance: number
    routes?: Array<{ via: string; pct: number; hops: number }>
    overall?: number
    /** Kevin Bacon: hops on the best route (six degrees, every hop strong). */
    baconHops?: number
  }
}

const onGrid = (v: number, min = 0.5) => Number.isFinite(v) && v >= min && v <= 10 && Number.isInteger(v * 2)

/** The judge's own edges in the demo world: their map (out) + how linked contacts rate them (in). */
export function youAdjacency(world: DemoWorld): Record<string, { r: number; faint?: boolean }> {
  const out: Record<string, { r: number; faint?: boolean }> = {}
  for (const n of world.template.nodes) {
    if (n.linkStatus === 'confirmed' && n.linkedUid) out[n.linkedUid] = { r: n.value }
    else if (n.publicEntityId) out[`e:${n.publicEntityId}`] = { r: n.value }
  }
  return out
}

/** Reach-ready adjacency for the whole world, with YOU spliced in from the template. */
export function reachAdjacency(world: DemoWorld): Record<string, Record<string, { r: number; faint?: boolean }>> {
  const adj: Record<string, Record<string, { r: number; faint?: boolean }>> = {}
  for (const [uid, { out }] of Object.entries(world.adj)) {
    const row: Record<string, { r: number; faint?: boolean }> = {}
    for (const [key, e] of Object.entries(out)) row[key.startsWith('u:') ? key.slice(2) : key] = { r: e.r, faint: e.faint }
    adj[uid] = row
  }
  adj[YOU] = youAdjacency(world)
  for (const [uid, r] of Object.entries(world.template.inRatings)) (adj[uid] ??= {})[YOU] = { r }
  return adj
}

export function checkWorld(world: DemoWorld): CheckReport {
  const errors: string[] = []
  const err = (m: string) => errors.length < 50 && errors.push(m)

  // names: unique, allowed, never a pioneer's real full name
  const real = new Set(PIONEERS.map(([f, l]) => `${f} ${l}`))
  const seen = new Set<string>()
  for (const [uid, u] of Object.entries(world.users)) {
    if (!uid.startsWith('demo-')) err(`uid ${uid} lacks the demo- prefix`)
    if (u.lastName === YOUR_LAST_NAME) continue
    if (seen.has(u.name)) err(`duplicate name ${u.name}`)
    seen.add(u.name)
    if (real.has(u.name) || BLOCKED_FULL_NAMES.has(u.name)) err(`blocked real name ${u.name}`)
    if (BLOCKED_SURNAMES.has(u.lastName)) err(`blocked surname ${u.name}`)
  }

  // ratings on the 0.5 grid, keys point at things that exist
  let adjEntries = 0
  for (const [uid, { out }] of Object.entries(world.adj)) {
    if (!world.users[uid]) err(`adj for unknown user ${uid}`)
    for (const [key, e] of Object.entries(out)) {
      adjEntries++
      if (!onGrid(e.r)) err(`${uid}→${key}: rating ${e.r} off grid`)
      if (e.g != null && !onGrid(e.g)) err(`${uid}→${key}: gravity ${e.g} off grid`)
      if (key.startsWith('u:') && !world.users[key.slice(2)]) err(`${uid}→${key}: unknown user`)
      else if (key.startsWith('e:') && !world.entities[key.slice(2)]) err(`${uid}→${key}: unknown entity`)
      else if (!key.startsWith('u:') && !key.startsWith('e:')) err(`${uid}: bad key ${key}`)
    }
  }

  // template nodes are valid map nodes (with the judge's last name filled in)
  const ids = new Set(world.template.nodes.map((n) => n.id))
  for (const n of world.template.nodes) {
    const filled = n.kind === 'person' && n.lastName === YOUR_LAST_NAME ? { ...n, lastName: 'Rivera', name: `${n.firstName} Rivera` } : n
    const r = core.MapNode.safeParse(filled)
    if (!r.success) err(`template ${n.id}: ${r.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join('; ')}`)
    if (n.kind === 'person' && n.placeId && !ids.has(n.placeId)) err(`template ${n.id}: unknown place ${n.placeId}`)
    if (n.linkedUid && !world.users[n.linkedUid]) err(`template ${n.id}: unknown linked user ${n.linkedUid}`)
  }
  for (const [uid, r] of Object.entries(world.template.inRatings)) {
    if (!world.users[uid]) err(`inRatings: unknown ${uid}`)
    if (!onGrid(r)) err(`inRatings ${uid}: ${r} off grid`)
  }

  // Sergey is exactly 4 hops away (no 1-, 2- or 3-hop path), treating every tie as two-way
  const adj = reachAdjacency(world)
  for (const { uid } of world.template.pendingRequests) (adj[uid] ??= {})[YOU] = { r: 1, faint: true }
  const sergeyDistance = undirectedDistance(adj, YOU, 'e:sergey-brin')
  if (sergeyDistance !== 4) err(`distance(you, Sergey) is ${sergeyDistance}, expected exactly 4`)

  const report: CheckReport = {
    ok: false,
    errors,
    stats: { users: Object.keys(world.users).length, adjEntries, templateNodes: world.template.nodes.length, sergeyDistance },
  }

  // Reach ranking: Linus (≥ 45%), then Mom, then Radia
  const reach = core as unknown as {
    findRoutes?: (g: unknown, s: string, t: string, o?: { top?: number; maxHops?: number }) => {
      routes: Array<{ path: string[]; probability: number }>
      overall: number
    }
    graphFromAdjacency?: (a: Record<string, Record<string, { r: number; faint?: boolean }>>) => unknown
  }
  if (typeof reach.findRoutes === 'function' && typeof reach.graphFromAdjacency === 'function') {
    const graph = reach.graphFromAdjacency(reachAdjacency(world))
    const res = reach.findRoutes(graph, YOU, 'e:sergey-brin', { top: 5 })
    report.stats.routes = res.routes.map((r) => ({ via: r.path[1] ?? '?', pct: Math.round(r.probability * 1000) / 10, hops: r.path.length - 1 }))
    // "Overall" is the chance at least one of the top 3 works (what the app shows).
    report.stats.overall = Math.round(reach.findRoutes(graph, YOU, 'e:sergey-brin', { top: 3 }).overall * 1000) / 10
    const want = ['demo-linus-engelbart', 'demo-family-hedy', 'demo-radia-knuth']
    want.forEach((uid, i) => {
      if (res.routes[i]?.path[1] !== uid) err(`Reach route ${i + 1} goes via ${res.routes[i]?.path[1]}, expected ${uid}`)
    })
    if ((res.routes[0]?.probability ?? 0) < 0.45) err(`Reach route 1 is ${(res.routes[0]?.probability ?? 0) * 100}%, expected ≥ 45%`)
    // Six degrees of Kevin Bacon: a clear route, every hop a strong warm intro.
    if (world.entities['kevin-bacon']) {
      const best = (reach.findRoutes(graph, YOU, 'e:kevin-bacon', { top: 1 }) as unknown as { routes: Array<{ path: string[]; hops: Array<{ band: string }> }> }).routes[0]
      report.stats.baconHops = best ? best.path.length - 1 : 0
      if (!best || best.path.length - 1 > 6) err(`Kevin Bacon is ${best ? best.path.length - 1 : 'not'} hops away, expected at most 6`)
      else if (best.hops.some((h) => h.band !== 'strong')) err('Kevin Bacon route has a hop that is not strong')
    }
  } else {
    // TODO(reach): enable once packages/core/src/reach.ts exports findRoutes + graphFromAdjacency.
    err('Reach ranking not checked: @tela/core has no findRoutes yet')
  }

  report.ok = errors.length === 0
  return report
}

function undirectedDistance(adj: Record<string, Record<string, unknown>>, from: string, to: string): number {
  const nbr = new Map<string, Set<string>>()
  const link = (a: string, b: string) => {
    if (!nbr.has(a)) nbr.set(a, new Set())
    nbr.get(a)!.add(b)
  }
  for (const [a, row] of Object.entries(adj)) for (const b of Object.keys(row)) (link(a, b), link(b, a))
  const dist = new Map([[from, 0]])
  let frontier = [from]
  while (frontier.length) {
    const next: string[] = []
    for (const u of frontier) for (const v of nbr.get(u) ?? []) if (!dist.has(v)) (dist.set(v, dist.get(u)! + 1), next.push(v))
    if (dist.has(to)) return dist.get(to)!
    frontier = next
  }
  return Infinity
}
