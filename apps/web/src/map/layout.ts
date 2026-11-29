import { sectorOf, type ExpandV1Response, type MapNode, type Sector } from '@tela/core'
import type { StoredNode } from '../data/repos/nodes.ts'
import { SECTOR_STYLE } from './theme.ts'

/**
 * Layout: distance from you = value (rings), angle = sector. Positions are a
 * pure function of the data plus a tiny force pass that only resolves overlaps.
 */
export const R0 = 74
export const RK = 36
/**
 * Spread: how far apart the rings are (1 = normal). Busy maps stretch the sky so stars and
 * labels get room; star and label sizes stay the same. Set by the map before it builds.
 */
let spread = 1
export const SPREAD_RANGE = { min: 1, max: 2.5, step: 0.25 } as const
export function setSpread(f: number): void {
  spread = Math.min(SPREAD_RANGE.max, Math.max(SPREAD_RANGE.min, f))
}
export const ringR = (v: number) => (R0 + (10 - v) * RK) * spread
export const SKY = () => ringR(0.5) + 34
export const deg = (d: number) => (d * Math.PI) / 180
export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x))

export function hash(s: string): number {
  let h = 2166136261
  for (const ch of s) {
    h ^= ch.charCodeAt(0)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0) / 4294967295
}

/** 'other' = someone beyond your map on a Reach route; 'entity' = a public figure. */
export type GKind = 'you' | 'person' | 'place' | 'other' | 'entity'

/** A node as the renderer sees it. x/y/vx/vy/fx/fy are added by the force engine. */
export interface GNode {
  id: string
  kind: GKind
  name: string
  label: string
  /** Closeness (0.5–10): distance from you. */
  value: number
  /** Gravity (0.5–10) when rated: how much pull they have. */
  gravity?: number
  sector?: Sector
  /** On Tela (linked to a real profile). */
  tela: boolean
  faint: boolean
  placeId?: string
  /** Preferred angle (rad) and target ring radius. */
  ang: number
  tr: number
  /** Label box width in graph units at the default zoom (0 = no label by default). */
  lw: number
  newsUnread: boolean
  /** People beyond your map shown by expanding someone: links from you (2 = a friend's friend). */
  depth?: number
  /** On Tela, matched to this star, but you haven't connected yet: drawn with a gold "+" nudge. */
  suggested?: boolean
  /**
   * Romance, drawn with a pink-to-violet ring: your partner, both ways (filled heart); a mutual
   * crush (empty heart until you both mark each other partner); Partner on your side only
   * ("pending", no heart yet); your own secret crush; or an ex.
   */
  rel?: 'partner' | 'pending' | 'mutual' | 'crush' | 'ex'
  stored?: StoredNode
  x?: number
  y?: number
  vx?: number
  vy?: number
  fx?: number
  fy?: number
}

export interface GLink {
  source: string | GNode
  target: string | GNode
  kind: 'you' | 'place' | 'faint' | 'route' | 'expand'
  sector?: Sector
  /** Reach routes: which route, which hop, and what the hop shows (a band, or your own rating). */
  route?: number
  hop?: number
  band?: string
  yours?: number
  /** How the person passing the ask on knows the next person (ConnectionType), for the hover card. */
  relation?: string
}

export interface Graph {
  nodes: GNode[]
  links: GLink[]
}

const FAMILY_SHORT: Record<string, string> = {
  parent: 'Parent',
  child: 'Child',
  sibling: 'Sibling',
  grandparent: 'Grandparent',
  extended: 'Family',
}

export function labelFor(n: MapNode): string {
  if (n.kind === 'person' && n.type === 'family' && n.subtype && !/\s/.test(n.name)) {
    return `${n.name} · ${FAMILY_SHORT[n.subtype] ?? 'Family'}`
  }
  return n.name
}

function relOf(n: MapNode): GNode['rel'] {
  if (n.kind !== 'person') return undefined
  // The filled heart needs both of you to have marked each other Partner (Functions set `bond`).
  if (n.type === 'partner' && n.bond === 'partner') return 'partner'
  if (n.crush === 'mutual') return 'mutual'
  if (n.type === 'partner') return 'pending'
  if (n.crush === 'secret') return 'crush'
  return n.type === 'ex' ? 'ex' : undefined
}

