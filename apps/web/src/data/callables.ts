import { httpsCallable } from 'firebase/functions'
import {
  CALLABLES,
  ConnectV1Response,
  CrushV1Response,
  type CrushV1Request,
  ExpandV1Response,
  FindV1Response,
  ProfileV1Response,
  QrConnectV1Response,
  QrV1Response,
  type FindV1Request,
  type ProfileV1Request,
  type QrConnectV1Request,
  type QrV1Request,
  RespondV1Response,
  type ConnectV1Request,
  type ExpandV1Request,
  type RespondV1Request,
  EnterDemoV1Response,
  ReachV1Response,
  ReachIdeasV1Response,
  type ReachIdeasV1Request,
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

export async function callProfile(request: ProfileV1Request): Promise<ProfileV1Response> {
  const fn = httpsCallable<ProfileV1Request, unknown>(functions, CALLABLES.profile, { timeout: 30_000 })
  return ProfileV1Response.parse((await fn(request)).data)
}

export async function callFind(request: FindV1Request): Promise<FindV1Response> {
  const fn = httpsCallable<FindV1Request, unknown>(functions, CALLABLES.find, { timeout: 30_000 })
  return FindV1Response.parse((await fn(request)).data)
}

export async function callQr(request: QrV1Request = {}): Promise<QrV1Response> {
  const fn = httpsCallable<QrV1Request, unknown>(functions, CALLABLES.qr)
  return QrV1Response.parse((await fn(request)).data)
}

export async function callQrConnect(request: QrConnectV1Request): Promise<QrConnectV1Response> {
  const fn = httpsCallable<QrConnectV1Request, unknown>(functions, CALLABLES.qrConnect, { timeout: 30_000 })
  return QrConnectV1Response.parse((await fn(request)).data)
}

export async function callCrush(request: CrushV1Request): Promise<CrushV1Response> {
  const fn = httpsCallable<CrushV1Request, unknown>(functions, CALLABLES.crush)
  return CrushV1Response.parse((await fn(request)).data)
}

export async function callReachIdeas(request: ReachIdeasV1Request): Promise<ReachIdeasV1Response> {
  const fn = httpsCallable<ReachIdeasV1Request, unknown>(functions, CALLABLES.reachIdeas, { timeout: 30_000 })
  const result = await fn(request)
  return ReachIdeasV1Response.parse(result.data)
}
