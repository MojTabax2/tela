import type { z } from 'zod'
import type { DataTier } from '@tela/core'

/**
 * An AI task declares its data tier; the router decides where it may run.
 * T2 (secret) is excluded at the type level and rejected again at runtime.
 */
export interface AiTask<I, O> {
  id: string
  label: string
  tier: Exclude<DataTier, 'T2'>
  /** T0 only: research the public web with Google Search grounding (cloud only). */
  grounded?: boolean
  system?: string
  /** Structured output. Without it the answer is plain text. */
  output?: z.ZodType<O>
  /** Reshapes the parsed JSON before `output` validates it (grounded answers can't be held to a schema). */
  coerce?(raw: unknown): unknown
  prompt(input: I): string
  /** T1: names of the user's people in this prompt, pseudonymized before any cloud call. */
  entities?(input: I): string[]
}
