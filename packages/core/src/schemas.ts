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

/* ---------- G4: connections ---------- */

export const REQUEST_STATUSES = ["pending", "accepted", "declined"] as const;

/**
 * connectionRequests/{id}: "A has you on their map and wants to connect". Written only by
 * Functions; readable by `from` and `to`. Carries A's public card so B never reads A's profile.
 */
export const ConnectionRequest = z.object({
  from: z.string(),
  to: z.string(),
  fromName: z.string(),
  fromRole: z.string().optional(),
  fromCity: z.string().optional(),
  fromFact: z.string().optional(),
  /** How A describes B (ConnectionType). Never A's closeness, notes or traits. */
  connectionType: z.string(),
  fromNodeId: z.string().optional(),
  status: z.enum(REQUEST_STATUSES),
  /** "match": A connected from a "They're on Tela" chip; "backfill": A had you on their map before you joined. */
  via: z.enum(["match", "backfill"]),
  createdAt: z.string(),
});
export type ConnectionRequest = z.infer<typeof ConnectionRequest>;

/** Connect from a matched star (`nodeId`), or reach back to someone whose request you declined (`requestId`). */
export const ConnectV1Request = z.union([z.object({ nodeId: z.string().min(1).max(128) }), z.object({ requestId: z.string().min(1).max(200) })]);
export type ConnectV1Request = z.infer<typeof ConnectV1Request>;
export const ConnectV1Response = z.object({ status: z.enum(["sent", "connected"]) });
export type ConnectV1Response = z.infer<typeof ConnectV1Response>;

export const RespondV1Request = z.object({ requestId: z.string().min(1).max(200), accept: z.boolean() });
export type RespondV1Request = z.infer<typeof RespondV1Request>;
/** On accept: who they are, so the app can offer "Add Jean to your map" pre-filled. */
export const RespondV1Response = z.object({
  status: z.enum(REQUEST_STATUSES),
  person: z.object({ uid: z.string(), firstName: z.string(), lastName: z.string().optional(), role: z.string().optional(), connectionType: z.string() }).optional(),
});
export type RespondV1Response = z.infer<typeof RespondV1Response>;

/** A Tela user as someone else may see them: public card only, never values, notes or contacts. */
export const PublicPersonV1 = z.object({
  uid: z.string(),
  name: z.string(),
  role: z.string().optional(),
  city: z.string().optional(),
  bio: z.string().optional(),
  fact: z.string().optional(),
  interests: z.array(z.string()).default([]),
});
export type PublicPersonV1 = z.infer<typeof PublicPersonV1>;

export const EXPAND_MAX_DEPTH = 3;
export const ExpandV1Request = z.object({ uid: z.string().min(1).max(128) });
export type ExpandV1Request = z.infer<typeof ExpandV1Request>;
export const ExpandV1Response = z.object({
  person: PublicPersonV1,
  /** How many confirmed links from you to them (1 = on your map). */
  depth: z.number().int().min(1).max(EXPAND_MAX_DEPTH),
  /** Their confirmed Tela connections, each with the band of their link (no values). */
  connections: z.array(PublicPersonV1.extend({ band: z.enum(["strong", "good", "fair", "weak"]), onYourMap: z.boolean() })),
  /** Connections not shown (cap). */
  more: z.number().int(),
});
export type ExpandV1Response = z.infer<typeof ExpandV1Response>;

/* ---------- G4+: profiles, find, QR ---------- */

/** One piece of someone's own news, as their connections see it. */
export const PublicPostV1 = z.object({ text: z.string(), date: z.string(), major: z.boolean(), keep: z.string().optional() });
export type PublicPostV1 = z.infer<typeof PublicPostV1>;

export const ProfileV1Request = z.object({ uid: z.string().min(1).max(128) });
export type ProfileV1Request = z.infer<typeof ProfileV1Request>;
/**
 * Someone's profile as you may see it: the public card always; their traits and live news only
 * once you're connected; and the best chain from you to them ("how you're connected").
 */
export const ProfileV1Response = z.object({
  person: PublicPersonV1,
  relation: z.enum(["connected", "requested", "none"]),
  traits: z.array(z.object({ text: z.string(), sentiment: z.string().optional(), asOf: z.string().optional() })).default([]),
  posts: z.array(PublicPostV1).default([]),
  /** Best route from you (top 1), or null when you're not connected through anyone yet. */
  route: ReachV1Response.nullable(),
});
export type ProfileV1Response = z.infer<typeof ProfileV1Response>;

