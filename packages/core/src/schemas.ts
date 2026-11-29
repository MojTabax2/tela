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

/** Demo mode: set up your place in the demo world (idempotent), or rebuild it with reset. */
export const EnterDemoV1Request = z.object({ reset: z.boolean().optional() });
export type EnterDemoV1Request = z.infer<typeof EnterDemoV1Request>;

export const EnterDemoV1Response = z.object({
  /** Your real profile was copied into the demo world (first entry). */
  profileCopied: z.boolean(),
  /** Template people and places added to your demo map. */
  nodesCreated: z.number(),
  /** True when you still need to finish onboarding in the demo world. */
  needsOnboarding: z.boolean(),
});
export type EnterDemoV1Response = z.infer<typeof EnterDemoV1Response>;

/** Reach: the warmest chains of introductions from you to a target. */
export const ReachV1Request = z.object({
  /** A Tela user id, or "e:<entityId>" for a public figure. */
  target: z.string().min(1).max(200),
});
export type ReachV1Request = z.infer<typeof ReachV1Request>;

export const REACH_BANDS = ["strong", "good", "fair", "weak"] as const;

export const ReachPersonV1 = z.object({
  id: z.string(),
  name: z.string(),
  role: z.string().optional(),
  kind: z.enum(["you", "person", "entity"]),
  /** On your own map (a first hop). */
  onYourMap: z.boolean(),
});
export type ReachPersonV1 = z.infer<typeof ReachPersonV1>;

export const ReachHopV1 = z.object({
  from: z.string(),
  to: z.string(),
  /** Everyone else's ratings stay private: a band only. */
  band: z.enum(REACH_BANDS),
  /** Your own rating, on your first hop only. */
  yours: z.number().optional(),
  /** How `from` knows `to` (a ConnectionType, e.g. "close_friend"), when known. */
  type: z.string().optional(),
});
export type ReachHopV1 = z.infer<typeof ReachHopV1>;

export const ReachRouteV1 = z.object({
  path: z.array(z.string()),
  hops: z.array(ReachHopV1),
  /** Chance this chain of introductions works, 0–1. */
  probability: z.number(),
  /** Index of the weakest hop. */
  weakest: z.number(),
});
export type ReachRouteV1 = z.infer<typeof ReachRouteV1>;

export const ReachV1Response = z.object({
  target: ReachPersonV1,
  people: z.record(z.string(), ReachPersonV1),
  routes: z.array(ReachRouteV1),
  /** Chance at least one of the top routes works, 0–1. */
  overall: z.number(),
  /** People the search considered. */
  searched: z.number(),
  ms: z.number(),
});
export type ReachV1Response = z.infer<typeof ReachV1Response>;

export const CALLABLES = {
  setWorld: "setWorldV1",
  enterDemo: "enterDemoV1",
  reach: "reachV1",
} as const;
