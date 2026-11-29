import { useActivity } from './activity.ts'
import { deviceReady } from './deviceModel.ts'
import { getModel } from './models.ts'
import { createRouter, type Grounding } from './router.ts'

interface GroundingMetadataLike {
  groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>
  searchEntryPoint?: { renderedContent?: string }
}

/** Sources + search suggestions from a grounded answer (shown with the result, as Google requires). */
function groundingOf(meta: GroundingMetadataLike | undefined): Grounding | undefined {
  if (!meta) return undefined
  const sources = (meta.groundingChunks ?? []).flatMap((c) => (c.web?.uri ? [{ uri: c.web.uri, ...(c.web.title ? { title: c.web.title } : {}) }] : []))
  const html = meta.searchEntryPoint?.renderedContent
  if (!sources.length && !html) return undefined
  return { sources, ...(html ? { searchEntryPointHtml: html } : {}) }
}

/** The app's single entry point for AI: `await runAi(task, input)`. */
export const runAi = createRouter({
  deviceReady,
  async generate(spec, route, prompt) {
    const result = await getModel(spec, route).generateContent(prompt)
    const source = result.response.inferenceSource
    const grounding = groundingOf(result.response.candidates?.[0]?.groundingMetadata as GroundingMetadataLike | undefined)
    return { text: result.response.text(), ...(source ? { source } : {}), ...(grounding ? { grounding } : {}) }
  },
  log: (entry) => useActivity.getState().add(entry),
  now: () => performance.now(),
})

export type { AiResult, Grounding } from './router.ts'
export type { AiTask } from './task.ts'