/** Labels shown at the default zoom. With a small map, everyone gets a label. */
export function labelByDefault(n: Pick<GNode, 'kind' | 'tela' | 'value'>, small: boolean, dense: boolean): boolean {
  if (n.kind === 'you') return false
  if (!dense && !small) return true
  if (small) return n.value >= 8
  return n.kind === 'place' || n.tela || n.value >= 7.5
}

/**
 * The last laid-out nodes per map view. The force engine moves GNode objects in place,
 * so keeping them lets a rebuilt graph start where the stars already are (no jumps when
 * one node changes).
 */
const lastLayout = new Map<string, Map<string, GNode>>()

/** Builds the render graph for a view, keeping positions of nodes that already exist. */
export function buildGraph(stored: StoredNode[], viewKey = 'main', small = false, unread?: ReadonlySet<string>): Graph {
  const previous = lastLayout.get(viewKey) ?? new Map<string, GNode>()
  const dense = stored.length > 28
  const kEst = small ? 0.5 : dense ? 0.62 : 0.7
  const places = new Map(stored.filter((s) => s.node.kind === 'place').map((s) => [s.id, s]))

  const you: GNode = {
    id: 'you',
    kind: 'you',
    name: 'You',
    label: 'You',
    value: 10,
    tela: true,
    faint: false,
    ang: 0,
    tr: 0,
    lw: 0,
    newsUnread: false,
    x: 0,
    y: 0,
    fx: 0,
    fy: 0,
  }
  const nodes: GNode[] = [you]
  const links: GLink[] = []

  const angleOf = (id: string, sector: Sector) => SECTOR_STYLE[sector].angle + (hash(id) - 0.5) * 70

  for (const s of stored) {
    const n = s.node
    if (n.hidden) continue
    const sector = sectorOf(n)
    let angDeg = angleOf(s.id, sector)
    const place = n.kind === 'person' && n.placeId ? places.get(n.placeId) : undefined
    if (place && sectorOf(place.node) === sector) {
      angDeg = angleOf(place.id, sector) + (hash(`${s.id}p`) - 0.5) * 26
    }
    const ang = deg(angDeg)
    const tr = ringR(n.value)
    const tela = n.linkStatus === 'confirmed'
    const faint = n.linkStatus === 'faint'
    const label = labelFor(n)
    const g: GNode = {
      id: s.id,
      kind: n.kind,
      name: n.name,
      label,
      value: n.value,
      ...(n.gravity != null ? { gravity: n.gravity } : {}),
      sector,
      tela,
      faint,
      ang,
      tr,
      lw: 0,
      newsUnread: unread?.has(s.id) ?? false,
      ...(n.linkStatus === 'suggested' && n.linkedUid ? { suggested: true } : {}),
      ...(relOf(n) ? { rel: relOf(n) } : {}),
      stored: s,
      ...(place ? { placeId: place.id } : {}),
    }
    g.lw = labelByDefault(g, small, dense) ? (label.length * 5.6 + 6) / kEst : 0
    const prev = previous.get(s.id)
    if (prev?.x != null && prev.y != null) {
      g.x = prev.x
      g.y = prev.y
    } else {
      // New stars appear at their target spot with a little jitter, so the map settles quickly.
      g.x = Math.cos(ang) * tr + (hash(`${s.id}x`) - 0.5) * 6
      g.y = Math.sin(ang) * tr + (hash(`${s.id}y`) - 0.5) * 6
    }
    nodes.push(g)

    if (place) links.push({ source: place.id, target: s.id, kind: 'place', sector: sectorOf(place.node) })
    if (faint) links.push({ source: 'you', target: s.id, kind: 'faint', sector })
    else if (!place || n.value >= 7) links.push({ source: 'you', target: s.id, kind: 'you', sector })
  }
  // New stars (first load, or someone just added) are settled here, synchronously, so the
  // map is laid out before the first frame no matter how fast the browser renders.
  if (nodes.some((g) => !previous.has(g.id) && g.kind !== 'you')) settle(nodes)
  lastLayout.set(viewKey, new Map(nodes.map((g) => [g.id, g])))
  return { nodes, links }
}

