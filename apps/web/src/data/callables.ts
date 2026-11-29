import { httpsCallable } from 'firebase/functions'
import {
  CALLABLES,
  EnterDemoV1Response,
  ReachV1Response,
  SetWorldV1Response,
  type EnterDemoV1Request,
  type ReachV1Request,
  type SetWorldV1Request,
} from '@tela/core'
import { functions } from '../firebase/app.ts'

/** Typed wrappers around callables. Responses are validated with the shared zod contracts. */

export async function callSetWorld(request: SetWorldV1Request): Promise<SetWorldV1Response> {
  const fn = httpsCallable<SetWorldV1Request, unknown>(functions, CALLABLES.setWorld)
  const result = await fn(request)
  return SetWorldV1Response.parse(result.data)
}

export async function callEnterDemo(request: EnterDemoV1Request = {}): Promise<EnterDemoV1Response> {
  const fn = httpsCallable<EnterDemoV1Request, unknown>(functions, CALLABLES.enterDemo, { timeout: 60_000 })
  const result = await fn(request)
  return EnterDemoV1Response.parse(result.data)
}

export async function callReach(request: ReachV1Request): Promise<ReachV1Response> {
  const fn = httpsCallable<ReachV1Request, unknown>(functions, CALLABLES.reach, { timeout: 30_000 })
  const result = await fn(request)
  return ReachV1Response.parse(result.data)
}
