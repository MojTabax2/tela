import { assertModelAllowed, toModelJsonSchema, type InferenceSource } from '@tela/core'
import type { NewActivity } from './activity.ts'
import type { ModelSpec, Route } from './models.ts'
import { NO_REDACTIONS, PLACEHOLDER_NOTE, pseudonymize, type RedactionCounts } from './pseudonymize.ts'
import type { AiTask } from './task.ts'

/** Google Search grounding: sources and the search-suggestion chip, which must be shown with grounded results. */
export interface Grounding {
  sources: Array<{ uri: string; title?: string }>
  searchEntryPointHtml?: string
}

export interface AiResult<O> {
  data: O
  text: string
  route: Route
  source: InferenceSource | null
  redactions: RedactionCounts
  ms: number
  grounding?: Grounding
}

export interface RouterDeps {
  deviceReady(): Promise<boolean>
  generate(spec: ModelSpec, route: Route, prompt: string): Promise<{ text: string; source?: InferenceSource; grounding?: Grounding }>
  log(entry: NewActivity): void
  now(): number
}

/** Parses JSON, tolerating ```json fences and prose around it (grounded answers can't use a schema). */
export function parseJson(text: string): unknown {
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  try {
    return JSON.parse(trimmed)
  } catch {
    const start = trimmed.search(/[[{]/)
    const end = Math.max(trimmed.lastIndexOf('}'), trimmed.lastIndexOf(']'))
    if (start >= 0 && end > start) return JSON.parse(trimmed.slice(start, end + 1))
    throw new SyntaxError('No JSON in the model answer')
  }
}

const DEFAULT_SOURCE: Record<Route, InferenceSource | null> = {
  device: 'on_device',
  cloud: 'in_cloud',
  grounded: 'in_cloud',
  hybrid: null, // the SDK decides; read it from the response
}

/**
 * The privacy router (docs/03-architecture.md §3).
 * - T0 public  → hybrid (PREFER_ON_DEVICE) or grounded cloud.
 * - T1 private → on-device with the raw prompt; if the device can't answer,
 *                the cloud gets a pseudonymized prompt and the answer is restored locally.
 * - T2 secret  → refused.
 */
export function createRouter(deps: RouterDeps) {
  const specs = new WeakMap<AiTask<never, unknown>, ModelSpec>()
  const specFor = (task: AiTask<never, unknown>): ModelSpec => {
    let spec = specs.get(task)
    if (!spec) {
      spec = {
        id: task.id,
        ...(task.system ? { system: task.system } : {}),
        ...(task.output ? { jsonSchema: toModelJsonSchema(task.output) } : {}),
      }
      specs.set(task, spec)
    }
    return spec
  }

  return async function run<I, O>(task: AiTask<I, O>, input: I): Promise<AiResult<O>> {
    assertModelAllowed(task.tier)
    const start = deps.now()
    const spec = specFor(task as AiTask<never, unknown>)
    const prompt = task.prompt(input)

    let route: Route = task.tier === 'T0' ? (task.grounded ? 'grounded' : 'hybrid') : 'device'
    let redactions: RedactionCounts = NO_REDACTIONS

    const cloudRedacted = async () => {
      route = 'cloud'
      const p = pseudonymize(prompt, task.entities?.(input) ?? [])
      redactions = p.counts
      const res = await deps.generate(spec, 'cloud', `${PLACEHOLDER_NOTE}\n\n${p.text}`)
      return { text: p.restore(res.text), source: res.source }
    }

    try {
      let answer: { text: string; source?: InferenceSource; grounding?: Grounding }
      if (task.tier === 'T0') {
        answer = await deps.generate(spec, route, prompt)
      } else if (await deps.deviceReady()) {
        try {
          answer = await deps.generate(spec, 'device', prompt)
        } catch (deviceError) {
          console.warn(`[ai] ${task.id}: on-device failed, using redacted cloud`, deviceError)
          answer = await cloudRedacted()
        }
      } else {
        answer = await cloudRedacted()
      }

      const parsed = task.output ? parseJson(answer.text) : null
      const data = (task.output ? task.output.parse(task.coerce ? task.coerce(parsed) : parsed) : answer.text.trim()) as O
      const source = answer.source ?? DEFAULT_SOURCE[route]
      const ms = Math.round(deps.now() - start)
      deps.log({ taskId: task.id, label: task.label, tier: task.tier, route, source, redactions, ms, ok: true })
      return { data, text: answer.text, route, source, redactions, ms, ...(answer.grounding ? { grounding: answer.grounding } : {}) }
    } catch (error) {
      const ms = Math.round(deps.now() - start)
      const message = error instanceof Error ? error.message : String(error)
      deps.log({ taskId: task.id, label: task.label, tier: task.tier, route, source: null, redactions, ms, ok: false, error: message })
      throw error
    }
  }
}
