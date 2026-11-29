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
export function ActivityPanel({ compact = false }: { compact?: boolean }) {
  const entries = useActivity((s) => s.entries)
  const clear = useActivity((s) => s.clear)

  return (
    <section>
      <div className="mb-2 flex items-center justify-between">
        <h2 className="hud-label">AI activity</h2>
        {entries.length > 0 && (
          <button className="text-xs text-ink-3 hover:text-ink" onClick={clear}>
            Clear
          </button>
        )}
      </div>
      {entries.length === 0 ? (
        <p className="text-[12.5px] text-ink-3">No AI calls yet. Add a trait or a person and watch where each task runs.</p>
      ) : (
        <ul>
          {entries.slice(0, compact ? 8 : 100).map((e) => (
            <li key={e.id} className="grid grid-cols-[1fr_auto] gap-x-2.5 gap-y-0.5 border-b border-dashed border-line py-2 text-[12.5px]">
              <span className="font-medium">
                {e.label} <span className="font-mono text-[10px] text-ink-3">{e.tier}</span>
              </span>
              {e.ok ? <InferenceBadge source={e.source} route={e.route} /> : <span className="text-xs text-coral">failed</span>}
              <span className="col-span-2 text-[11.5px] break-all text-ink-3">
                {e.ms} ms · {describeRedactions(e.redactions)}
                {e.error ? ` · ${e.error.length > 160 ? `${e.error.slice(0, 160)}…` : e.error}` : ''}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
