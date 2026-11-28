import type { AiTask } from '../task.ts'

/** G0 smoke test for the public (T0) hybrid path. */
export const helloTask: AiTask<void, string> = {
  id: 'hello',
  label: 'Hello (public)',
  tier: 'T0',
  prompt: () =>
    'In one short, warm sentence, welcome someone to Tela, an app that maps their relationships.',
}
