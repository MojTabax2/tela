import type { PlaceType, Sector } from '@tela/core'
import { clamp, deg, labelByDefault, radiusOf, ringR, SKY, type GLink, type GNode, type SectorStat, type SizeBy } from './layout.ts'
import { CORAL, FAINT, GOLD, gravityRgb, hexRgb, LIT, QUIET, rgba, SECTOR_STYLE, UNRATED, valueRgb, type Rgb } from './theme.ts'

/**
 * Map modes. Distance from you is always closeness, so stars never move when you switch.
 * - closeness: star color + size = closeness (warm gold)
 * - gravity:   star color + size = gravity (cool blue-white); unrated stars are grey
 * - both:      your line to each star = closeness, the star itself = gravity
 * - sector:    star color = family / friends / work / community
 */
export type ColorMode = 'closeness' | 'gravity' | 'both' | 'sector'

/** Mutable view state the painters read every frame (kept in a ref, so React doesn't re-render). */
export interface PaintState {
  colorMode: ColorMode
  hoverId: string | null
  selectedId: string | null
  small: boolean
  dense: boolean
  minValue: number
  sectorCounts: Record<Sector, SectorStat>
  /** Your profile completeness, 0–100: drawn as the gold arc that lights up around you. */
  profileScore: number
  /** Reach overlay: the active route lights up hop by hop from `start` (ms); chains = map ids per route. */
  reach?: { route: number; start: number; chains: string[][] } | null
  /** Expanding someone: these stars stay bright, the rest of your sky dims. */
  focus?: ReadonlySet<string> | null
  /** Spotlighting a sector: its wedge stays lit, the others dim. */
  sectorFocus?: Sector | null
}

const HOP_MS = 560
const BAND_RGB: Record<string, Rgb> = {
  strong: [255, 212, 116],
  good: [159, 214, 255],
  fair: [195, 179, 255],
  weak: [255, 139, 122],
}

const SANS = "'Inter Variable', 'Segoe UI', system-ui, sans-serif"
const MONO = "'JetBrains Mono Variable', 'Cascadia Mono', Consolas, monospace"

/* glow sprites, cached per color, drawn additively */
const sprites = new Map<string, HTMLCanvasElement>()
function glowSprite(c: Rgb): HTMLCanvasElement {
  const key = c.join(',')
  let s = sprites.get(key)
  if (s) return s
  s = document.createElement('canvas')
  s.width = s.height = 128
  const g = s.getContext('2d')!
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  grd.addColorStop(0, rgba(c, 0.85))
  grd.addColorStop(0.22, rgba(c, 0.32))
  grd.addColorStop(0.55, rgba(c, 0.08))
  grd.addColorStop(1, rgba(c, 0))
  g.fillStyle = grd
  g.fillRect(0, 0, 128, 128)
  sprites.set(key, s)
  return s
}
function glow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, c: Rgb, a: number) {
  if (a <= 0) return
  ctx.save()
  ctx.globalAlpha *= a
  ctx.globalCompositeOperation = 'lighter'
  ctx.drawImage(glowSprite(c), x - r, y - r, r * 2, r * 2)
  ctx.restore()
}
function poly(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, sides: number, rot = 0) {
  ctx.beginPath()
  for (let i = 0; i < sides; i++) {
    const a = rot + (i * 2 * Math.PI) / sides
    const px = x + r * Math.cos(a)
    const py = y + r * Math.sin(a)
    if (i) ctx.lineTo(px, py)
    else ctx.moveTo(px, py)
  }
  ctx.closePath()
}