/** Runs the ring + collision forces to rest (same integration as d3-force: v *= 0.62; x += v). */
export function settle(nodes: GNode[], iterations = 320): void {
  const ring = ringForce()
  const collide = boxCollide(6)
  ring.initialize?.(nodes)
  collide.initialize?.(nodes)
  let alpha = 1
  for (let i = 0; i < iterations; i++) {
    ring(alpha)
    collide(alpha)
    for (const n of nodes) {
      if (n.fx != null) {
        n.x = n.fx
        n.y = n.fy ?? 0
        continue
      }
      n.vx = (n.vx ?? 0) * 0.62
      n.vy = (n.vy ?? 0) * 0.62
      n.x = (n.x ?? 0) + n.vx
      n.y = (n.y ?? 0) + n.vy
    }
    alpha *= 0.985
  }
  for (const n of nodes) {
    n.vx = 0
    n.vy = 0
  }
}

/** Per sector: people, their average closeness, and the average gravity of those rated. */
export interface SectorStat {
  n: number
  avg: number
  /** How many have a gravity rating, and their average gravity. */
  gN: number
  gAvg: number
}

export function sectorStats(graph: Graph): Record<Sector, SectorStat> {
  const blank = (): SectorStat => ({ n: 0, avg: 0, gN: 0, gAvg: 0 })
  const out: Record<Sector, SectorStat> = { family: blank(), friends: blank(), work: blank(), community: blank() }
  for (const n of graph.nodes) {
    if (n.kind !== 'person' || !n.sector) continue
    const c = out[n.sector]
    c.avg = (c.avg * c.n + n.value) / (c.n + 1)
    c.n += 1
    if (n.gravity != null) {
      c.gAvg = (c.gAvg * c.gN + n.gravity) / (c.gN + 1)
      c.gN += 1
    }
  }
  return out
}

/** Map-wide averages for the HUD. */
export function mapAverages(graph: Graph): { people: number; closeness: number; rated: number; gravity: number } {
  const people = graph.nodes.filter((n) => n.kind === 'person')
  const rated = people.filter((n) => n.gravity != null)
  const avg = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0)
  return { people: people.length, closeness: avg(people.map((n) => n.value)), rated: rated.length, gravity: avg(rated.map((n) => n.gravity!)) }
}

/* ---------- Reach overlay ---------- */

interface ReachLike {
  target: { id: string }
  people: Record<string, { id: string; name: string; role?: string | undefined; kind: 'you' | 'person' | 'entity' }>
  routes: Array<{ path: string[]; hops: Array<{ band: string; yours?: number | undefined; type?: string | undefined }> }>
}

/**
 * Adds a Reach result to the map: people beyond your map (and the public figure) are
 * placed past the edge of your sky along gentle curves, one per route, and every hop
 * becomes a route link. Returns the graph plus, per route, the map ids of its chain.
 */
