import { useActivity } from '../ai/activity.ts'
import type { RedactionCounts } from '../ai/pseudonymize.ts'
import { InferenceBadge } from './InferenceBadge.tsx'

function describeRedactions(r: RedactionCounts): string {
  const parts = Object.entries(r)
    .filter(([, n]) => n > 0)
    .map(([kind, n]) => `${n} ${kind}`)
  return parts.length ? `Redacted ${parts.join(', ')}` : 'Nothing redacted'
}

/** AI Activity: every call, its tier, where it ran and what was redacted. No content is kept. */
export function ActivityPanel() {
  const entries = useActivity((s) => s.entries)
  const clear = useActivity((s) => s.clear)

  return (
    <section className="rounded-lg border border-zinc-800 p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-semibold">AI activity</h2>
        {entries.length > 0 && (
          <button className="text-xs text-zinc-400 hover:text-zinc-200" onClick={clear}>
            Clear
          </button>
        )}
      </div>
      {entries.length === 0 ? (
        <p className="text-sm text-zinc-500">No AI calls yet.</p>
      ) : (
        <ul className="space-y-2 text-sm">
          {entries.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center gap-2 border-b border-zinc-900 pb-2">
              <span className="font-medium">{e.label}</span>
              <span className="rounded bg-zinc-800 px-1.5 text-xs">{e.tier}</span>
              {e.ok ? <InferenceBadge source={e.source} route={e.route} /> : <span className="text-xs text-red-400">failed</span>}
              <span className="text-xs text-zinc-400">{e.ms} ms</span>
              <span className="text-xs text-zinc-500">{describeRedactions(e.redactions)}</span>
              {e.error && <span className="w-full text-xs text-red-400">{e.error}</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