type Glyph = 'work' | 'event' | 'school' | 'home' | 'people'
export function glyphFor(type: PlaceType | undefined): Glyph {
  switch (type) {
    case 'work':
    case 'linkedin':
      return 'work'
    case 'conference':
    case 'work_event':
    case 'family_event':
      return 'event'
    case 'school':
      return 'school'
    case 'home':
      return 'home'
    default:
      return 'people'
  }
}
function glyph(ctx: CanvasRenderingContext2D, type: Glyph, x: number, y: number, s: number, color: string) {
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = s * 0.13
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.beginPath()
  if (type === 'work') {
    ctx.rect(x - s * 0.5, y - s * 0.22, s, s * 0.62)
    ctx.moveTo(x - s * 0.17, y - s * 0.22)
    ctx.lineTo(x - s * 0.17, y - s * 0.4)
    ctx.lineTo(x + s * 0.17, y - s * 0.4)
    ctx.lineTo(x + s * 0.17, y - s * 0.22)
  } else if (type === 'event') {
    ctx.rect(x - s * 0.45, y - s * 0.32, s * 0.9, s * 0.78)
    ctx.moveTo(x - s * 0.45, y - s * 0.08)
    ctx.lineTo(x + s * 0.45, y - s * 0.08)
    ctx.moveTo(x - s * 0.2, y - s * 0.48)
    ctx.lineTo(x - s * 0.2, y - s * 0.22)
    ctx.moveTo(x + s * 0.2, y - s * 0.48)
    ctx.lineTo(x + s * 0.2, y - s * 0.22)
  } else if (type === 'school') {
    ctx.moveTo(x - s * 0.55, y - s * 0.12)
    ctx.lineTo(x, y - s * 0.4)
    ctx.lineTo(x + s * 0.55, y - s * 0.12)
    ctx.lineTo(x, y + s * 0.16)
    ctx.closePath()
    ctx.moveTo(x - s * 0.3, y + s * 0.02)
    ctx.lineTo(x - s * 0.3, y + s * 0.3)
    ctx.quadraticCurveTo(x, y + s * 0.5, x + s * 0.3, y + s * 0.3)
    ctx.lineTo(x + s * 0.3, y + s * 0.02)
  } else if (type === 'home') {
    ctx.moveTo(x - s * 0.5, y)
    ctx.lineTo(x, y - s * 0.45)
    ctx.lineTo(x + s * 0.5, y)
    ctx.moveTo(x - s * 0.34, y - s * 0.12)
    ctx.lineTo(x - s * 0.34, y + s * 0.42)
    ctx.lineTo(x + s * 0.34, y + s * 0.42)
    ctx.lineTo(x + s * 0.34, y - s * 0.12)
  } else {
    ctx.arc(x - s * 0.2, y - s * 0.15, s * 0.17, 0, Math.PI * 2)
    ctx.moveTo(x + s * 0.42, y - s * 0.15)
    ctx.arc(x + s * 0.25, y - s * 0.15, s * 0.17, 0, Math.PI * 2)
    ctx.moveTo(x - s * 0.5, y + s * 0.42)
    ctx.quadraticCurveTo(x - s * 0.2, y, x + s * 0.1, y + s * 0.42)
    ctx.moveTo(x - s * 0.05, y + s * 0.42)
    ctx.quadraticCurveTo(x + s * 0.25, y, x + s * 0.55, y + s * 0.42)
  }
  ctx.stroke()
  ctx.restore()
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
}

