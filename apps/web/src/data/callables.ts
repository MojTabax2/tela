import { httpsCallable } from 'firebase/functions'
import {
  CALLABLES,
  ConnectV1Response,
  ExpandV1Response,
  RespondV1Response,
  type ConnectV1Request,
  type ExpandV1Request,
  type RespondV1Request,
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

export async function callConnect(request: ConnectV1Request): Promise<ConnectV1Response> {
  const fn = httpsCallable<ConnectV1Request, unknown>(functions, CALLABLES.connect, { timeout: 30_000 })
  return ConnectV1Response.parse((await fn(request)).data)
}

export async function callRespond(request: RespondV1Request): Promise<RespondV1Response> {
  const fn = httpsCallable<RespondV1Request, unknown>(functions, CALLABLES.respond, { timeout: 30_000 })
  return RespondV1Response.parse((await fn(request)).data)
}

export async function callExpand(request: ExpandV1Request): Promise<ExpandV1Response> {
  const fn = httpsCallable<ExpandV1Request, unknown>(functions, CALLABLES.expand, { timeout: 30_000 })
  return ExpandV1Response.parse((await fn(request)).data)
}
