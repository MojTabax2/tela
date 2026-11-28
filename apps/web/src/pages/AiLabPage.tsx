import { useState } from 'react'
import { runAi, type AiResult } from '../ai/index.ts'
import { helloTask } from '../ai/tasks/hello.ts'
import { structureTraitTask } from '../ai/tasks/structureTrait.ts'
import { ActivityPanel } from '../components/ActivityPanel.tsx'
import { DeviceModelCard } from '../components/DeviceModelCard.tsx'
import { InferenceBadge } from '../components/InferenceBadge.tsx'

/** Developer page that proves both hybrid paths end to end (G0 "done when"). */
export function AiLabPage() {
  const [result, setResult] = useState<AiResult<unknown> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [personName, setPersonName] = useState('Edsger Liskov')
  const [trait, setTrait] = useState('Edsger hates spiders')

  const run = async (fn: () => Promise<AiResult<unknown>>) => {
    setBusy(true)
    setError(null)
    try {
      setResult(await fn())
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-xl font-semibold">AI lab</h1>
      <DeviceModelCard />

      <section className="space-y-3 rounded-lg border border-zinc-800 p-4">
        <h2 className="font-semibold">Public task (T0, hybrid)</h2>
        <button
          disabled={busy}
          className="rounded bg-zinc-100 px-3 py-1.5 text-sm font-medium text-zinc-900 disabled:opacity-50"
          onClick={() => void run(() => runAi(helloTask, undefined))}
        >
          Say hello
        </button>
      </section>

      <section className="space-y-3 rounded-lg border border-zinc-800 p-4">
        <h2 className="font-semibold">Private task (T1, on-device or redacted cloud)</h2>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            className="rounded border border-zinc-700 bg-zinc-900 px-3 py-1.5"
            value={personName}
            onChange={(e) => setPersonName(e.target.value)}
            aria-label="Person"
          />
          <input
            className="flex-1 rounded border border-zinc-700 bg-zinc-900 px-3 py-1.5"
            value={trait}
            onChange={(e) => setTrait(e.target.value)}
            aria-label="Trait"
          />
        </div>
        <button
          disabled={busy}
          className="rounded bg-zinc-100 px-3 py-1.5 text-sm font-medium text-zinc-900 disabled:opacity-50"
          onClick={() => void run(() => runAi(structureTraitTask, { personName, trait }))}
        >
          Structure trait
        </button>
      </section>

      {(result || error) && (
        <section className="rounded-lg border border-zinc-800 p-4">
          {error ? (
            <p className="text-sm text-red-400">{error}</p>
          ) : (
            result && (
              <>
                <div className="mb-2 flex items-center gap-2">
                  <InferenceBadge source={result.source} route={result.route} />
                  <span className="text-xs text-zinc-400">{result.ms} ms</span>
                </div>
                <pre className="overflow-auto text-sm whitespace-pre-wrap">
                  {typeof result.data === 'string' ? result.data : JSON.stringify(result.data, null, 2)}
                </pre>
              </>
            )
          )}
        </section>
      )}

      <ActivityPanel />
    </div>
  )
}