export function makePainters(st: PaintState) {
  const now = () => performance.now()

  const byGravity = () => st.colorMode === 'gravity' || st.colorMode === 'both'
  const sizeBy = (): SizeBy => (byGravity() ? 'gravity' : 'closeness')
  const colorOf = (n: GNode): Rgb => {
    if (n.kind === 'you') return GOLD
    if (n.faint) return FAINT
    if (st.colorMode === 'sector' && n.sector) return hexRgb(SECTOR_STYLE[n.sector].color)
    if (byGravity()) return n.gravity != null ? gravityRgb(n.gravity) : UNRATED
    return valueRgb(n.value)
  }
  /** 0–1 brightness driver for glow, matching what the star's size shows. */
  const levelOf = (n: GNode) => (n.kind === 'you' ? 1 : clamp((byGravity() ? (n.gravity ?? Math.max(2.5, n.value * 0.6)) : n.value) / 10))
  const chain = () => (st.reach ? (st.reach.chains[st.reach.route] ?? []) : [])
  const elapsed = () => (st.reach ? now() - st.reach.start : 0)
  const hopProgress = (hop: number) => clamp((elapsed() - hop * HOP_MS) / HOP_MS)
  const alphaOf = (n: GNode) => {
    if (st.focus && !st.reach) {
      if (!st.focus.has(n.id)) return n.kind === 'other' ? 0.35 : 0.16
      return n.depth ? Math.max(0.55, 1 - (n.depth - 2) * 0.18) : 1
    }
    if (st.reach) {
      const idx = chain().indexOf(n.id)
      if (idx < 0) return n.kind === 'other' || n.kind === 'entity' ? 0 : 0.13
      if (idx <= 1) return 1
      // People beyond your map appear as the light reaches them.
      return clamp((elapsed() - (idx - 0.25) * HOP_MS) / (0.35 * HOP_MS)) * (n.kind === 'entity' ? 1 : Math.max(0.62, 1 - (idx - 2) * 0.12))
    }
    if (n.kind === 'other' || n.kind === 'entity') return 0
    return n.kind !== 'you' && n.value < st.minValue ? 0.12 : 1
  }

  function paintNode(n: GNode, ctx: CanvasRenderingContext2D, k: number, opts: { tile?: boolean } = {}) {
    const x = n.x ?? 0
    const y = n.y ?? 0
    const r = radiusOf(n, sizeBy())
    const c = colorOf(n)
    const t = now()
    const vNorm = levelOf(n)
    const alpha = alphaOf(n)
    if (alpha <= 0.01) return
    ctx.save()
    ctx.globalAlpha = alpha
    if (n.kind === 'entity') {
      glow(ctx, x, y, 60, [235, 242, 255], 0.55)
      poly(ctx, x, y, r * 1.15, 4, 0)
      ctx.fillStyle = '#0b1120'
      ctx.fill()
      ctx.lineWidth = 1.8
      ctx.strokeStyle = 'rgba(240,246,255,1)'
      ctx.stroke()
      poly(ctx, x, y, r * 0.55, 4, 0)
      ctx.fillStyle = 'rgba(240,246,255,.9)'
      ctx.fill()
    } else if (n.kind === 'other') {
      const oc: Rgb = [214, 224, 244]
      glow(ctx, x, y, r * 3, oc, 0.35)
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fillStyle = '#0b1120'
      ctx.fill()
      ctx.lineWidth = 1.3
      ctx.strokeStyle = rgba(oc, 0.95)
      ctx.stroke()
      ctx.fillStyle = rgba(oc, 0.95)
      ctx.font = `700 ${r * 0.62}px ${MONO}`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(initials(n.name), x, y + 0.3)
    } else if (n.kind === 'you') {
      glow(ctx, x, y, 70, GOLD, 0.55 + 0.1 * Math.sin(t / 900))
      poly(ctx, x, y, r, 8, Math.PI / 8)
      ctx.fillStyle = '#120d04'
      ctx.fill()
      ctx.lineWidth = 2
      ctx.strokeStyle = rgba(GOLD, 1)
      ctx.stroke()
      poly(ctx, x, y, r - 4.5, 8, Math.PI / 8)
      ctx.lineWidth = 0.9
      ctx.strokeStyle = rgba(GOLD, 0.6)
      ctx.stroke()
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(t / 9000)
      ctx.setLineDash([2, 5])
      ctx.beginPath()
      ctx.arc(0, 0, r + 8, 0, Math.PI * 2)
      ctx.strokeStyle = rgba(GOLD, 0.45)
      ctx.lineWidth = 1
      ctx.stroke()
      ctx.restore()
      ctx.fillStyle = rgba(LIT, 1)
      ctx.font = `700 10.5px ${MONO}`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('YOU', x, y + 0.5)
      if (!opts.tile) {
        // Your star lights up as your profile fills in.
        const rr = r + 15
        const lit = clamp(st.profileScore / 100)
        ctx.lineCap = 'round'
        ctx.beginPath()
        ctx.arc(x, y, rr, 0, Math.PI * 2)
        ctx.lineWidth = 3
        ctx.strokeStyle = 'rgba(140,165,220,0.14)'
        ctx.stroke()
        if (lit > 0) {
          ctx.beginPath()
          ctx.arc(x, y, rr, -Math.PI / 2, -Math.PI / 2 + lit * Math.PI * 2)
          ctx.lineWidth = 3
          ctx.strokeStyle = rgba(GOLD, 0.95)
          ctx.shadowColor = rgba(GOLD, 0.8)
          ctx.shadowBlur = 8
          ctx.stroke()
          ctx.shadowBlur = 0
        }
        ctx.lineCap = 'butt'
      }
    } else if (n.kind === 'place') {
      glow(ctx, x, y, r * 3.4, c, 0.25 + 0.45 * vNorm)
      poly(ctx, x, y, r, 6, Math.PI / 6)
      ctx.fillStyle = '#0b1120'
      ctx.fill()
      ctx.lineWidth = 1.5
      ctx.strokeStyle = rgba(c, 1)
      ctx.stroke()
      const type = n.stored?.node.kind === 'place' ? n.stored.node.type : undefined
      glyph(ctx, glyphFor(type), x, y, r * 0.95, rgba(c, 1))
    } else if (n.faint) {
      ctx.setLineDash([2, 2])
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.lineWidth = 1.1
      ctx.strokeStyle = rgba(FAINT, 1)
      ctx.stroke()
      ctx.setLineDash([])
    } else if (n.tela) {
      glow(ctx, x, y, r * (2.4 + 2.4 * vNorm), c, 0.25 + 0.6 * vNorm)
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fillStyle = '#0b1120'
      ctx.fill()
      ctx.lineWidth = 1.6
      ctx.strokeStyle = rgba(c, 1)
      ctx.stroke()
      if (n.value >= 8) {
        ctx.beginPath()
        ctx.arc(x, y, r + 2.6, 0, Math.PI * 2)
        ctx.lineWidth = 0.7
        ctx.strokeStyle = rgba(c, 0.45)
        ctx.stroke()
      }
      ctx.fillStyle = rgba(c, 1)
      ctx.font = `700 ${r * 0.78}px ${MONO}`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(initials(n.name), x, y + 0.4)
    } else {
      // Not on Tela: a solid, glowing orb (your own contact), lit from the top-left.
      const level = vNorm * 10
      const cc = !byGravity() && n.value < 3 ? (QUIET.map((q, i) => Math.round(q * 0.3 + c[i]! * 0.7)) as unknown as Rgb) : c
      const hi = cc.map((v) => Math.round(v + (255 - v) * 0.55)) as unknown as Rgb
      glow(ctx, x, y, r * (3 + 3.2 * vNorm), cc, 0.38 + 0.55 * vNorm)
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      const orb = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r)
      orb.addColorStop(0, rgba(hi, 1))
      orb.addColorStop(1, rgba(cc, 1))
      ctx.fillStyle = orb
      ctx.fill()
      ctx.lineWidth = 0.8
      ctx.strokeStyle = 'rgba(255,255,255,.35)'
      ctx.stroke()
      if (!opts.tile && r * k >= 9) {
        // Zoomed in: their initials, like a contact card.
        ctx.fillStyle = 'rgba(11,17,32,.82)'
        ctx.font = `700 ${r * 0.8}px ${MONO}`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(initials(n.name), x, y + 0.4)
      } else if (level >= 8 && !(byGravity() && n.gravity == null)) {
        ctx.beginPath()
        ctx.arc(x, y, r * 0.42, 0, Math.PI * 2)
        ctx.fillStyle = 'rgba(255,255,255,.9)'
        ctx.fill()
      }
      if (byGravity() && n.gravity == null && !opts.tile) {
        // Not rated yet: a faint dashed halo invites you to rate it.
        ctx.setLineDash([1.5, 2.5])
        ctx.beginPath()
        ctx.arc(x, y, r + 3, 0, Math.PI * 2)
        ctx.lineWidth = 0.8
        ctx.strokeStyle = rgba(UNRATED, 0.8)
        ctx.stroke()
        ctx.setLineDash([])
      }
    }

    if (n.rel) {
      // Romance: a ring spread from pink to violet (pinker for a partner, more violet for an ex).
      const pink: Rgb = [255, 111, 181]
      const violet: Rgb = [143, 107, 255]
      const tilt = n.rel === 'partner' || n.rel === 'pending' ? 0 : n.rel === 'mutual' ? 0.25 : n.rel === 'crush' ? 0.5 : 0.85
      const g = ctx.createConicGradient(t / 2400, x, y)
      g.addColorStop(0, rgba(pink, 1 - tilt * 0.6))
      g.addColorStop(0.5, rgba(violet, 0.75 + tilt * 0.25))
      g.addColorStop(1, rgba(pink, 1 - tilt * 0.6))
      ctx.beginPath()
      ctx.arc(x, y, r + 4, 0, Math.PI * 2)
      ctx.lineWidth = n.rel === 'ex' ? 1.2 : 2
      ctx.strokeStyle = g
      ctx.stroke()
      if (n.rel === 'partner' || n.rel === 'mutual') {
        // Filled heart when you're each other's partner; an empty one for a mutual crush.
        // Bottom-right, clear of the news dot (top-right) and the on-Tela "+" (top-left).
        const hx = x + r * 0.85
        const hy = y + r * 0.85
        const hs = 4.2
        ctx.beginPath()
        ctx.moveTo(hx, hy + hs * 0.9)
        ctx.bezierCurveTo(hx - hs * 1.6, hy - hs * 0.2, hx - hs * 0.8, hy - hs * 1.5, hx, hy - hs * 0.6)
        ctx.bezierCurveTo(hx + hs * 0.8, hy - hs * 1.5, hx + hs * 1.6, hy - hs * 0.2, hx, hy + hs * 0.9)
        ctx.closePath()
        if (n.rel === 'partner') {
          ctx.fillStyle = rgba(pink, 1)
          ctx.fill()
        } else {
          ctx.fillStyle = '#0b1120'
          ctx.fill()
          ctx.lineWidth = 1.3
          ctx.strokeStyle = rgba(pink, 1)
          ctx.stroke()
        }
      }
    }

    if (n.suggested) {
      // On Tela, not connected yet: a slowly turning gold ring and a "+" badge.
      ctx.save()
      ctx.setLineDash([4, 3])
      ctx.lineDashOffset = -t / 90
      ctx.beginPath()
      ctx.arc(x, y, r + 5, 0, Math.PI * 2)
      ctx.lineWidth = 1.4
      ctx.strokeStyle = rgba(GOLD, 0.6 + 0.3 * Math.sin(t / 400))
      ctx.stroke()
      ctx.restore()
      const bx = x - r * 0.8
      const by = y - r * 0.8
      ctx.beginPath()
      ctx.arc(bx, by, 4.6, 0, Math.PI * 2)
      ctx.fillStyle = rgba(GOLD, 1)
      ctx.fill()
      ctx.strokeStyle = '#0b1120'
      ctx.lineWidth = 1.4
      ctx.beginPath()
      ctx.moveTo(bx - 2.4, by)
      ctx.lineTo(bx + 2.4, by)
      ctx.moveTo(bx, by - 2.4)
      ctx.lineTo(bx, by + 2.4)
      ctx.stroke()
    }

    if (n.newsUnread) {
      const p = (t % 1800) / 1800
      ctx.beginPath()
      ctx.arc(x, y, r + 3 + p * 14, 0, Math.PI * 2)
      ctx.lineWidth = 1.2
      ctx.strokeStyle = rgba(CORAL, 0.55 * (1 - p))
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(x + r * 0.78, y - r * 0.78, 3.4, 0, Math.PI * 2)
      ctx.fillStyle = rgba(CORAL, 1)
      ctx.fill()
    }

    if (!opts.tile && (n.id === st.selectedId || n.id === st.hoverId)) {
      ctx.beginPath()
      ctx.arc(x, y, r + (n.kind === 'you' ? 12 : 5.5), 0, Math.PI * 2)
      ctx.lineWidth = 1.2 / Math.sqrt(k)
      ctx.strokeStyle = 'rgba(255,255,255,.85)'
      ctx.stroke()
    }

    const onRoute = !!st.reach && chain().includes(n.id)
    const show =
      !opts.tile &&
      n.kind !== 'you' &&
      (onRoute ||
        n.kind === 'other' ||
        n.kind === 'entity' ||
        (!st.reach && (k > (st.small ? 1.1 : 1.5) || labelByDefault(n, st.small, st.dense))) ||
        n.id === st.hoverId ||
        n.id === st.selectedId)
    if (show) {
      const fs = (st.small ? 10 : 11) / k
      ctx.font = `600 ${fs}px ${SANS}`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'top'
      ctx.fillStyle = n.faint
        ? 'rgba(140,150,175,.9)'
        : n.value >= 6 || n.tela || n.kind !== 'person'
          ? 'rgba(226,231,242,.95)'
          : 'rgba(198,206,224,.95)'
      ctx.fillText(n.label, x, y + r + (n.kind === 'entity' ? 6 : 3.5) + 1 / k)
      if (n.kind === 'entity') {
        ctx.font = `700 ${8 / k}px ${MONO}`
        ctx.fillStyle = 'rgba(200,212,236,.85)'
        ctx.fillText('PUBLIC FIGURE', x, y + r + 6 + fs * 1.35)
      }
    }
    ctx.restore()
  }

  function paintRoute(l: GLink, ctx: CanvasRenderingContext2D, k: number) {
    if (!st.reach || l.route !== st.reach.route || l.hop == null) return
    const s = l.source
    const t = l.target
    if (typeof s !== 'object' || typeof t !== 'object') return
    const p = hopProgress(l.hop)
    if (p <= 0) return
    const sx = s.x ?? 0
    const sy = s.y ?? 0
    const tx = t.x ?? 0
    const ty = t.y ?? 0
    const x2 = sx + (tx - sx) * p
    const y2 = sy + (ty - sy) * p
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    ctx.lineCap = 'round'
    ctx.strokeStyle = 'rgba(255,190,80,0.16)'
    ctx.lineWidth = 9 / Math.sqrt(k)
    ctx.beginPath()
    ctx.moveTo(sx, sy)
    ctx.lineTo(x2, y2)
    ctx.stroke()
    ctx.strokeStyle = 'rgba(255,226,150,0.95)'
    ctx.lineWidth = 2 / Math.sqrt(k)
    ctx.beginPath()
    ctx.moveTo(sx, sy)
    ctx.lineTo(x2, y2)
    ctx.stroke()
    const tm = now()
    if (p < 1) glow(ctx, x2, y2, 22, [255, 232, 170], 1)
    else
      for (let i = 0; i < 2; i++) {
        const q = (tm / 1500 + i / 2 + l.hop * 0.17) % 1
        glow(ctx, sx + (tx - sx) * q, sy + (ty - sy) * q, 11, [255, 236, 180], 0.95)
      }
    ctx.restore()
    if (p >= 1) {
      const mx = (sx + tx) / 2
      const my = (sy + ty) / 2
      const mine = l.yours != null
      const text = mine ? `YOU · ${l.yours}` : (l.band ?? '').toUpperCase()
      const col = mine ? GOLD : (BAND_RGB[l.band ?? ''] ?? GOLD)
      const fs = 8.5 / k
      ctx.save()
      ctx.font = `700 ${fs}px ${MONO}`
      const w = ctx.measureText(text).width + 10 / k
      const h = fs + 7 / k
      ctx.beginPath()
      ctx.roundRect(mx - w / 2, my - h / 2, w, h, 4 / k)
      ctx.fillStyle = mine ? rgba(GOLD, 0.95) : 'rgba(9,13,24,.92)'
      ctx.fill()
      ctx.lineWidth = 1 / k
      ctx.strokeStyle = rgba(col, 0.7)
      ctx.stroke()
      ctx.fillStyle = mine ? '#1a1205' : rgba(col, 1)
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(text, mx, my + 0.4 / k)
      ctx.restore()
    }
  }

  function paintLink(l: GLink, ctx: CanvasRenderingContext2D, k: number) {
    if (l.kind === 'route') return paintRoute(l, ctx, k)
    const s = l.source
    const t = l.target
    if (typeof s !== 'object' || typeof t !== 'object') return
    if (l.kind === 'expand') {
      const inFocus = !st.focus || (st.focus.has(s.id) && st.focus.has(t.id))
      ctx.save()
      ctx.globalAlpha = st.reach ? 0 : inFocus ? 0.7 : 0.2
      ctx.strokeStyle = rgba(BAND_RGB[l.band ?? 'fair'] ?? FAINT, 1)
      ctx.lineWidth = (l.band === 'strong' ? 1.8 : l.band === 'good' ? 1.4 : 1) / Math.max(0.7, k * 0.8)
      if (l.band === 'weak') ctx.setLineDash([3, 3])
      ctx.beginPath()
      ctx.moveTo(s.x ?? 0, s.y ?? 0)
      ctx.lineTo(t.x ?? 0, t.y ?? 0)
      ctx.stroke()
      ctx.restore()
      return
    }
    let a: number
    let w: number
    let c: Rgb
    if (l.kind === 'you' && st.colorMode === 'both') {
      // Both: your line to them carries closeness (warm gold, thicker when closer).
      a = 0.22 + 0.55 * clamp(t.value / 10)
      w = 0.6 + t.value * 0.16
      c = valueRgb(t.value)
    } else if (l.kind === 'you') {
      a = 0.1 + 0.32 * clamp(t.value / 10)
      w = 0.9
      c = hexRgb(SECTOR_STYLE[l.sector ?? 'friends'].color)
    } else if (l.kind === 'place') {
      a = 0.45
      w = 1.15
      c = hexRgb(SECTOR_STYLE[l.sector ?? 'community'].color)
    } else {
      a = 0.5
      w = 1
      c = FAINT
    }
    if (t.value < st.minValue) a *= 0.2
    if (st.reach) a *= 0.12
    if (st.focus && !(st.focus.has(s.id) && st.focus.has(t.id))) a *= 0.2
    ctx.save()
    ctx.globalAlpha = a
    ctx.strokeStyle = rgba(c, 1)
    ctx.lineWidth = w / Math.max(0.7, k * 0.8)
    if (l.kind === 'faint') ctx.setLineDash([3, 3])
    ctx.beginPath()
    ctx.moveTo(s.x ?? 0, s.y ?? 0)
    ctx.lineTo(t.x ?? 0, t.y ?? 0)
    ctx.stroke()
    ctx.restore()
  }

  function paintBackdrop(ctx: CanvasRenderingContext2D, k: number) {
    ctx.save()
    if (st.reach) ctx.globalAlpha = 0.45
    const outer = SKY()
    for (const key of Object.keys(SECTOR_STYLE) as Sector[]) {
      const d = SECTOR_STYLE[key]
      const c = hexRgb(d.color)
      const a0 = deg(d.angle - 44)
      const a1 = deg(d.angle + 44)
      // Spotlit sector glows a little more; the others fade back.
      const boost = st.sectorFocus ? (st.sectorFocus === key ? 1.9 : 0.35) : 1
      const grd = ctx.createRadialGradient(0, 0, ringR(9), 0, 0, outer)
      grd.addColorStop(0, rgba(c, 0))
      grd.addColorStop(0.55, rgba(c, 0.035 * boost))
      grd.addColorStop(1, rgba(c, 0.075 * boost))
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.arc(0, 0, outer, a0, a1)
      ctx.closePath()
      ctx.fillStyle = grd
      ctx.fill()
      ctx.beginPath()
      ctx.arc(0, 0, outer, a0 + 0.02, a1 - 0.02)
      ctx.lineWidth = (st.sectorFocus === key ? 3.2 : 2.2) / k
      ctx.strokeStyle = rgba(c, 0.5 * Math.min(1.6, boost))
      ctx.stroke()
    }
    for (const v of [10, 8, 6, 4, 2]) {
      ctx.beginPath()
      ctx.arc(0, 0, ringR(v), 0, Math.PI * 2)
      ctx.lineWidth = 1 / k
      ctx.setLineDash(v % 4 === 2 ? [] : [3 / k, 5 / k])
      ctx.strokeStyle = 'rgba(140,165,220,0.13)'
      ctx.stroke()
    }
    ctx.setLineDash([])
    for (let i = 0; i < 360; i += 3) {
      const a = deg(i)
      const long = i % 15 === 0
      const r1 = outer + 4
      const r2 = outer + (long ? 12 : 7)
      ctx.beginPath()
      ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1)
      ctx.lineTo(Math.cos(a) * r2, Math.sin(a) * r2)
      ctx.lineWidth = 1 / k
      ctx.strokeStyle = `rgba(140,165,220,${long ? 0.3 : 0.14})`
      ctx.stroke()
    }
    for (const b of [-90, 0, 90, 180]) {
      const a = deg(b)
      ctx.beginPath()
      ctx.moveTo(Math.cos(a) * ringR(9.5), Math.sin(a) * ringR(9.5))
      ctx.lineTo(Math.cos(a) * outer, Math.sin(a) * outer)
      ctx.lineWidth = 1 / k
      ctx.strokeStyle = 'rgba(140,165,220,0.1)'
      ctx.stroke()
    }
    ctx.font = `600 ${9 / k}px ${MONO}`
    ctx.fillStyle = 'rgba(150,170,210,0.55)'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    for (const v of [10, 8, 6, 4, 2]) ctx.fillText(String(v), 5 / k, -ringR(v) - 6 / k)
    for (const key of Object.keys(SECTOR_STYLE) as Sector[]) {
      const d = SECTOR_STYLE[key]
      const c = hexRgb(d.color)
      const a = deg(d.angle)
      const rr = st.small ? ringR(2.6) : outer + 46
      const x = Math.cos(a) * rr
      const y = Math.sin(a) * rr
      const stats = st.sectorCounts[key]
      ctx.save()
      if (st.sectorFocus && st.sectorFocus !== key) ctx.globalAlpha *= 0.35
      ctx.textAlign = 'center'
      ctx.font = `800 ${(st.small ? 10 : 13) / k}px ${MONO}`
      ctx.fillStyle = rgba(c, 0.95)
      if ('letterSpacing' in ctx) ctx.letterSpacing = `${3 / k}px`
      ctx.fillText(d.label, x, y)
      if ('letterSpacing' in ctx) ctx.letterSpacing = '0px'
      ctx.font = `600 ${(st.small ? 8 : 9.5) / k}px ${MONO}`
      ctx.fillStyle = 'rgba(167,177,200,.8)'
      const g = stats.gN ? stats.gAvg.toFixed(1) : '–'
      const line = !stats.n
        ? 'EMPTY'
        : st.colorMode === 'gravity'
          ? `${stats.n} · AVG GRAVITY ${g}`
          : st.colorMode === 'both'
            ? `${stats.n} · CLOSE ${stats.avg.toFixed(1)} · GRAVITY ${g}`
            : `${stats.n} · AVG ${stats.avg.toFixed(1)}`
      ctx.fillText(line, x, y + 15 / k)
      ctx.restore()
    }
    ctx.restore()
  }

  /** Hover area for links: only the lit hops of the active Reach route. */
  function linkPointer(l: GLink, color: string, ctx: CanvasRenderingContext2D, k: number) {
    if (l.kind !== 'route' || !st.reach || l.route !== st.reach.route || l.hop == null || hopProgress(l.hop) < 1) return
    const s = l.source
    const t = l.target
    if (typeof s !== 'object' || typeof t !== 'object') return
    ctx.strokeStyle = color
    ctx.lineWidth = 20 / k // generous hover target (~20 px on screen)
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(s.x ?? 0, s.y ?? 0)
    ctx.lineTo(t.x ?? 0, t.y ?? 0)
    ctx.stroke()
  }

  function pointer(n: GNode, color: string, ctx: CanvasRenderingContext2D) {
    if (alphaOf(n) < 0.3) return
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(n.x ?? 0, n.y ?? 0, radiusOf(n, sizeBy()) + 4, 0, Math.PI * 2)
    ctx.fill()
  }

  return { paintNode, paintLink, paintBackdrop, pointer, linkPointer, colorOf }
}

/** Star field background, drawn once per size. */
export function paintStars(canvas: HTMLCanvasElement, density = 2600) {
  const dpr = window.devicePixelRatio || 1
  const w = canvas.clientWidth
  const h = canvas.clientHeight
  canvas.width = w * dpr
  canvas.height = h * dpr
  const g = canvas.getContext('2d')
  if (!g) return
  g.scale(dpr, dpr)
  g.clearRect(0, 0, w, h)
  let seed = 7
  const rnd = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const count = Math.round((w * h) / density)
  for (let i = 0; i < count; i++) {
    const x = rnd() * w
    const y = rnd() * h
    const s = rnd() ** 3 * 1.4 + 0.25
    const a = 0.15 + rnd() * 0.55
    g.fillStyle = rnd() > 0.85 ? `rgba(255,226,180,${a})` : `rgba(200,215,255,${a})`
    g.beginPath()
    g.arc(x, y, s, 0, Math.PI * 2)
    g.fill()
    if (s > 1.2) {
      g.fillStyle = `rgba(190,210,255,${a * 0.12})`
      g.beginPath()
      g.arc(x, y, s * 4, 0, Math.PI * 2)
      g.fill()
    }
  }
}