export function withRoutes(base: Graph, reach: ReachLike | null): { graph: Graph; chains: string[][] } {
  if (!reach || reach.routes.length === 0) return { graph: base, chains: [] }
  const nodes = [...base.nodes]
  const links = [...base.links]
  const byReachId = new Map<string, GNode>()
  for (const n of base.nodes) {
    if (n.kind === 'you') byReachId.set('you', n)
    const linked = n.stored?.node.linkedUid
    if (linked) byReachId.set(linked, n)
    const entity = n.stored?.node.publicEntityId
    if (entity) byReachId.set(`e:${entity}`, n)
  }
  // Target beyond the sky, in the direction of the best route's first hop.
  const firstPath = reach.routes[0]!.path
  const firstHop = byReachId.get(firstPath[1] ?? '')
  const ang = firstHop ? Math.atan2(firstHop.y ?? Math.sin(firstHop.ang), firstHop.x ?? Math.cos(firstHop.ang)) : deg(-45)
  const targetDist = SKY() + 300
  const targetInfo = reach.people[reach.target.id]
  let targetNode = byReachId.get(reach.target.id)
  if (!targetNode) {
    const tx = Math.cos(ang) * targetDist
    const ty = Math.sin(ang) * targetDist
    targetNode = {
      id: `reach:${reach.target.id}`,
      kind: targetInfo?.kind === 'entity' ? 'entity' : 'other',
      name: targetInfo?.name ?? 'Target',
      label: targetInfo?.name ?? 'Target',
      value: 0,
      tela: false,
      faint: false,
      ang,
      tr: targetDist,
      lw: 0,
      newsUnread: false,
      x: tx,
      y: ty,
      fx: tx,
      fy: ty,
    }
    nodes.push(targetNode)
    byReachId.set(reach.target.id, targetNode)
  }

  const bends = [130, -260, 240, -120, 200]
  const chains: string[][] = []
  reach.routes.forEach((route, ri) => {
    const chain: GNode[] = []
    const start = byReachId.get(route.path[1] ?? '') // first hop, normally on your map
    const sx = start?.x ?? 0
    const sy = start?.y ?? 0
    const ex = targetNode.x ?? 0
    const ey = targetNode.y ?? 0
    const dx = ex - sx
    const dy = ey - sy
    const len = Math.hypot(dx, dy) || 1
    const bend = bends[ri % bends.length]!
    const cx = (sx + ex) / 2 + (-dy / len) * bend
    const cy = (sy + ey) / 2 + (dx / len) * bend
    const mids = route.path.slice(2, -1)
    route.path.forEach((rid, i) => {
      if (i === 0) return chain.push(byReachId.get('you')!)
      const existing = byReachId.get(rid)
      if (existing) return chain.push(existing)
      // Someone beyond your map: place them along this route's curve.
      const t = (mids.indexOf(rid) + 1) / (mids.length + 1)
      const u = 1 - t
      const x = u * u * sx + 2 * u * t * cx + t * t * ex
      const y = u * u * sy + 2 * u * t * cy + t * t * ey
      const info = reach.people[rid]
      const g: GNode = {
        id: `reach:${rid}`,
        kind: info?.kind === 'entity' ? 'entity' : 'other',
        name: info?.name ?? 'Someone',
        label: info?.name ?? 'Someone',
        value: 0,
        tela: true,
        faint: false,
        ang: Math.atan2(y, x),
        tr: Math.hypot(x, y),
        lw: 0,
        newsUnread: false,
        x,
        y,
        fx: x,
        fy: y,
      }
      nodes.push(g)
      byReachId.set(rid, g)
      chain.push(g)
    })
    chain.slice(1).forEach((to, hi) => {
      const hop = route.hops[hi]
      links.push({
        source: chain[hi]!.id,
        target: to.id,
        kind: 'route',
        route: ri,
        hop: hi,
        ...(hop?.band ? { band: hop.band } : {}),
        ...(hop?.yours != null ? { yours: hop.yours } : {}),
        ...(hop?.type ? { relation: hop.type } : {}),
      })
    })
    chains.push(chain.map((n) => n.id))
  })
  return { graph: { nodes, links }, chains }
}

/* ---------- expansion: someone's constellation, beyond your map ---------- */

/** One expanded person: their star (`parentId`, on your map or from the previous expansion) and their connections. */
export interface Expansion {
  parentId: string
  uid: string
  data: ExpandV1Response
}

/** People drawn per expansion (the strongest links first); the card lists the rest. */
export const EXPAND_SHOWN = 20

/**
 * Adds each expansion's connections around its star, fanned outward (away from you), as
 * fixed stars joined by band-coloured links. Connections already on your map link to their
 * existing star. Returns the ids to frame (the last expansion).
 */