/** Search-to-add: at least 4 correct facts, no exceptions. Reveals only name and role. */
export const FindV1Request = z.object({
  firstName: z.string().trim().min(1).max(60),
  lastName: z.string().trim().max(60).optional(),
  email: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(40).optional(),
  dob: z.string().trim().max(10).optional(),
  social: z.object({ platform: z.string().max(30), handle: z.string().max(80) }).optional(),
});
export type FindV1Request = z.infer<typeof FindV1Request>;
export const FindV1Response = z.object({
  found: z.object({ uid: z.string(), name: z.string(), role: z.string().optional() }).nullable(),
  /** How many facts you gave (4 needed). */
  given: z.number().int(),
});
export type FindV1Response = z.infer<typeof FindV1Response>;

/** Your private connect code (QR). `rotate` makes a new one and retires the old. */
export const QrV1Request = z.object({ rotate: z.boolean().optional() });
export type QrV1Request = z.infer<typeof QrV1Request>;
export const QrV1Response = z.object({ token: z.string() });
export type QrV1Response = z.infer<typeof QrV1Response>;
export const QrConnectV1Request = z.object({ token: z.string().min(16).max(64) });
export type QrConnectV1Request = z.infer<typeof QrConnectV1Request>;
/** You're connected; `nodeId` is them on your map (rate how close you are). */
export const QrConnectV1Response = z.object({ nodeId: z.string(), name: z.string() });
export type QrConnectV1Response = z.infer<typeof QrConnectV1Response>;

/** Declines lower the requester's closeness cap: 7, then 5, then 3; below 5 only the decliner can reconnect. */
export const DECLINE = { firstCap: 7, step: 2, blockedBelow: 5, waitDays: 14 } as const;
export const capAfterDeclines = (n: number) => DECLINE.firstCap - DECLINE.step * Math.max(0, n - 1);

/** Secret crush on a linked Tela user (`on` omitted: just read your current state for them). */
export const CrushV1Request = z.object({ nodeId: z.string().min(1).max(128), on: z.boolean().optional() });
export type CrushV1Request = z.infer<typeof CrushV1Request>;
/** "mutual": both told; "unavailable": they have a confirmed partner; "secret": saved, silent; "off": none. */
export const CrushV1Response = z.object({ status: z.enum(["mutual", "unavailable", "secret", "off"]) });
export type CrushV1Response = z.infer<typeof CrushV1Response>;
export const CRUSH = { maxActive: 3, changeEveryHours: 24 } as const;

/**
 * Reach ideas: up to 3 interesting people you could reach, picked fresh each day (your local
 * date), each with how many warm intros it takes and how strong the weakest one is.
 */
export const ReachIdeasV1Request = z.object({ day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) });
export type ReachIdeasV1Request = z.infer<typeof ReachIdeasV1Request>;
export const ReachIdeaV1 = z.object({
  /** A Tela user id or "e:<entityId>": what Reach is opened with. */
  target: z.string(),
  name: z.string(),
  role: z.string().optional(),
  kind: z.enum(["person", "entity"]),
  /** How to name them in a sentence ("the President of France"), when it isn't their name. */
  headline: z.string().optional(),
  hops: z.number().int(),
  probability: z.number(),
  /** The weakest hop's band: "strong" means every intro on the way is strong. */
  weakest: z.enum(REACH_BANDS),
});
export type ReachIdeaV1 = z.infer<typeof ReachIdeaV1>;
export const ReachIdeasV1Response = z.object({ day: z.string(), ideas: z.array(ReachIdeaV1).max(3) });
export type ReachIdeasV1Response = z.infer<typeof ReachIdeasV1Response>;

export const CALLABLES = {
  setWorld: "setWorldV1",
  enterDemo: "enterDemoV1",
  reach: "reachV1",
  connect: "connectV1",
  respond: "respondV1",
  expand: "expandV1",
  profile: "profileV1",
  find: "findV1",
  qr: "qrV1",
  qrConnect: "qrConnectV1",
  crush: "crushV1",
  reachIdeas: "reachIdeasV1",
} as const;
