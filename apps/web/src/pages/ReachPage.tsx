import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Copy, Lock, Search } from 'lucide-react'
import { collection, getDocs } from 'firebase/firestore'
import { CONNECTION_LABELS, profileCompleteness, profileNameParts, reachUnlock, type ReachV1Response } from '@tela/core'
import { runAi } from '../ai/index.ts'
import { draftAskTask } from '../ai/tasks/draftAsk.ts'
import { callReach } from '../data/callables.ts'
import { useMyData } from '../data/myData.ts'
import { useDb, useSession } from '../data/session.ts'
import { InferenceBadge } from '../components/InferenceBadge.tsx'
import { StarField } from '../components/StarField.tsx'
import { relationLabel } from '../features/map/labels.ts'
import { GraphView } from '../map/GraphView.tsx'
import { buildGraph, sectorStats, withRoutes, type GLink } from '../map/layout.ts'
import type { AiResult } from '../ai/index.ts'

interface Target {
  id: string
  name: string
  role?: string | undefined
}

/** Reach: the warmest chains of introductions to anyone, lit up across your sky. */
export function ReachPage() {
  const profile = useMyData((s) => s.profile)
  const nodes = useMyData((s) => s.nodes)
  const world = useSession((s) => s.world)
  const score = profileCompleteness(profile).score
  const people = nodes.filter((n) => n.node.kind === 'person').length
  const unlock = reachUnlock(score, people, world === 'demo')
  if (!unlock.unlocked) return <Locked score={score} people={people} need={unlock} />
  return <ReachConsole />
}

