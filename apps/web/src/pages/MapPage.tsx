import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { ChevronRight, Crosshair, Hexagon, Lock, Search, UserPlus, X } from 'lucide-react'
import { isPostLive, profileCompleteness, reachUnlock, warmUpCandidates, type ChecklistItem, type UnlockState } from '@tela/core'
import { ReachIdeas } from '../features/reach/ReachIdeas.tsx'
import { useAiInsights } from '../ai/insights.ts'
import { useMyData } from '../data/myData.ts'
import { markNewsRead, setSuggestion, type StoredNews } from '../data/repos/news.ts'
import { deleteNode, type StoredNode } from '../data/repos/nodes.ts'
import { callConnect, callExpand } from '../data/callables.ts'
import { useProfile } from '../data/profiles.ts'
import { onMapCommand, takeMapCommand } from '../lib/mapBus.ts'
import { useDb, useSession } from '../data/session.ts'
import { ActivityPanel } from '../components/ActivityPanel.tsx'
import { DeviceModelCard } from '../components/DeviceModelCard.tsx'
import { relationLabel } from '../features/map/labels.ts'
import { NodeCard, YouCard } from '../features/map/NodeCard.tsx'
import { NodeForm, type NodePrefill } from '../features/map/NodeForm.tsx'
import { OtherCard } from '../features/map/OtherCard.tsx'
import { FindPanel } from '../features/people/FindPanel.tsx'
import { OnTelaNudge } from '../features/people/OnTelaNudge.tsx'
import { CrushMatches } from '../features/people/CrushMatches.tsx'
import { RequestPanel } from '../features/people/RequestPanel.tsx'
import { KeepCard } from '../features/me/YourNews.tsx'
import { acceptSuggestion } from '../features/news/accept.ts'
import { BigNewsList } from '../features/news/Events.tsx'
import { bigNews } from '../features/news/select.ts'
import { Timeline } from '../features/news/Timeline.tsx'
import { GraphView } from '../map/GraphView.tsx'
import { buildGraph, mapAverages, sectorAt, sectorStats, setSpread, spotlight, SPREAD_RANGE, withExpansions, withRoutes, type Expansion, type GNode, type Spot } from '../map/layout.ts'
import type { ColorMode } from '../map/painters.ts'
import { GRAVITY_GRADIENT, SECTOR_STYLE, VALUE_GRADIENT } from '../map/theme.ts'

const MODES: ReadonlyArray<{ id: ColorMode; label: string; title: string }> = [
  { id: 'closeness', label: 'Closeness', title: 'Stars by how close you are' },
  { id: 'gravity', label: 'Gravity', title: 'Stars by how much pull they have' },
  { id: 'both', label: 'Both', title: 'Your line to each star = closeness; the star = gravity' },
  { id: 'sector', label: 'Sector', title: 'Stars by family, friends, work, community' },
]

/** Bottom-left key for the current map mode. Distance from you is always closeness. */
function Legend({ mode }: { mode: ColorMode }) {
  const bar = (g: string) => <span className="inline-block h-1.5 w-28 rounded-full" style={{ background: g }} />
  if (mode === 'sector') {
    return (
      <div className="flex items-center gap-3">
        {Object.values(SECTOR_STYLE).map((s) => (
          <span key={s.label} className="flex items-center gap-1.5">
            <i className="inline-block h-2 w-2 rounded-full" style={{ background: s.color }} /> {s.label}
          </span>
        ))}
        <span>· distance = closeness</span>
      </div>
    )
  }
  return (
    <div className="space-y-1">
      {mode !== 'gravity' && (
        <div className="flex items-center gap-2">
          Closeness {bar(VALUE_GRADIENT)} {mode === 'both' ? 'your line to them' : 'closer & brighter = closer to you'}
        </div>
      )}
      {mode !== 'closeness' && (
        <div className="flex items-center gap-2">
          Gravity {bar(GRAVITY_GRADIENT)} bigger & bluer = more pull · silver = not rated
        </div>
      )}
    </div>
  )
}

