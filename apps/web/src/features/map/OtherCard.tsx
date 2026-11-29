import { useState, type ReactNode } from 'react'
import { Orbit } from 'lucide-react'
import { EXPAND_MAX_DEPTH, type PublicPersonV1 } from '@tela/core'

const ORDINAL = ['', '1st', '2nd', '3rd']

/**
 * Someone beyond your map, met by expanding a connection. Only their public card: no
 * ratings, notes or contact details. You can open their connections while those stay
 * within 3 links of you.
 */
export function OtherCard({
  person,
  depth,
  via,
  band,
  onExpand,
  expanded,
}: {
  person: PublicPersonV1
  /** Links from you (2 = a friend's friend). */
  depth: number
  /** Whose connection they are. */
  via: string
  band: string
  onExpand: () => Promise<void>
  expanded: boolean
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const first = person.name.split(' ')[0] ?? person.name
  const initials = person.name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

  return (
    <div>
      <div className="flex items-center gap-3">
        <span className="grid h-12 w-12 flex-none place-items-center rounded-full border border-[#d6e0f4]/80 font-mono text-[14px] font-bold text-[#d6e0f4]">{initials}</span>
        <div className="min-w-0">
          <p className="text-[17px] font-semibold">
            {person.name} <span className="member ml-1">ON TELA</span>
          </p>
          <p className="font-mono text-[10.5px] tracking-[0.1em] text-ink-3 uppercase">
            {ORDINAL[depth] ?? `${depth}th`} degree · {via}'s connection · {band} link
          </p>
        </div>
      </div>
      <dl className="mt-4 space-y-2 text-[13px]">
        {person.role && <Row k="Does">{person.role}</Row>}
        {person.city && <Row k="Lives">{person.city}</Row>}
        {person.bio && <Row k="About">{person.bio}</Row>}
        {person.fact && <Row k="Fact">“{person.fact}”</Row>}
        {person.interests.length > 0 && <Row k="Into">{person.interests.join(', ')}</Row>}
      </dl>
      {depth < EXPAND_MAX_DEPTH ? (
        <button
          className="btn btn-sm mt-4 w-full justify-center"
          disabled={busy || expanded}
          onClick={async () => {
            setBusy(true)
            setError(null)
            try {
              await onExpand()
            } catch (e) {
              setError(e instanceof Error ? e.message.replace(/^.*?: /, '') : 'Something went wrong.')
            } finally {
              setBusy(false)
            }
          }}
        >
          <Orbit size={13} /> {expanded ? `Showing ${first}'s connections` : busy ? 'Opening…' : `See ${first}'s connections`}
        </button>
      ) : (
        <p className="mt-4 text-[12px] text-ink-3">That's 3 links from you, as far as Tela shows. Use Reach to find the best way to meet {first}.</p>
      )}
      {error && <p className="mt-2 text-[12px] text-coral">{error}</p>}
      <p className="mt-3 text-[11.5px] text-ink-3">Tela shows only what {first} shares publicly, and only the strength band of each link.</p>
    </div>
  )
}

function Row({ k, children }: { k: string; children: ReactNode }) {
  return (
    <div className="flex gap-3">
      <dt className="w-[52px] flex-none font-mono text-[10px] tracking-[0.12em] text-ink-3 uppercase">{k}</dt>
      <dd className="text-ink-2">{children}</dd>
    </div>
  )
}
