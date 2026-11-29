import { sectorOf, type MapNode, type Sector } from '@tela/core'
import type { StoredNode } from '../data/repos/nodes.ts'
import { SECTOR_STYLE } from './theme.ts'

/**
 * Layout: distance from you = value (rings), angle = sector. Positions are a
 * pure function of the data plus a tiny force pass that only resolves overlaps.
 */
export const R0 = 74
export const RK = 36
export const ringR = (v: number) => R0 + (10 - v) * RK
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

export type GKind = 'you' | 'person' | 'place'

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
  kind: 'you' | 'place' | 'faint'
  sector?: Sector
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
export function buildGraph(stored: StoredNode[], viewKey = 'main', small = false): Graph {
  const previous = lastLayout.get(viewKey) ?? new Map<string, GNode>()
  const dense = stored.length > 28
  const kEst = small ? 0.5 : 0.7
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
      newsUnread: false,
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
  lastLayout.set(viewKey, new Map(nodes.map((g) => [g.id, g])))
  return { nodes, links }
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

/** What sizes a star: closeness (default) or gravity (Gravity and Both modes). */
export type SizeBy = 'closeness' | 'gravity'

export function radiusOf(n: Pick<GNode, 'kind' | 'tela' | 'value' | 'faint' | 'gravity'>, sizeBy: SizeBy | 'max' = 'closeness'): number {
  if (n.kind === 'you') return 24
  if (n.kind === 'place') return 14
  if (n.faint) return 7
  const v =
    sizeBy === 'gravity' ? (n.gravity ?? 1) : sizeBy === 'max' ? Math.max(n.value, n.gravity ?? 0) : n.value
  return n.tela ? 8.4 + v * 0.55 : 3 + v * 0.38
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
  return small ? width / (2 * (ringR(3) + 24)) : Math.min(width, height) / (2 * (SKY() + 78))
}
