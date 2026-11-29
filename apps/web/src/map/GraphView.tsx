import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import ForceGraph2D, { type ForceGraphMethods } from 'react-force-graph-2d'
import type { Sector } from '@tela/core'
import { boxCollide, ringForce, skyZoom, type GLink, type GNode, type Graph, type SectorStat } from './layout.ts'
import { makePainters, paintStars, type ColorMode, type PaintState } from './painters.ts'

export interface GraphViewProps {
  graph: Graph
  colorMode: ColorMode
  minValue: number
  selectedId: string | null
  sectorCounts: Record<Sector, SectorStat>
  /** Your profile completeness (0–100), lit around your star. */
  profileScore?: number
  /** Reach overlay (route lighting). */
  reach?: PaintState['reach']
  /** Frame these node ids (e.g. the active route) instead of the whole sky. */
  fitIds?: string[] | undefined
  /** Keep these stars bright and dim the rest (expanding someone's connections). */
  focusIds?: string[] | undefined
  onSelect: (id: string | null) => void
  /** Double click on a star. */
  onOpen?: (id: string) => void
  /** Double click on empty sky, with the point in graph coordinates (which sector it's in). */
  onSkyDoubleClick?: (at: { x: number; y: number }) => void
  /** Spotlit sector (its wedge stays bright). */
  sectorFocus?: Sector | null
  /** Change it to re-frame the sky (the "Fit" button). */
  fitKey?: number
  small?: boolean
  tooltip?: (node: GNode) => ReactNode
  /** Hover card for a link (Reach hops). */
  linkTooltip?: (link: GLink) => ReactNode
}

/**
 * The map renderer (react-force-graph-2d behind our own interface). Everything
 * Tela-specific lives in layout.ts (rings, sectors, forces) and painters.ts (the look).
 */
