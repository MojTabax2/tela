import { z } from "zod";
import { WORLDS } from "./world.ts";

/**
 * Callable contracts shared by the web app and Functions.
 * Names carry a version suffix; breaking changes add a V2 instead of editing V1.
 */

export const SetWorldV1Request = z.object({
  /** Omit to apply the server default (used on a session's first sign-in). */
  world: z.enum(WORLDS).optional(),
});
export type SetWorldV1Request = z.infer<typeof SetWorldV1Request>;

export const SetWorldV1Response = z.object({
  world: z.enum(WORLDS),
  /** True when the claim changed and the client must refresh its ID token. */
  changed: z.boolean(),
  demoAvailable: z.boolean(),
});
export type SetWorldV1Response = z.infer<typeof SetWorldV1Response>;

export const CALLABLES = {
  setWorld: "setWorldV1",
} as const;