type Panel =
  | { mode: 'feed' }
  | { mode: 'node'; id: string }
  | { mode: 'edit'; kind: 'person' | 'place'; id?: string; prefill?: NodePrefill }
  | { mode: 'request'; id: string }
  | { mode: 'find' }

/** My Map: the constellation, HUD overlays and the side panel (feed, node card, add/edit). */
export function MapPage() {
  const nodes = useMyData((s) => s.nodes)
  const nodesReady = useMyData((s) => s.nodesReady)
  const profile = useMyData((s) => s.profile)
  const news = useMyData((s) => s.news)
  const uid = useSession((s) => s.user?.uid)
  const db = useDb()

  // Stars with unread news pulse until you open their News tab.
  const unreadKey = news
    .filter((n) => !n.item.read)
    .map((n) => n.item.nodeId)
    .sort()
    .join('|')
  // Existing stars keep their positions when the data updates (see buildGraph).
  // Spread (busy maps): stretches the rings; remembered on this device.
  const [spread, setSpreadState] = useState(() => Number(window.localStorage.getItem('tela.spread')) || 1)
  const changeSpread = (f: number) => {
    setSpreadState(f)
    window.localStorage.setItem('tela.spread', String(f))
  }
  const graph = useMemo(() => {
    setSpread(spread)
    return buildGraph(nodes, 'main', false, new Set(unreadKey ? unreadKey.split('|') : []))
  }, [nodes, unreadKey, spread])
  const newsByNode = useMemo(() => {
    const m = new Map<string, StoredNews[]>()
    for (const n of news) m.set(n.item.nodeId, [...(m.get(n.item.nodeId) ?? []), n])
    return m
  }, [news])
  const big = bigNews(news)
  const readNews = useCallback((ids: string[]) => {
    if (uid) void markNewsRead(db, uid, ids).catch((e) => console.error('[news] mark read', e))
  }, [db, uid])

  // /?node=<id> opens that star's card (links from News).
  const [params] = useSearchParams()
  // An accepted Inbox request arrives here to be added to your map (router state, not the URL).
  const location = useLocation()
  const navigate = useNavigate()
  const routed = location.state as { addPerson?: NodePrefill; request?: string; connected?: { nodeId: string; name: string }; connectError?: string } | null
  const addPerson = routed?.addPerson
  const [initialCmd] = useState(() => takeMapCommand())
  const [panel, setPanel] = useState<Panel>(() => {
    if (initialCmd?.kind === 'search') return { mode: 'node', id: initialCmd.id }
    if (addPerson) return { mode: 'edit', kind: 'person', prefill: addPerson }
    if (routed?.request) return { mode: 'request', id: routed.request }
    if (routed?.connected) return { mode: 'node', id: routed.connected.nodeId }
    const id = params.get('node')
    return id ? { mode: 'node', id } : { mode: 'feed' }
  })
  useEffect(() => {
    if (routed) void navigate(location.pathname, { replace: true, state: null })
  }, [routed, navigate, location.pathname])

  // After scanning someone's code (Shell): a one-line note on top of the panel.
  const [notice] = useState<string | null>(() =>
    routed?.connected ? `You're connected with ${routed.connected.name}. Use Edit to set how close you are.` : (routed?.connectError ?? null),
  )

  // Opening a request: their profile and the best chain from you to them, lit on your sky.
  const requests = useMyData((s) => s.requests)
  const openRequest = panel.mode === 'request' ? requests.find((r) => r.id === panel.id) : undefined
  const { profile: requester, loadedAt: requesterLoadedAt } = useProfile(openRequest?.req.from)
  const requestRoute = panel.mode === 'request' ? (requester?.route ?? null) : null
  const routed2 = useMemo(() => withRoutes(graph, requestRoute), [graph, requestRoute])
  // The route lights up hop by hop from when it arrives.
  const routeStart = requesterLoadedAt
  const reachPaint = requestRoute && routed2.chains.length ? { route: 0, start: routeStart, chains: routed2.chains } : null

  // Search: your path to them (you, the place they're attached through, them) stays bright.
  const [pathIds, setPathIds] = useState<string[] | null>(() => (initialCmd?.kind === 'search' ? pathTo(nodes, initialCmd.id) : null))

  // Expanding people: You > Linus > Grace. Each step adds that person's connections around their star.
  const [expansions, setExpansions] = useState<Expansion[]>([])
  const expanded = useMemo(() => withExpansions(graph, expansions), [graph, expansions])
  const focusIds = useMemo(
    // The path (you and each opened star) and the latest step's people stay bright.
    () => (expansions.length ? ['you', ...expansions.map((e) => e.parentId), ...expanded.fit] : undefined),
    [expansions, expanded.fit],
  )
  const expand = async (parentId: string, uid: string) => {
    const data = await callExpand({ uid })
    setExpansions((prev) => {
      // Opening someone from an earlier step replaces the steps after it.
      const level = parentId.startsWith('x:') ? prev.findIndex((e) => e.data.connections.some((c) => `x:${c.uid}` === parentId)) + 1 : 0
      return [...prev.slice(0, level), { parentId, uid, data }]
    })
  }
  // Spotlight: double click a sector (or a place) and it, plus everything tied to it, stays lit.
  const [spot, setSpot] = useState<Spot | null>(null)
  const spotIds = useMemo(() => (spot ? spotlight(graph, spot) : null), [graph, spot])
  const spotName = spot ? (spot.kind === 'sector' ? SECTOR_STYLE[spot.sector].label : (nodes.find((x) => x.id === spot.id)?.node.name ?? 'Place')) : ''

  // Esc or a double click on empty sky: out of deep connections (and a lit path, a spotlight or a request preview).
  const leaveDeep = useCallback(() => {
    setExpansions([])
    setPathIds(null)
    setSpot(null)
    setPanel((p) => (p.mode === 'request' ? { mode: 'feed' } : p))
  }, [])
  const deep = expansions.length > 0 || !!pathIds || !!spot || panel.mode === 'request'
  const onSkyDoubleClick = (at: { x: number; y: number }) => {
    if (deep) return leaveDeep()
    const sector = sectorAt(at.x, at.y)
    if (sector) setSpot({ kind: 'sector', sector })
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) leaveDeep()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [leaveDeep])

  const otherOf = (id: string) => {
    for (let i = expansions.length - 1; i >= 0; i--) {
      const ex = expansions[i]!
      const c = ex.data.connections.find((x) => `x:${x.uid}` === id)
      if (c) return { person: c, depth: ex.data.depth + 1, via: ex.data.person.name.split(' ')[0] ?? ex.data.person.name }
    }
    return null
  }
  // Both by default: your line to each star = closeness, the star itself = gravity.
  const [colorMode, setColorMode] = useState<ColorMode>('both')
  const [minValue, setMinValue] = useState(0)
  const [fitKey, setFitKey] = useState(0)

  const people = graph.nodes.filter((n) => n.kind === 'person')
  const litCount = people.filter((n) => n.value >= minValue).length
  const placeCount = graph.nodes.filter((n) => n.kind === 'place').length
  const averages = useMemo(() => mapAverages(graph), [graph])
  const sectorCounts = useMemo(() => sectorStats(graph), [graph])

  const places = nodes.filter((n) => n.node.kind === 'place')
  const insights = useAiInsights((s) => s.on)
  const world = useSession((s) => s.world)
  const profileC = profileCompleteness(profile)
  const reach = reachUnlock(profileC.score, people.length, world === 'demo')
  const noContact = nodes.filter((s) => s.node.kind === 'person' && s.node.contacts.length === 0)
  const warm = warmUpCandidates(nodes)
  const selectedId = panel.mode === 'node' ? panel.id : panel.mode === 'edit' ? (panel.id ?? null) : null
  const selected = selectedId ? expanded.graph.nodes.find((n) => n.id === selectedId) : undefined
  const other = selectedId?.startsWith('x:') ? otherOf(selectedId) : null
  const openNode = (id: string | null) => {
    setPathIds(null)
    setPanel(id ? { mode: 'node', id } : { mode: 'feed' })
  }
  // Double click: a place spotlights everyone tied to it; a person on Tela opens their
  // connections (up to 3 links from you).
  const openDeep = (id: string) => {
    setPanel({ mode: 'node', id })
    if (expanded.graph.nodes.find((x) => x.id === id)?.kind === 'place') {
      setExpansions([])
      setPathIds(null)
      setSpot({ kind: 'place', id })
      return
    }
    setSpot(null)
    if (id.startsWith('x:')) {
      const o = otherOf(id)
      if (o && o.depth < 3) void expand(id, o.person.uid).catch(() => undefined)
      return
    }
    const n = expanded.graph.nodes.find((x) => x.id === id)?.stored?.node
    if (n?.linkStatus === 'confirmed' && n.linkedUid) void expand(id, n.linkedUid).catch(() => undefined)
  }
  const pickFromSearch = useCallback(
    (id: string) => {
      setExpansions([])
      setPanel({ mode: 'node', id })
      setPathIds(pathTo(nodes, id))
    },
    [nodes],
  )
  // The top-bar search while the map is on screen.
  useEffect(() => onMapCommand((c) => c.kind === 'search' && pickFromSearch(c.id)), [pickFromSearch])

  const empty = nodesReady && nodes.length === 0

  return (
    <div className="grid h-full grid-cols-[1fr_384px] max-lg:grid-cols-1 max-lg:grid-rows-[minmax(420px,1fr)_auto]">
      <section className="sky-bg relative min-h-0 overflow-hidden" aria-label="Your map">
        <GraphView
          graph={reachPaint ? routed2.graph : expanded.graph}
          reach={reachPaint}
          fitIds={reachPaint ? routed2.chains[0] : expansions.length ? expanded.fit : (pathIds ?? undefined)}
          focusIds={reachPaint ? undefined : (focusIds ?? pathIds ?? spotIds ?? undefined)}
          sectorFocus={!reachPaint && !focusIds && !pathIds && spot?.kind === 'sector' ? spot.sector : null}
          colorMode={colorMode}
          minValue={minValue}
          selectedId={selectedId}
          sectorCounts={sectorCounts}
          profileScore={profileC.score}
          onSelect={openNode}
          onOpen={openDeep}
          onSkyDoubleClick={onSkyDoubleClick}
          fitKey={fitKey}
          tooltip={(n) => <Tip n={n} />}
        />
        <i className="corner top-2 left-2 border-t border-l" />
        <i className="corner top-2 right-2 border-t border-r" />
        <i className="corner bottom-2 left-2 border-b border-l" />
        <i className="corner right-2 bottom-2 border-r border-b" />

        <div className="pointer-events-none absolute top-4 left-5 z-[5] font-mono text-[10.5px] leading-[1.8] tracking-[0.12em] text-ink-3 uppercase">
          <div className="text-[11.5px] font-bold tracking-[0.22em] text-gold">TELA · MY MAP</div>
          <div>
            <b className="text-ink-2">{people.length}</b> people · <b className="text-ink-2">{placeCount}</b> places
          </div>
          {colorMode !== 'gravity' && (
            <div>
              avg closeness <b className="text-gold">{averages.closeness.toFixed(1)}</b>
            </div>
          )}
          {(colorMode === 'gravity' || colorMode === 'both') && (
            <div>
              avg gravity <b className="text-[#7fd6f7]">{averages.rated ? averages.gravity.toFixed(1) : '–'}</b>
              <span className="text-ink-3"> · {averages.rated}/{averages.people} rated</span>
            </div>
          )}
          <div>
            your star <b className="text-gold">{profileC.score}% lit</b>
          </div>
          {reach.unlocked && !deep && <ReachIdeas />}
        </div>

        {spot && !expansions.length && (
          <div className="absolute top-[118px] left-5 z-[5] flex items-center gap-2 rounded-full border border-line bg-panel/90 py-1 pr-1 pl-3 font-mono text-[10.5px] tracking-[0.1em] text-ink-2 uppercase">
            <span style={{ color: spot.kind === 'sector' ? SECTOR_STYLE[spot.sector].color : undefined }} className={spot.kind === 'place' ? 'text-gold' : ''}>
              {spotName}
            </span>
            <span className="text-ink-3">· {Math.max(0, (spotIds?.length ?? 1) - 1)} lit · Esc to show all</span>
            <button className="rounded-full p-1 text-ink-3 hover:bg-white/10 hover:text-ink" onClick={() => setSpot(null)} aria-label="Show everyone">
              <X size={12} />
            </button>
          </div>
        )}

        {expansions.length > 0 && (
          <div className="absolute top-[118px] left-5 z-[5] flex items-center gap-1 rounded-full border border-line bg-panel/90 py-1 pr-1 pl-3 font-mono text-[10.5px] tracking-[0.1em] text-ink-2 uppercase">
            <span className="text-gold">You</span>
            {expansions.map((e, i) => (
              <span key={e.uid} className="flex items-center gap-1">
                <ChevronRight size={11} className="text-ink-3" />
                <button className="hover:text-ink" onClick={() => setExpansions((prev) => prev.slice(0, i + 1))}>
                  {e.data.person.name.split(' ')[0]}
                </button>
              </span>
            ))}
            <button className="ml-1 rounded-full p-1 text-ink-3 hover:bg-white/10 hover:text-ink" onClick={() => setExpansions([])} aria-label="Close connections">
              <X size={12} />
            </button>
          </div>
        )}

        <div className="absolute top-3 right-4 z-[5] flex flex-col items-end gap-2">
        <div className="flex flex-wrap justify-end gap-2">
          <div className="seg" role="group" aria-label="Map mode">
            {MODES.map((m) => (
              <button key={m.id} aria-pressed={colorMode === m.id} onClick={() => setColorMode(m.id)} title={m.title}>
                {m.label}
              </button>
            ))}
          </div>
          <button className="btn" onClick={() => setPanel({ mode: 'edit', kind: 'person' })}>
            <UserPlus size={13} /> Person
          </button>
          <button className="btn" onClick={() => setPanel({ mode: 'edit', kind: 'place' })}>
            <Hexagon size={13} /> Place
          </button>
          <button className="btn btn-ghost" onClick={() => setFitKey((k) => k + 1)} title="Fit the whole sky">
            <Crosshair size={13} />
          </button>
        </div>
          <button className="btn" onClick={() => setPanel({ mode: 'find' })} title="Find someone on Tela (4 facts)">
            <Search size={13} /> Find on Tela
          </button>
        </div>

        <div className="absolute bottom-4 left-5 z-[5] font-mono text-[10.5px] tracking-[0.12em] text-ink-3 uppercase">
          <Legend mode={colorMode} />
          <label className="mt-1.5 flex items-center gap-2">
            Dim below
            <input type="range" className="value-range w-28" min={0} max={9} step={0.5} value={minValue} onChange={(e) => setMinValue(Number(e.target.value))} aria-label="Dim stars below this value" />
            <b className="text-ink-2">{minValue ? minValue.toFixed(1) : 'off'}</b>
            {minValue > 0 && (
              <span className="text-ink-3">
                · <b className="text-gold">{litCount}</b> of {people.length} lit
              </span>
            )}
          </label>
          <label className="mt-1 flex items-center gap-2" title="Stretch the sky so busy maps get room">
            Spread
            <input
              type="range"
              className="value-range w-28"
              min={SPREAD_RANGE.min}
              max={SPREAD_RANGE.max}
              step={SPREAD_RANGE.step}
              value={spread}
              onChange={(e) => {
                changeSpread(Number(e.target.value))
                setFitKey((k) => k + 1)
              }}
              aria-label="Spread the map"
            />
            <b className="w-6 text-ink-2">{spread.toFixed(2).replace(/0$/, '')}×</b>
          </label>
        </div>

        {empty && panel.mode !== 'edit' && (
          <div className="absolute top-[64%] left-1/2 z-[6] w-[340px] -translate-x-1/2 text-center">
            <div className="card bg-panel/90 p-5">
              <p className="hud-label">Your sky is empty</p>
              <p className="mt-1.5 text-[13px] text-ink-2">Add the people who matter. Each one becomes a star; the closer you are, the brighter it burns.</p>
              <div className="mt-3 flex justify-center gap-2">
                <button className="btn btn-primary" onClick={() => setPanel({ mode: 'edit', kind: 'person' })}>
                  <UserPlus size={13} /> Add the first person
                </button>
                <button className="btn btn-ghost" onClick={() => setPanel({ mode: 'edit', kind: 'place' })}>
                  <Hexagon size={13} /> A place
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      <aside className="panel flex min-h-0 flex-col border-y-0 border-r-0">
        <div className="flex border-b border-line">
          {(['feed', 'node'] as const).map((t) => {
            const active = t === 'feed' ? panel.mode === 'feed' : panel.mode !== 'feed'
            return (
              <button
                key={t}
                className={`flex-1 py-3 font-mono text-[11px] font-semibold tracking-[0.14em] ${active ? 'text-ink shadow-[inset_0_-2px_0_var(--color-gold)]' : 'text-ink-3'}`}
                onClick={() => (t === 'feed' ? setPanel({ mode: 'feed' }) : selectedId ? openNode(selectedId) : openNode('you'))}
              >
                {t === 'feed' ? 'FEED' : panel.mode === 'edit' ? (panel.id ? 'EDIT' : 'ADD') : panel.mode === 'request' ? 'REQUEST' : panel.mode === 'find' ? 'FIND' : 'NODE'}
              </button>
            )
          })}
        </div>
        <div className="min-h-0 flex-1 overflow-auto p-4">
          {notice && <p className="mb-3 rounded-lg border border-device/40 bg-device/[0.06] px-3 py-2 text-[12.5px] text-ink-2">{notice}</p>}
          {panel.mode === 'feed' && (
            <div className="space-y-5">
              <CrushMatches onOpen={openNode} />
              <OnTelaNudge onOpen={openNode} />
              {warm.length > 0 && (
                <section className="rounded-xl border border-[#5fc8f0]/30 bg-[#5fc8f0]/[0.04] p-3 text-[12.5px]">
                  <span className="hud-label">Worth warming up</span>
                  <p className="mt-1 text-ink-2">Lots of pull, not close yet. A catch-up could open doors later.</p>
                  <ul className="mt-2 space-y-1">
                    {warm.map((w) => (
                      <li key={w.item.id}>
                        <button className="flex w-full items-center justify-between gap-2 text-left hover:text-ink" onClick={() => openNode(w.item.id)}>
                          <span className="font-semibold">{w.item.node.name}</span>
                          <span className="font-mono text-[11px] text-ink-3">
                            gravity <b className="text-[#7fd6f7]">{w.gravity.toFixed(1)}</b> · closeness <b className="text-gold">{w.closeness.toFixed(1)}</b>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              <Nudges
                profileScore={profileC.score}
                profileNext={profileC.next}
                people={people.length}
                noContact={noContact}
                reach={reach}
                onOpen={openNode}
                onAddPerson={() => setPanel({ mode: 'edit', kind: 'person' })}
              />
              {(profile?.posts ?? [])
                .filter((p) => !isPostLive(p))
                .map((p) => (
                  <KeepCard key={p.id} post={p} />
                ))}
              {big.some((n) => !n.item.read) && (
                <section>
                  <h2 className="hud-label mb-2">Big news</h2>
                  <BigNewsList items={big.filter((n) => !n.item.read)} onOpen={openNode} />
                </section>
              )}
              <Timeline onOpen={openNode} />
              {insights && (
                <>
                  <DeviceModelCard compact />
                  <ActivityPanel compact />
                </>
              )}
            </div>
          )}
          {panel.mode === 'node' && panel.id === 'you' && <YouCard profile={profile} />}
          {panel.mode === 'node' && other && (
            <OtherCard
              key={selectedId}
              person={other.person}
              depth={other.depth}
              via={other.via}
              band={other.person.band}
              expanded={expansions.some((e) => e.parentId === selectedId)}
              onExpand={() => expand(selectedId!, other.person.uid)}
            />
          )}
          {panel.mode === 'node' && panel.id !== 'you' && !other && selected && (
            <NodeCard
              key={selected.id}
              node={selected}
              all={nodes}
              news={newsByNode.get(selected.id) ?? []}
              onReadNews={readNews}
              onAcceptNews={async (item, text) => {
                if (uid && selected.stored) await acceptSuggestion(db, uid, selected.stored, item.id, item.item, text)
              }}
              onDismissNews={async (item) => {
                if (uid) await setSuggestion(db, uid, item.id, 'dismissed')
              }}
              isWorkplace={!!profile?.workNodeId && profile.workNodeId === selected.id}
              expanded={expansions[0]?.parentId === selected.id}
              onExpand={async () => {
                const u = selected.stored?.node.linkedUid
                if (u) await expand(selected.id, u)
              }}
              onConnect={async () => {
                const r = await callConnect({ nodeId: selected.id })
                return r.status === 'connected' ? `Connected. ${selected.name.split(' ')[0]} is linked to your map now.` : 'Request sent.'
              }}
              onOpen={openNode}
              onEdit={() => setPanel({ mode: 'edit', kind: selected.kind === 'place' ? 'place' : 'person', id: selected.id })}
              onDelete={async () => {
                if (!uid || !selected.stored) return
                const attached = selected.kind === 'place' ? nodes.filter((x) => x.node.kind === 'person' && x.node.placeId === selected.id).map((x) => x.id) : []
                await deleteNode(db, uid, selected.id, attached)
                setPanel({ mode: 'feed' })
              }}
            />
          )}
          {panel.mode === 'node' && panel.id !== 'you' && !selected && !other && <p className="text-[12.5px] text-ink-3">This star is gone.</p>}
          {panel.mode === 'request' &&
            (openRequest ? (
              <RequestPanel
                key={openRequest.id}
                item={openRequest}
                onAdd={(prefill) => setPanel({ mode: 'edit', kind: 'person', prefill })}
                onDone={() => setPanel({ mode: 'feed' })}
              />
            ) : (
              <p className="text-[12.5px] text-ink-3">That request has been answered.</p>
            ))}
          {panel.mode === 'find' && <FindPanel onAdd={(prefill) => setPanel({ mode: 'edit', kind: 'person', prefill })} onCancel={() => setPanel({ mode: 'feed' })} />}
          {panel.mode === 'edit' && (
            <NodeForm
              key={`${panel.kind}:${panel.id ?? 'new'}`}
              kind={panel.kind}
              prefill={panel.prefill}
              existing={panel.id ? nodes.find((n) => n.id === panel.id) : undefined}
              places={places.filter((p) => p.id !== panel.id)}
              onFind={() => setPanel({ mode: 'find' })}
              onSaved={(id, opts) => {
                // Found on Tela: send the connection request now that they're on your map.
                if (panel.prefill?.connect || opts?.connect) void callConnect({ nodeId: id }).catch((e) => console.error('[connect]', e))
                setPanel({ mode: 'node', id })
              }}
              onCancel={() => setPanel(panel.id ? { mode: 'node', id: panel.id } : { mode: 'feed' })}
            />
          )}
        </div>
      </aside>
    </div>
  )
}

/** Your path to someone on your map: you, the place they're attached through (if any), them. */
function pathTo(nodes: readonly StoredNode[], id: string): string[] {
  const s = nodes.find((x) => x.id === id)
  return ['you', ...(s?.node.kind === 'person' && s.node.placeId ? [s.node.placeId] : []), id]
}

/** The Feed's incentives: light your star, chart your people, unlock Reach. */
function Nudges(props: {
  profileScore: number
  profileNext: ChecklistItem | undefined
  people: number
  noContact: StoredNode[]
  reach: UnlockState
  onOpen: (id: string) => void
  onAddPerson: () => void
}) {
  const { profileScore, profileNext, people, noContact, reach, onOpen, onAddPerson } = props
  return (
    <div className="space-y-3">
      {profileNext && (
        <section className="rounded-xl border border-gold/30 bg-gold/[0.04] p-3">
          <div className="flex items-center justify-between">
            <span className="hud-label">Light your star</span>
            <span className="font-mono text-[12px] font-bold text-gold">{profileScore}%</span>
          </div>
          <Meter value={profileScore} />
          <div className="mt-2 flex items-start justify-between gap-2 text-[12.5px]">
            <span className="text-ink-2">
              <b className="text-ink">{profileNext.label}:</b> {profileNext.why}.
            </span>
            <Link to="/me" className="btn btn-sm flex-none">
              Add
            </Link>
          </div>
        </section>
      )}
      {noContact.length > 0 && (
        <section className="rounded-xl border border-line p-3 text-[12.5px]">
          <span className="hud-label">Chart your people</span>
          <p className="mt-1 text-ink-2">
            {noContact.length === 1 ? `${noContact[0]!.node.name} has` : `${noContact.length} people have`} no email or phone yet. That's how Tela connects you when they join.
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {noContact.slice(0, 4).map((s) => (
              <button key={s.id} className="btn btn-ghost btn-sm" onClick={() => onOpen(s.id)}>
                {s.node.name}
              </button>
            ))}
          </div>
        </section>
      )}
      {!reach.unlocked && (
        <section className="rounded-xl border border-line p-3 text-[12.5px]">
          <div className="flex items-center justify-between">
            <span className="hud-label">Unlock Reach</span>
            <Lock size={12} className="text-ink-3" />
          </div>
          <p className="mt-1 text-ink-2">Find the warmest chain of introductions to anyone. Opens at:</p>
          <UnlockRow ok={reach.profile.ok} label={`Your star ${reach.profile.need}% lit`} have={`${reach.profile.have}%`} />
          <UnlockRow ok={reach.people.ok} label={`${reach.people.need} people on your map`} have={`${people}`} />
          {!reach.people.ok && (
            <button className="btn btn-sm mt-2" onClick={onAddPerson}>
              Add a person
            </button>
          )}
        </section>
      )}
    </div>
  )
}

function Meter({ value }: { value: number }) {
  return (
    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-line">
      <div className="h-full rounded-full bg-gold shadow-[0_0_8px_rgba(255,196,90,.5)]" style={{ width: `${Math.min(100, value)}%` }} />
    </div>
  )
}

function UnlockRow({ ok, label, have }: { ok: boolean; label: string; have: string }) {
  return (
    <div className="mt-1.5 flex items-center justify-between">
      <span className={ok ? 'text-ink' : 'text-ink-2'}>
        {ok ? '✓ ' : '○ '}
        {label}
      </span>
      <span className={`font-mono text-[11px] ${ok ? 'text-gold' : 'text-ink-3'}`}>{have}</span>
    </div>
  )
}

function Tip({ n }: { n: GNode }) {
  if (n.kind === 'you') return <div className="font-semibold">You</div>
  if (n.kind === 'other') {
    return (
      <div>
        <div className="font-semibold">
          {n.name} <span className="member ml-1">ON TELA</span>
        </div>
        <div className="font-mono text-[10.5px] tracking-[0.08em] text-ink-3 uppercase">{n.depth === 2 ? '2nd' : '3rd'} degree · click for their card</div>
      </div>
    )
  }
  return (
    <div>
      <div className="font-semibold">
        {n.name} {n.tela && <span className="member ml-1">ON TELA</span>}
        {n.suggested && <span className="ml-1 rounded bg-gold px-1 font-mono text-[9px] font-bold text-night">ON TELA · CONNECT</span>}
      </div>
      <div className="font-mono text-[10.5px] tracking-[0.08em] text-ink-3 uppercase">
        {n.stored ? relationLabel(n.stored) : ''} · closeness {n.value}
        {n.gravity != null ? ` · gravity ${n.gravity}` : ''}
      </div>
    </div>
  )
}
