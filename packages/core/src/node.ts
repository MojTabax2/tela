import { z } from "zod";
import {
  CONNECTION_TYPES,
  FAMILY_SUBTYPES,
  LINK_STATUSES,
  PLACE_TYPES,
  type ConnectionType,
  type PlaceType,
} from "./domain.ts";
import { displayName, ISO_DATE, NAME_PART_MAX, Social, splitName } from "./profile.ts";
import { NodeTrait } from "./traits.ts";

export { NodeTrait };
import { VALUE_MAX, VALUE_MIN } from "./value.ts";

export const Contact = z.object({
  kind: z.enum(["email", "phone"]),
  value: z.string().trim().min(3).max(120),
  verified: z.boolean().optional(),
});
export type Contact = z.infer<typeof Contact>;

/** Where a node came from. "profile": mirrored from your own profile (your workplace). */
/** "news": added because your own news mentioned them ("Just got engaged to Mat"). */
export const NODE_SOURCES = ["manual", "linkedin", "backfill", "seed", "profile", "news", "qr"] as const;

const NodeBase = z.object({
  name: z.string().trim().min(1).max(120),
  /** Closeness: how close you are (0.5–10). The map's distance from you. */
  value: z.number().min(VALUE_MIN).max(VALUE_MAX),
  /** Why the closeness is what it is (the quiet suggestion's reason, if kept). */
  valueReason: z.string().max(200).optional(),
  /**
   * Gravity: how much pull they have (network, influence, doors they can open), 0.5–10.
   * Optional (unrated until you or the suggestion set it). Private to you, like closeness.
   */
  gravity: z.number().min(VALUE_MIN).max(VALUE_MAX).optional(),
  gravityReason: z.string().max(200).optional(),
  description: z.string().max(2000).optional(),
  traits: z.array(NodeTrait).max(50).default([]),
  socials: z.array(Social).max(6).default([]),
  newsPull: z.boolean().default(false),
  linkedUid: z.string().optional(),
  linkStatus: z.enum(LINK_STATUSES).default("none"),
  /**
   * Set by Functions after they declined your request: your closeness for them can't go above it
   * until you're connected (docs/03 §4). Rules keep it server-only.
   */
  cap: z.number().min(VALUE_MIN).max(VALUE_MAX).optional(),
  /**
   * Your secret crush on them ("secret"), or it's mutual ("mutual"). Written only by Functions on
   * your own star (owner-only), so the map can show it to you; nobody else ever sees it.
   */
  crush: z.enum(["secret", "mutual"]).optional(),
  /**
   * "partner" when you've both marked each other Partner on Tela (the filled heart). Written only
   * by Functions, from both sides' stars; a one-sided Partner gets the ring without the heart.
   */
  bond: z.literal("partner").optional(),
  publicEntityId: z.string().optional(),
  hidden: z.boolean().default(false),
  source: z.enum(NODE_SOURCES).default("manual"),
});

export const PersonNode = NodeBase.extend({
  kind: z.literal("person"),
  firstName: z.string().trim().min(1).max(NAME_PART_MAX),
  /** Optional, but it's what search and matching to Tela profiles lean on. */
  lastName: z.string().trim().max(NAME_PART_MAX).optional(),
  /** What they do, e.g. "Partner at a16z". Feeds the gravity suggestion and Reach explanations. */
  role: z.string().trim().max(100).optional(),
  type: z.enum(CONNECTION_TYPES),
  subtype: z.enum(FAMILY_SUBTYPES).optional(),
  contacts: z.array(Contact).max(6).default([]),
  dob: z.string().regex(ISO_DATE).optional(),
  /** Attached through a place (you → Acme Corp → Dean). */
  placeId: z.string().optional(),
});
export type PersonNode = z.infer<typeof PersonNode>;

export const PlaceNode = NodeBase.extend({
  kind: z.literal("place"),
  type: z.enum(PLACE_TYPES),
  website: z.string().trim().max(300).optional(),
});
export type PlaceNode = z.infer<typeof PlaceNode>;

/** users/{uid}/nodes/{nodeId}. Owner-only; traits, description and value never leave it. */
export const MapNode = z.discriminatedUnion("kind", [PersonNode, PlaceNode]);
export type MapNode = z.infer<typeof MapNode>;
export type MapNodeInput = z.input<typeof MapNode>;

/**
 * Reads a stored node, upgrading older shapes first: people saved before first/last
 * names existed get them split from `name`; `name` is always the display name.
 * Use this (not MapNode.parse) for anything read from Firestore.
 */
export function parseMapNode(raw: unknown): ReturnType<typeof MapNode.safeParse> {
  if (raw && typeof raw === "object" && (raw as { kind?: unknown }).kind === "person") {
    const d = raw as { name?: unknown; firstName?: unknown; lastName?: unknown };
    if (typeof d.firstName !== "string" && typeof d.name === "string") {
      raw = { ...d, ...splitName(d.name) };
    } else if (typeof d.firstName === "string" && typeof d.name !== "string") {
      raw = { ...d, name: displayName(d.firstName, typeof d.lastName === "string" ? d.lastName : undefined) };
    }
  }
  return MapNode.safeParse(raw);
}

/* ---------- sectors: where a node sits on the map ---------- */

export const SECTORS = ["family", "friends", "work", "community"] as const;
export type Sector = (typeof SECTORS)[number];

const PERSON_SECTOR: Readonly<Record<ConnectionType, Sector>> = {
  partner: "family",
  ex: "friends",
  family: "family",
  close_friend: "friends",
  friend: "friends",
  acquaintance: "friends",
  coworker: "work",
  business_partner: "work",
  client: "work",
  mentor: "work",
  linkedin: "work",
  classmate: "community",
  neighbor: "community",
};

const PLACE_SECTOR: Readonly<Record<PlaceType, Sector>> = {
  home: "family",
  family_event: "family",
  work: "work",
  work_event: "work",
  linkedin: "work",
  school: "community",
  conference: "community",
  community: "community",
  other: "community",
};

/** The map sector a node belongs to, from its connection or place type. */
export function sectorOf(node: Pick<MapNode, "kind" | "type">): Sector {
  return node.kind === "person"
    ? PERSON_SECTOR[node.type as ConnectionType]
    : PLACE_SECTOR[node.type as PlaceType];
}

export const CONNECTION_LABELS: Readonly<Record<ConnectionType, string>> = {
  partner: "Partner",
  ex: "Ex",
  family: "Family",
  close_friend: "Close friend",
  friend: "Friend",
  coworker: "Coworker",
  business_partner: "Business partner",
  client: "Client",
  mentor: "Mentor / mentee",
  classmate: "Classmate",
  neighbor: "Neighbor",
  acquaintance: "Acquaintance",
  linkedin: "LinkedIn",
};

export const PLACE_LABELS: Readonly<Record<PlaceType, string>> = {
  work: "Work",
  home: "Home",
  school: "School",
  conference: "Conference",
  work_event: "Work event",
  family_event: "Family event",
  community: "Community / club",
  linkedin: "LinkedIn",
  other: "Other",
};