function ReachConsole() {
  const nodes = useMyData((s) => s.nodes)
  const profile = useMyData((s) => s.profile)
  const db = useDb()

  const [targets, setTargets] = useState<Target[]>([])
  const [query, setQuery] = useState('')
  const [result, setResult] = useState<ReachV1Response | null>(null)
  const [routeIdx, setRouteIdx] = useState(0)
  const [start, setStart] = useState(0)
  // /reach?to=<target>: opened from a Reach idea on the map; that route lights up right away.
  const [params] = useSearchParams()
  const [auto] = useState(() => params.get('to'))
  const [loading, setLoading] = useState(!!auto)
  const [error, setError] = useState<string | null>(null)
  const [why, setWhy] = useState('')
  const [draft, setDraft] = useState<AiResult<string> | null>(null)
  const [drafting, setDrafting] = useState(false)
  const [copied, setCopied] = useState(false)

  // Public figures and orgs you can reach (curated, public information only).
  useEffect(() => {
    getDocs(collection(db, 'entities'))
      .then((snap) => setTargets(snap.docs.map((d) => ({ id: `e:${d.id}`, name: String(d.get('name') ?? d.id), role: d.get('role') as string | undefined }))))
      .catch(() => setTargets([]))
  }, [db])

  useEffect(() => {
    if (!auto) return
    let live = true
    callReach({ target: auto })
      .then((res) => {
        if (!live) return
        setResult(res)
        setQuery(res.target.name)
        setRouteIdx(0)
        setStart(performance.now())
      })
      .catch((err: unknown) => live && setError(err instanceof Error ? err.message.replace(/^.*?:\s*/, '') : String(err)))
      .finally(() => live && setLoading(false))
    return () => {
      live = false
    }
  }, [auto])

  const base = useMemo(() => buildGraph(nodes, 'reach'), [nodes])
  const { graph, chains } = useMemo(() => withRoutes(base, result), [base, result])
  const stats = useMemo(() => sectorStats(base), [base])
  const reachPaint = result && chains.length ? { route: routeIdx, start, chains } : null
  const matches = targets.filter((t) => !query.trim() || t.name.toLowerCase().includes(query.trim().toLowerCase()))

  const run = async (target: Target) => {
    setLoading(true)
    setError(null)
    setDraft(null)
    setQuery(target.name)
    try {
      const res = await callReach({ target: target.id })
      setResult(res)
      setQuery(res.target.name)
      setRouteIdx(0)
      setStart(performance.now())
    } catch (err) {
      setResult(null)
      setError(err instanceof Error ? err.message.replace(/^.*?:\s*/, '') : String(err))
    } finally {
      setLoading(false)
    }
  }
  const pickRoute = (i: number) => {
    setRouteIdx(i)
    setStart(performance.now())
    setDraft(null)
  }

  const route = result?.routes[routeIdx]
  const nameOf = (id: string) => result?.people[id]?.name ?? 'Someone'
  const first = route ? nameOf(route.path[1] ?? '') : ''
  const firstNode = route ? nodes.find((n) => n.node.linkedUid === route.path[1]) : undefined

  const draftAsk = async () => {
    if (!route || !result) return
    setDrafting(true)
    try {
      const me = profileNameParts(profile)
      const next = route.path.length > 3 ? nameOf(route.path[2]!) : result.target.name
      setDraft(
        await runAi(draftAskTask, {
          myName: me.firstName || 'Me',
          to: first.split(' ')[0] ?? first,
          next,
          targetName: result.target.name,
          targetRole: result.target.role,
          why,
          howYouKnow: firstNode ? `${relationLabel(firstNode)}. ${firstNode.node.description ?? ''}` : undefined,
          myFact: profile?.fact?.text,
        }),
      )
    } catch {
      setDraft(null)
    } finally {
      setDrafting(false)
    }
  }

  return (
    <div className="grid h-full grid-cols-[1fr_400px] max-lg:grid-cols-1 max-lg:grid-rows-[minmax(420px,1fr)_auto]">
      <section className="sky-bg relative min-h-0 overflow-hidden" aria-label="Reach">
        <GraphView
          graph={graph}
          colorMode="closeness"
          minValue={0}
          selectedId={null}
          sectorCounts={stats}
          profileScore={profileCompleteness(profile).score}
          reach={reachPaint}
          fitIds={reachPaint ? chains[routeIdx] : undefined}
          onSelect={() => {}}
          linkTooltip={(l) => <HopCard link={l} />}
        />
        <div className="pointer-events-none absolute top-4 left-5 z-[5] font-mono text-[10.5px] leading-[1.8] tracking-[0.12em] text-ink-3 uppercase">
          <div className="text-[11.5px] font-bold tracking-[0.22em] text-gold">TELA · REACH</div>
          {result ? (
            <div>
              searched <b className="text-ink-2">{result.searched.toLocaleString()}</b> people in <b className="text-ink-2">{result.ms} ms</b>
            </div>
          ) : (
            <div>pick someone to reach</div>
          )}
        </div>
      </section>

      <aside className="panel flex min-h-0 flex-col border-y-0 border-r-0">
        <div className="min-h-0 flex-1 overflow-auto p-4">
          <p className="hud-label">Who do you want to reach?</p>
          <div className="relative mt-2">
            <Search size={14} className="absolute top-1/2 left-3 -translate-y-1/2 text-ink-3" />
            <input className="input pl-8" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="A public figure or company" />
          </div>
          {!result && (
            <ul className="mt-2 space-y-1">
              {matches.slice(0, 8).map((t) => (
                <li key={t.id}>
                  <button className="w-full rounded-lg border border-line px-3 py-2 text-left hover:border-line-2" onClick={() => void run(t)} disabled={loading}>
                    <span className="font-semibold">{t.name}</span>
                    {t.role && <span className="block text-[12px] text-ink-3">{t.role}</span>}
                  </button>
                </li>
              ))}
              {targets.length === 0 && (
                <li className="text-[12.5px] text-ink-3">
                  Reach covers people on Tela and public figures. As more people you know join, more of the world opens up.
                </li>
              )}
            </ul>
          )}
          {loading && <p className="hud-label mt-4">Searching your network…</p>}
          {error && <p className="mt-3 text-[12.5px] text-coral">{error}</p>}

          {result && (
            <div className="mt-4">
              <div className="flex items-center gap-3 rounded-xl border border-line-2 bg-[#0c1220] p-3">
                <svg width="26" height="26" viewBox="-13 -13 26 26" aria-hidden>
                  <rect x="-7.5" y="-7.5" width="15" height="15" transform="rotate(45)" fill="#0b1120" stroke="#e8f0ff" strokeWidth="1.6" />
                  <rect x="-3.4" y="-3.4" width="6.8" height="6.8" transform="rotate(45)" fill="#e8f0ff" />
                </svg>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">{result.target.name}</div>
                  {result.target.role && <div className="text-[12px] text-ink-3">{result.target.role}</div>}
                </div>
                <button
                  className="text-[12px] text-ink-3 hover:text-ink"
                  onClick={() => {
                    setResult(null)
                    setQuery('')
                    setDraft(null)
                  }}
                >
                  Change
                </button>
              </div>

              {result.routes.length === 0 ? (
                <p className="mt-4 text-[13px] text-ink-2">No chain of introductions within six hops yet. As more of the people you know join Tela, routes appear.</p>
              ) : (
                <>
                  <div className="mt-4 flex items-baseline gap-2.5">
                    <span className="font-mono text-[34px] font-bold text-gold [text-shadow:0_0_18px_rgba(255,196,90,.35)]">{Math.round(result.overall * 100)}%</span>
                    <span className="text-[12.5px] text-ink-3">chance at least one of these works</span>
                  </div>
                  <p className="hud-label mt-3 mb-2">Best routes</p>
                  {result.routes.map((r, i) => {
                    const weakest = r.hops[r.weakest]
                    return (
                      <button
                        key={r.path.join('>')}
                        onClick={() => pickRoute(i)}
                        className={`mb-2 w-full rounded-xl border p-3 text-left transition ${i === routeIdx ? 'border-gold/60 shadow-[0_0_24px_rgba(255,190,90,.12)]' : 'border-line hover:border-line-2'}`}
                      >
                        <div className="flex items-baseline justify-between">
                          <span className="text-[12.5px] text-ink-2">
                            {i + 1}. via <b className="text-ink">{nameOf(r.path[1] ?? '')}</b> · {r.hops.length} hops
                          </span>
                          <span className="font-mono text-[20px] font-bold text-gold">{Math.round(r.probability * 100)}%</span>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-1 text-[11.5px]">
                          <span>You</span>
                          {r.hops.map((h) => (
                            <span
                              key={h.to}
                              className="inline-flex items-center gap-1"
                              title={h.type ? `${h.from === r.path[0] ? 'You' : nameOf(h.from)} → ${nameOf(h.to)}: ${relationWord(h.type)}` : undefined}
                            >
                              <span className="text-ink-3">→</span>
                              <span>{nameOf(h.to).split(' ')[0]}</span>
                              <Band band={h.band} yours={h.yours} />
                            </span>
                          ))}
                        </div>
                        {weakest && (
                          <p className="mt-1.5 text-[11.5px] text-ink-3">
                            Weakest hop: {r.weakest === 0 ? 'You' : nameOf(weakest.from).split(' ')[0]} → {nameOf(weakest.to).split(' ')[0]} ({weakest.band})
                          </p>
                        )}
                      </button>
                    )
                  })}
                  <p className="text-[11.5px] text-ink-3">Other people's ratings stay private: you see a strength band for their hops, never a number.</p>

                  {route && (
                    <div className="mt-4 rounded-xl border border-line p-3">
                      <p className="hud-label">Ask {first.split(' ')[0]}</p>
                      <input className="input mt-2" value={why} onChange={(e) => setWhy(e.target.value)} placeholder={`Why do you want to reach ${result.target.name.split(' ')[0]}?`} maxLength={200} />
                      <button className="btn btn-primary mt-2 w-full" onClick={() => void draftAsk()} disabled={drafting}>
                        {drafting ? 'Drafting…' : `Draft my ask to ${first.split(' ')[0]}`}
                      </button>
                      {draft && (
                        <div className="mt-3">
                          <div className="mb-1 flex items-center justify-between">
                            <InferenceBadge source={draft.source} route={draft.route} />
                            <button
                              className="inline-flex items-center gap-1 text-[12px] text-ink-3 hover:text-ink"
                              onClick={() => {
                                void navigator.clipboard.writeText(draft.data)
                                setCopied(true)
                                setTimeout(() => setCopied(false), 1500)
                              }}
                            >
                              <Copy size={12} /> {copied ? 'Copied' : 'Copy'}
                            </button>
                          </div>
                          <textarea className="input min-h-[160px] text-[13px]" defaultValue={draft.data} key={draft.data} />
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  )
}

/** "Close friend", "Coworker"… for a ConnectionType string. */
function relationWord(type: string): string {
  return (CONNECTION_LABELS as Record<string, string>)[type] ?? type.replace(/_/g, ' ')
}

/** Hover card for a lit hop: who knows whom, how, and how strong the hop is. */
function HopCard({ link }: { link: GLink }) {
  const from = typeof link.source === 'object' ? link.source : null
  const to = typeof link.target === 'object' ? link.target : null
  if (!from || !to) return null
  return (
    <div>
      <div className="font-semibold">
        {from.kind === 'you' ? 'You' : from.name} → {to.name}
      </div>
      <div className="mt-0.5 text-[12.5px] text-ink-2">
        {link.relation ? relationWord(link.relation) : 'Connected on Tela'}
        {from.kind === 'you' ? '' : ` (as ${from.name.split(' ')[0]} describes it)`}
      </div>
      <div className="mt-1.5">
        <Band band={link.band ?? 'good'} yours={link.yours} />
      </div>
    </div>
  )
}

function Band({ band, yours }: { band: string; yours?: number | undefined }) {
  if (yours != null) return <span className="rounded-[5px] bg-gold px-1 py-px font-mono text-[9px] font-bold text-[#1a0f05]">YOU · {yours}</span>
  const color: Record<string, string> = { strong: 'text-[#ffd474] border-[#ffd474]/50', good: 'text-[#9fd6ff] border-[#9fd6ff]/45', fair: 'text-[#c3b3ff] border-[#c3b3ff]/45', weak: 'text-[#ff8b7a] border-[#ff8b7a]/45' }
  return <span className={`rounded-[5px] border px-1 py-px font-mono text-[9px] font-bold uppercase ${color[band] ?? ''}`}>{band}</span>
}

function Locked({ score, people, need }: { score: number; people: number; need: ReturnType<typeof reachUnlock> }) {
  return (
    <div className="sky-bg relative grid min-h-full place-items-center overflow-hidden p-6">
      <StarField />
      <div className="card relative w-full max-w-md bg-panel/90 p-6">
        <p className="hud-label">Reach</p>
        <h1 className="mt-1 text-[22px] font-bold">The warmest route to anyone</h1>
        <p className="mt-1 text-[13px] text-ink-2">
          Pick anyone and Tela finds the chain of introductions most likely to work, through the people who'd actually vouch for you.
        </p>
        <div className="mt-4 rounded-xl border border-line p-4 text-[13px]">
          <div className="flex items-center gap-2">
            <Lock size={13} className="text-ink-3" />
            <span className="hud-label">Unlocks when</span>
          </div>
          <Bar label={`Your star is ${need.profile.need}% lit`} have={score} needed={need.profile.need} unit="%" />
          <Bar label={`${need.people.need} people are on your map`} have={people} needed={need.people.need} />
          <div className="mt-3 flex gap-2">
            {!need.profile.ok && (
              <Link to="/me" className="btn btn-sm">
                Complete your profile
              </Link>
            )}
            {!need.people.ok && (
              <Link to="/" className="btn btn-sm btn-ghost">
                Add people
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function Bar({ label, have, needed, unit = '' }: { label: string; have: number; needed: number; unit?: string }) {
  const ok = have >= needed
  return (
    <div className="mt-3">
      <div className="flex justify-between">
        <span className={ok ? 'text-ink' : 'text-ink-2'}>
          {ok ? '✓ ' : ''}
          {label}
        </span>
        <span className={`font-mono text-[11.5px] ${ok ? 'text-gold' : 'text-ink-3'}`}>
          {have}
          {unit} / {needed}
          {unit}
        </span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-line">
        <div className="h-full rounded-full bg-gold" style={{ width: `${Math.min(100, (have / needed) * 100)}%` }} />
      </div>
    </div>
  )
}
