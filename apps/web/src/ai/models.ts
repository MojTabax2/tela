import {
  getAI,
  getGenerativeModel,
  GoogleAIBackend,
  InferenceMode,
  type AI,
  type GenerativeModel,
  type ModelParams,
  type OnDeviceParams,
} from 'firebase/ai'
import { app } from '../firebase/app.ts'
import { CLOUD_MODEL } from '../firebase/config.ts'

/**
 * How a call is routed:
 * - device:   ONLY_ON_DEVICE (private T1 prompts, raw)
 * - cloud:    ONLY_IN_CLOUD  (private T1 prompts, after pseudonymization)
 * - hybrid:   PREFER_ON_DEVICE, the SDK falls back to cloud by itself (public T0 prompts)
 * - grounded: ONLY_IN_CLOUD with Google Search grounding (public T0 web research)
 */
export type Route = 'device' | 'cloud' | 'hybrid' | 'grounded'

const MODE: Record<Route, InferenceMode> = {
  device: InferenceMode.ONLY_ON_DEVICE,
  cloud: InferenceMode.ONLY_IN_CLOUD,
  hybrid: InferenceMode.PREFER_ON_DEVICE,
  grounded: InferenceMode.ONLY_IN_CLOUD,
}

/** What the on-device model should expect. Also used for availability checks. */
export const DEVICE_CREATE_OPTIONS = {
  expectedInputs: [{ type: 'text' as const, languages: ['en'] }],
  expectedOutputs: [{ type: 'text' as const, languages: ['en'] }],
}

export interface ModelSpec {
  /** Stable id; one model instance is cached per (id, route). */
  id: string
  system?: string
  /** JSON Schema for structured output (both cloud and on-device). */
  jsonSchema?: Record<string, unknown>
}

let ai: AI | null = null
const getAi = () => (ai ??= getAI(app, { backend: new GoogleAIBackend() }))

const cache = new Map<string, GenerativeModel>()

export function getModel(spec: ModelSpec, route: Route): GenerativeModel {
  const key = `${spec.id}:${route}`
  const cached = cache.get(key)
  if (cached) return cached

  const grounded = route === 'grounded'
  const onDeviceParams: OnDeviceParams = {
    createOptions: {
      ...DEVICE_CREATE_OPTIONS,
      ...(spec.system
        ? { initialPrompts: [{ role: 'system', content: [{ type: 'text', value: spec.system }] }] }
        : {}),
    },
    ...(spec.jsonSchema ? { promptOptions: { responseConstraint: spec.jsonSchema } } : {}),
  }
  const inCloudParams: ModelParams = {
    model: CLOUD_MODEL,
    ...(spec.system ? { systemInstruction: spec.system } : {}),
    // Grounded calls return prose + sources; JSON is requested in the prompt instead.
    ...(spec.jsonSchema && !grounded
      ? { generationConfig: { responseMimeType: 'application/json', responseJsonSchema: spec.jsonSchema } }
      : {}),
    ...(grounded ? { tools: [{ googleSearch: {} }] } : {}),
  }

  const model = getGenerativeModel(getAi(), { mode: MODE[route], onDeviceParams, inCloudParams })
  cache.set(key, model)
  return model
}
