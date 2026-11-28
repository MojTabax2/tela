import { httpsCallable } from 'firebase/functions'
import {
  CALLABLES,
  SetWorldV1Response,
  type SetWorldV1Request,
} from '@tela/core'
import { functions } from '../firebase/app.ts'

/** Typed wrappers around callables. Responses are validated with the shared zod contracts. */

export async function callSetWorld(request: SetWorldV1Request): Promise<SetWorldV1Response> {
  const fn = httpsCallable<SetWorldV1Request, unknown>(functions, CALLABLES.setWorld)
  const result = await fn(request)
  return SetWorldV1Response.parse(result.data)
}