export function GraphView({
  graph,
  colorMode,
  minValue,
  selectedId,
  sectorCounts,
  profileScore = 0,
  reach = null,
  fitIds,
  focusIds,
  onSelect,
  onOpen,
  onSkyDoubleClick,
  sectorFocus = null,
  fitKey = 0,
  small = false,
  tooltip,
  linkTooltip,
}: GraphViewProps) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const starsRef = useRef<HTMLCanvasElement>(null)
  const tipRef = useRef<HTMLDivElement>(null)
  const fgRef = useRef<ForceGraphMethods<GNode, GLink> | undefined>(undefined)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [hover, setHover] = useState<GNode | null>(null)
  const [hoverLink, setHoverLink] = useState<GLink | null>(null)
  const lastClick = useRef<{ id: string | null; t: number } | null>(null)

  // Mutable paint state, read by the painters every frame (no React re-render needed).
  // Only effects and canvas/event callbacks touch these refs.
  const paintRef = useRef<PaintState>({
    colorMode,
    hoverId: null,
    selectedId,
    small,
    dense: false,
    minValue,
    sectorCounts,
    profileScore,
    reach,
  })
  useLayoutEffect(() => {
    Object.assign(paintRef.current, {
      colorMode,
      selectedId,
      small,
      minValue,
      sectorCounts,
      profileScore,
      reach,
      focus: focusIds?.length ? new Set(focusIds) : null,
      sectorFocus,
      dense: graph.nodes.length > 29,
    })
  })
  const paintersRef = useRef<ReturnType<typeof makePainters> | null>(null)
  const P = () => (paintersRef.current ??= makePainters(paintRef.current))

  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const ro = new ResizeObserver(() => {
      setSize({ w: el.clientWidth, h: el.clientHeight })
      if (starsRef.current) paintStars(starsRef.current)
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const ready = size.w > 0 && size.h > 0

  // Our forces replace the defaults: rings for value, sectors for domain, boxes for labels.
  useEffect(() => {
    const fg = fgRef.current
    if (!ready || !fg) return
    fg.d3Force('charge', null)
    fg.d3Force('center', null)
    const link = fg.d3Force('link') as { strength?: (s: number) => unknown } | undefined
    link?.strength?.(0)
    fg.d3Force('ring', ringForce() as never)
    fg.d3Force('collide', boxCollide(small ? 4 : 6) as never)
    fg.d3ReheatSimulation()
  }, [ready, small])

  // Frame the sky on first show, on resize and on request; or frame a route when given ids.
  const fitIdsKey = fitIds?.join('|') ?? ''
  useEffect(() => {
    const fg = fgRef.current
    if (!ready || !fg) return
    if (fitIdsKey) {
      const ids = new Set(fitIdsKey.split('|'))
      // Wait a frame so newly added route nodes are in the engine.
      const t = setTimeout(() => fg.zoomToFit(900, 110, (n) => ids.has(n.id)), 60)
      return () => clearTimeout(t)
    }
    const k = skyZoom(size.w, size.h, small)
    fg.centerAt(0, small ? (size.h * 0.2) / k : 0, fitKey ? 600 : 0)
    fg.zoom(k, fitKey ? 600 : 0)
  }, [ready, size.w, size.h, small, fitKey, fitIdsKey])

  const onMove = (e: MouseEvent) => {
    const tip = tipRef.current
    const wrap = wrapRef.current
    if (!tip || !wrap) return
    const r = wrap.getBoundingClientRect()
    tip.style.left = `${Math.min(e.clientX - r.left + 16, r.width - 270)}px`
    tip.style.top = `${Math.min(e.clientY - r.top + 14, r.height - 110)}px`
  }

  return (
    <div ref={wrapRef} className="absolute inset-0" onMouseMove={onMove}>
      <canvas ref={starsRef} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" />
      {ready && (
        <ForceGraph2D<GNode, GLink>
          ref={fgRef}
          width={size.w}
          height={size.h}
          graphData={graph}
          backgroundColor="rgba(0,0,0,0)"
          nodeId="id"
          nodeCanvasObjectMode={() => 'replace'}
          nodeCanvasObject={(n, ctx, k) => P().paintNode(n, ctx, k)}
          nodePointerAreaPaint={(n, color, ctx) => P().pointer(n, color, ctx)}
          linkCanvasObjectMode={() => 'replace'}
          linkCanvasObject={(l, ctx, k) => P().paintLink(l as GLink, ctx, k)}
          linkPointerAreaPaint={(l, color, ctx, k) => P().linkPointer(l as GLink, color, ctx, k)}
          onLinkHover={(l) => {
            const link = linkTooltip && l ? (l as GLink) : null
            setHoverLink(link)
            if (wrapRef.current && !paintRef.current.hoverId) wrapRef.current.style.cursor = link ? 'help' : 'default'
          }}
          onRenderFramePre={(ctx, k) => P().paintBackdrop(ctx, k)}
          autoPauseRedraw={false}
          warmupTicks={0}
          cooldownTicks={160}
          d3AlphaDecay={0.03}
          d3VelocityDecay={0.38}
          minZoom={0.25}
          maxZoom={6}
          enableNodeDrag={false}
          onNodeHover={(n) => {
            paintRef.current.hoverId = n?.id ?? null
            setHover(n ?? null)
            if (wrapRef.current) wrapRef.current.style.cursor = n ? 'pointer' : 'default'
          }}
          onNodeClick={(n) => {
            // The canvas has no dblclick: two clicks on the same star within 320 ms count as one.
            const now = Date.now()
            const last = lastClick.current
            lastClick.current = { id: n.id, t: now }
            if (last?.id === n.id && now - last.t < 320) onOpen?.(n.id)
            else onSelect(n.id)
          }}
          onBackgroundClick={(e) => {
            const now = Date.now()
            const last = lastClick.current
            lastClick.current = { id: null, t: now }
            if (last && last.id === null && now - last.t < 320) {
              const at = fgRef.current?.screen2GraphCoords(e.offsetX, e.offsetY) ?? { x: 0, y: 0 }
              onSkyDoubleClick?.(at)
            } else onSelect(null)
          }}
        />
      )}
      <div
        ref={tipRef}
        className={`panel pointer-events-none absolute z-10 max-w-[260px] min-w-[180px] rounded-xl px-3 py-2.5 shadow-2xl ${(hover && tooltip) || (hoverLink && linkTooltip) ? '' : 'hidden'}`}
      >
        {hover && tooltip ? tooltip(hover) : hoverLink && linkTooltip ? linkTooltip(hoverLink) : null}
      </div>
    </div>
  )
}
