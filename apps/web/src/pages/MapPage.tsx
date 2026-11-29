import { useMemo, useState } from 'react'
import { Crosshair, Hexagon, UserPlus } from 'lucide-react'
import { SECTORS, type Sector } from '@tela/core'
import { useMyData } from '../data/myData.ts'
import { deleteNode } from '../data/repos/nodes.ts'
import { useDb, useSession } from '../data/session.ts'
import { ActivityPanel } from '../components/ActivityPanel.tsx'
import { DeviceModelCard } from '../components/DeviceModelCard.tsx'
import { relationLabel } from '../features/map/labels.ts'
import { NodeCard, YouCard } from '../features/map/NodeCard.tsx'
import { NodeForm } from '../features/map/NodeForm.tsx'
import { GraphView } from '../map/GraphView.tsx'
import { buildGraph, type GNode } from '../map/layout.ts'
import type { ColorMode } from '../map/painters.ts'
import { VALUE_GRADIENT } from '../map/theme.ts'

type Panel = { mode: 'feed' } | { mode: 'node'; id: string } | { mode: 'edit'; kind: 'person' | 'place'; id?: string }

/** My Map: the constellation, HUD overlays and the side panel (feed, node card, add/edit). */
export function MapPage() {
  const nodes = useMyData((s) => s.nodes)
  const nodesReady = useMyData((s) => s.nodesReady)
  const profile = useMyData((s) => s.profile)
  const uid = useSession((s) => s.user?.uid)
  const db = useDb()

  // Existing stars keep their positions when the data updates (see buildGraph).
  const graph = useMemo(() => buildGraph(nodes, 'main'), [nodes])

  const [panel, setPanel] = useState<Panel>({ mode: 'feed' })
  const [colorMode, setColorMode] = useState<ColorMode>('value')
  const [minValue, setMinValue] = useState(0)
  const [fitKey, setFitKey] = useState(0)

  const people = graph.nodes.filter((n) => n.kind === 'person')
  const placeCount = graph.nodes.filter((n) => n.kind === 'place').length
  const avg = people.length ? people.reduce((s, n) => s + n.value, 0) / people.length : 0
  const sectorCounts = useMemo(() => {
    const out = Object.fromEntries(SECTORS.map((s) => [s, { n: 0, avg: 0 }])) as Record<Sector, { n: number; avg: number }>
    for (const n of graph.nodes) {
      if (n.kind !== 'person' || !n.sector) continue
      const c = out[n.sector]
      c.avg = (c.avg * c.n + n.value) / (c.n + 1)
      c.n += 1
    }
    return out
  }, [graph])

  const places = nodes.filter((n) => n.node.kind === 'place')
  const selectedId = panel.mode === 'node' ? panel.id : panel.mode === 'edit' ? (panel.id ?? null) : null
  const selected = selectedId ? graph.nodes.find((n) => n.id === selectedId) : undefined
  const openNode = (id: string | null) => setPanel(id ? { mode: 'node', id } : { mode: 'feed' })

  const empty = nodesReady && nodes.length === 0

  return (
    <div className="grid h-full grid-cols-[1fr_384px] max-lg:grid-cols-1 max-lg:grid-rows-[minmax(420px,1fr)_auto]">
      <section className="sky-bg relative min-h-0 overflow-hidden" aria-label="Your map">
        <GraphView
          graph={graph}
          colorMode={colorMode}
          minValue={minValue}
          selectedId={selectedId}
          sectorCounts={sectorCounts}
          onSelect={openNode}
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
          <div>
            avg value <b className="text-ink-2">{avg.toFixed(1)}</b>
          </div>
        </div>

        <div className="absolute top-3 right-4 z-[5] flex flex-wrap justify-end gap-2">
          <div className="seg" role="group" aria-label="Star color">
            <button aria-pressed={colorMode === 'value'} onClick={() => setColorMode('value')}>
              Stars: value
            </button>
            <button aria-pressed={colorMode === 'sector'} onClick={() => setColorMode('sector')}>
              Stars: sector
            </button>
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

        <div className="absolute bottom-4 left-5 z-[5] font-mono text-[10.5px] tracking-[0.12em] text-ink-3 uppercase">
          <div className="flex items-center gap-2">
            Value <span className="inline-block h-1.5 w-28 rounded-full" style={{ background: VALUE_GRADIENT }} /> 0.5 → 10 · closer &amp; brighter = stronger
          </div>
          <label className="mt-1.5 flex items-center gap-2">
            Dim below
            <input type="range" className="value-range w-28" min={0} max={9} step={0.5} value={minValue} onChange={(e) => setMinValue(Number(e.target.value))} aria-label="Dim stars below this value" />
            <b className="w-6 text-ink-2">{minValue ? minValue.toFixed(1) : 'off'}</b>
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
                {t === 'feed' ? 'FEED' : panel.mode === 'edit' ? (panel.id ? 'EDIT' : 'ADD') : 'NODE'}
              </button>
            )
          })}
        </div>
        <div className="min-h-0 flex-1 overflow-auto p-4">
          {panel.mode === 'feed' && (
            <div className="space-y-5">
              <section>
                <h2 className="hud-label mb-2">Events</h2>
                <p className="text-[12.5px] text-ink-3">
                  Nothing new yet. News about your people waits on their stars; only very big news and birthday reminders show up here.
                </p>
              </section>
              <DeviceModelCard compact />
              <ActivityPanel compact />
            </div>
          )}
          {panel.mode === 'node' && panel.id === 'you' && <YouCard profile={profile} />}
          {panel.mode === 'node' && panel.id !== 'you' && selected && (
            <NodeCard
              key={selected.id}
              node={selected}
              all={nodes}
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
          {panel.mode === 'node' && panel.id !== 'you' && !selected && <p className="text-[12.5px] text-ink-3">This star is gone.</p>}
          {panel.mode === 'edit' && (
            <NodeForm
              key={`${panel.kind}:${panel.id ?? 'new'}`}
              kind={panel.kind}
              existing={panel.id ? nodes.find((n) => n.id === panel.id) : undefined}
              places={places.filter((p) => p.id !== panel.id)}
              onSaved={(id) => setPanel({ mode: 'node', id })}
              onCancel={() => setPanel(panel.id ? { mode: 'node', id: panel.id } : { mode: 'feed' })}
            />
          )}
        </div>
      </aside>
    </div>
  )
}

function Tip({ n }: { n: GNode }) {
  if (n.kind === 'you') return <div className="font-semibold">You</div>
  return (
    <div>
      <div className="font-semibold">
        {n.name} {n.tela && <span className="member ml-1">ON TELA</span>}
      </div>
      <div className="font-mono text-[10.5px] tracking-[0.08em] text-ink-3 uppercase">
        {n.stored ? relationLabel(n.stored) : ''} · value {n.value}
      </div>
    </div>
  )
}