export function withExpansions(base: Graph, chain: readonly Expansion[]): { graph: Graph; fit: string[] } {
  if (!chain.length) return { graph: base, fit: [] }
  const nodes = [...base.nodes]
  const links = [...base.links]
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const byUid = new Map<string, GNode>()
  for (const n of nodes) {
    const u = n.stored?.node.linkedUid
    if (u && n.stored?.node.linkStatus === 'confirmed') byUid.set(u, n)
  }
  let fit: string[] = []
  // Each fan points away from where it came from: you for the first step, then the previous star.
  let fromX = 0
  let fromY = 0
  for (const ex of chain) {
    const parent = byId.get(ex.parentId)
    if (!parent) break
    const px = parent.x ?? 0
    const py = parent.y ?? 0
    const out = px - fromX || py - fromY ? Math.atan2(py - fromY, px - fromX) : -Math.PI / 2
    fromX = px
    fromY = py
    const conns = ex.data.connections.slice(0, EXPAND_SHOWN)
    const spread = Math.min(Math.PI * 1.25, 0.3 * conns.length + 0.5)
    const radius = 150 + conns.length * 5
    fit = [parent.id]
    conns.forEach((c, i) => {
      let node = byUid.get(c.uid) ?? byId.get(`x:${c.uid}`)
      if (!node) {
        const t = conns.length === 1 ? 0 : i / (conns.length - 1) - 0.5
        const a = out + t * spread
        const r = radius * (i % 2 ? 1.22 : 1)
        const x = px + Math.cos(a) * r
        const y = py + Math.sin(a) * r
        node = {
          id: `x:${c.uid}`,
          kind: 'other',
          name: c.name,
          label: c.name,
          value: 0,
          tela: true,
          faint: false,
          ang: Math.atan2(y, x),
          tr: Math.hypot(x, y),
          lw: 0,
          newsUnread: false,
          depth: ex.data.depth + 1,
          x,
          y,
          fx: x,
          fy: y,
        }
        nodes.push(node)
        byId.set(node.id, node)
      }
      links.push({ source: parent.id, target: node.id, kind: 'expand', band: c.band })
      fit.push(node.id)
    })
  }
  return { graph: { nodes, links }, fit }
}

/* ---------- forces ---------- */

type Force = ((alpha: number) => void) & { initialize?: (nodes: GNode[]) => void }

/** Strong pull to the value ring, weak pull to the sector angle: crowding resolves sideways. */
export function ringForce(radial = 0.3, angular = 0.05): Force {
  let nodes: GNode[] = []
  const f: Force = (alpha) => {
    for (const n of nodes) {
      if (n.kind === 'you' || n.fx != null || n.x == null || n.y == null) continue
      const r = Math.hypot(n.x, n.y) || 1
      const ux = n.x / r
      const uy = n.y / r
      const dr = n.tr - r
      n.vx = (n.vx ?? 0) + ux * dr * radial * alpha
      n.vy = (n.vy ?? 0) + uy * dr * radial * alpha
      let da = n.ang - Math.atan2(n.y, n.x)
      while (da > Math.PI) da -= 2 * Math.PI
      while (da < -Math.PI) da += 2 * Math.PI
      n.vx += -uy * da * r * angular * alpha
      n.vy += ux * da * r * angular * alpha
    }
  }
  f.initialize = (ns) => {
    nodes = ns
  }
  return f
}

/** The sector under a point of the sky (graph coordinates), or null near you / far outside. */
export function sectorAt(x: number, y: number): Sector | null {
  const r = Math.hypot(x, y)
  if (r < R0 * spread * 0.55 || r > SKY() + 96) return null
  const a = (Math.atan2(y, x) * 180) / Math.PI
  let best: Sector | null = null
  let bestDiff = 360
  for (const [key, d] of Object.entries(SECTOR_STYLE) as Array<[Sector, (typeof SECTOR_STYLE)[Sector]]>) {
    const diff = Math.abs(((a - d.angle + 540) % 360) - 180)
    if (diff < bestDiff) {
      bestDiff = diff
      best = key
    }
  }
  return bestDiff <= 45 ? best : null
}

/** Spotlight: a sector (or a place) and everything tied to it stays lit; you always do. */
export type Spot = { kind: 'sector'; sector: Sector } | { kind: 'place'; id: string }

