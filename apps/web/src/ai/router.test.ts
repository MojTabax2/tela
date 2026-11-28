import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import type { NewActivity } from './activity.ts'
import { createRouter, type RouterDeps } from './router.ts'
import type { AiTask } from './task.ts'

const publicTask: AiTask<string, string> = {
  id: 'public',
  label: 'Public',
  tier: 'T0',
  prompt: (q) => `Question: ${q}`,
}

const privateTask: AiTask<{ name: string; note: string }, { object: string }> = {
  id: 'private',
  label: 'Private',
  tier: 'T1',
  output: z.object({ object: z.string() }),
  prompt: ({ name, note }) => `${name}: ${note}`,
  entities: ({ name }) => [name],
}

function setup(opts: { deviceReady: boolean; deviceFails?: boolean; answer?: string }) {
  const calls: { route: string; prompt: string }[] = []
  const logs: NewActivity[] = []
  const deps: RouterDeps = {
    deviceReady: async () => opts.deviceReady,
    generate: vi.fn(async (_spec, route, prompt) => {
      calls.push({ route, prompt })
      if (route === 'device' && opts.deviceFails) throw new Error('busy')
      if (route === 'cloud') return { text: '{"object":"[P1_FIRST] cake"}', source: 'in_cloud' as const }
      return { text: opts.answer ?? '{"object":"blue flowers"}' }
    }),
    log: (e) => logs.push(e),
    now: () => 0,
  }
  return { run: createRouter(deps), calls, logs }
}

const input = { name: 'Katherine Wirth', note: 'Katherine loves blue hydrangeas, katherine.w@gmail.com' }

describe('privacy router', () => {
  it('sends public tasks through the hybrid route unchanged', async () => {
    const { run, calls } = setup({ deviceReady: false, answer: 'hi' })
    const result = await run(publicTask, 'hello?')
    expect(calls).toEqual([{ route: 'hybrid', prompt: 'Question: hello?' }])
    expect(result.data).toBe('hi')
  })

  it('keeps private tasks on-device with the raw prompt when the model is ready', async () => {
    const { run, calls, logs } = setup({ deviceReady: true })
    const result = await run(privateTask, input)
    expect(calls).toHaveLength(1)
    expect(calls[0]).toMatchObject({ route: 'device', prompt: expect.stringContaining('Katherine Wirth') })
    expect(result).toMatchObject({ route: 'device', source: 'on_device', data: { object: 'blue flowers' } })
    expect(logs[0]).toMatchObject({ ok: true, route: 'device', redactions: { names: 0 } })
  })

  it('pseudonymizes private tasks before the cloud and restores the answer', async () => {
    const { run, calls } = setup({ deviceReady: false })
    const result = await run(privateTask, input)
    expect(calls).toHaveLength(1)
    const sent = calls[0]!.prompt
    expect(calls[0]!.route).toBe('cloud')
    expect(sent).not.toMatch(/Katherine|Wirth|gmail/i)
    expect(result.route).toBe('cloud')
    expect(result.redactions).toMatchObject({ names: 2, emails: 1 })
    expect(result.data).toEqual({ object: 'Katherine cake' })
  })

  it('falls back to the redacted cloud when the device call fails', async () => {
    const { run, calls } = setup({ deviceReady: true, deviceFails: true })
    const result = await run(privateTask, input)
    expect(calls.map((c) => c.route)).toEqual(['device', 'cloud'])
    expect(calls[1]!.prompt).not.toMatch(/Katherine/)
    expect(result.route).toBe('cloud')
  })

  it('parses fenced JSON and rejects invalid output', async () => {
    const ok = setup({ deviceReady: true, answer: '```json\n{"object":"frosting"}\n```' })
    expect((await ok.run(privateTask, input)).data).toEqual({ object: 'frosting' })

    const bad = setup({ deviceReady: true, answer: '{"nope":1}' })
    await expect(bad.run(privateTask, input)).rejects.toThrow()
    expect(bad.logs[0]).toMatchObject({ ok: false })
  })

  it('refuses secret (T2) data', async () => {
    const { run, calls } = setup({ deviceReady: true })
    const secret = { ...publicTask, tier: 'T2' } as unknown as AiTask<string, string>
    await expect(run(secret, 'x')).rejects.toThrow(/T2/)
    expect(calls).toHaveLength(0)
  })
})
