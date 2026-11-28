import { useActivity } from './activity.ts'
import { deviceReady } from './deviceModel.ts'
import { getModel } from './models.ts'
import { createRouter } from './router.ts'

/** The app's single entry point for AI: `await runAi(task, input)`. */
export const runAi = createRouter({
  deviceReady,
  async generate(spec, route, prompt) {
    const result = await getModel(spec, route).generateContent(prompt)
    const source = result.response.inferenceSource
    return { text: result.response.text(), ...(source ? { source } : {}) }
  },
  log: (entry) => useActivity.getState().add(entry),
  now: () => performance.now(),
})

export type { AiResult } from './router.ts'
export type { AiTask } from './task.ts'