export function spotlight(graph: Graph, spot: Spot): string[] {
  const id = (x: string | GNode) => (typeof x === 'string' ? x : x.id)
  const byId = new Map(graph.nodes.map((n) => [n.id, n]))
  const lit = new Set<string>(['you'])
  if (spot.kind === 'sector') {
    for (const n of graph.nodes) if (n.sector === spot.sector && n.kind !== 'you') lit.add(n.id)
  } else {
    lit.add(spot.id)
  }
  // Ties through places: a place in the sector lights its people (wherever they sit), and a
  // person in the sector lights the place they're attached through.
  for (const l of graph.links) {
    if (l.kind !== 'place') continue
    const a = id(l.source)
    const b = id(l.target)
    const inSpot = (x: string) => (spot.kind === 'sector' ? byId.get(x)?.sector === spot.sector : x === spot.id)
    if (inSpot(a) || inSpot(b)) {
      lit.add(a)
      lit.add(b)
    }
  }
  return [...lit]
}

/** What sizes a star: closeness (default) or gravity (Gravity and Both modes). */
export type SizeBy = 'closeness' | 'gravity'

export function radiusOf(n: Pick<GNode, 'kind' | 'tela' | 'value' | 'faint' | 'gravity'>, sizeBy: SizeBy | 'max' = 'closeness'): number {
  if (n.kind === 'you') return 24
  if (n.kind === 'place') return 14
  if (n.kind === 'entity') return 16
  if (n.kind === 'other') return 11
  if (n.faint) return 7
  // Not rated for gravity yet: sized from closeness, so unrated contacts don't shrink to dust.
  const g = n.gravity ?? Math.max(2.5, n.value * 0.6)
  const v = sizeBy === 'gravity' ? g : sizeBy === 'max' ? Math.max(n.value, g) : n.value
  return n.tela ? 8.4 + v * 0.55 : 4.4 + v * 0.46
}

/** Keeps each star and its label apart (axis-aligned boxes), so default-zoom labels never overlap. */
export function boxCollide(pad: number): Force {
  let nodes: GNode[] = []
  const box = (n: GNode) => {
    // The largest size a star can take in any mode, so switching modes never causes overlaps.
    const r = radiusOf(n, 'max')
    const lh = n.lw ? 22 : 0
    return { cx: n.x ?? 0, cy: (n.y ?? 0) + lh / 2, w: Math.max(2 * r, n.lw), h: 2 * r + lh }
  }
  const f: Force = () => {
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i]!
      const A = box(a)
      for (let j = i + 1; j < nodes.length; j++) {
        const b = nodes[j]!
        const B = box(b)
        const dx = B.cx - A.cx
        const dy = B.cy - A.cy
        const ox = (A.w + B.w) / 2 + pad - Math.abs(dx)
        const oy = (A.h + B.h) / 2 + pad - Math.abs(dy)
        if (ox <= 0 || oy <= 0) continue
        const ma = a.fx == null ? 1 : 0
        const mb = b.fx == null ? 1 : 0
        const m = ma + mb
        if (!m) continue
        if (ox < oy) {
          const s = (dx < 0 ? -1 : 1) * ox * 0.5
          a.x = (a.x ?? 0) - (s * ma) / m
          b.x = (b.x ?? 0) + (s * mb) / m
        } else {
          const s = (dy < 0 ? -1 : 1) * oy * 0.5
          a.y = (a.y ?? 0) - (s * ma) / m
          b.y = (b.y ?? 0) + (s * mb) / m
        }
      }
    }
  }
  f.initialize = (ns) => {
    nodes = ns
  }
  return f
}

/** Desktop frames the whole sky; a phone frames the inner rings. */
export function skyZoom(width: number, height: number, small: boolean): number {
  // A stretched sky is framed a little wider, not fully, so the extra room stays visible.
  const f = Math.sqrt(spread)
  return (small ? width / (2 * (ringR(3) + 24)) : Math.min(width, height) / (2 * (SKY() + 78))) * (spread / f)
}
