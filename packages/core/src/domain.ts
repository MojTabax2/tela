/** Node kinds on a user's map. */
export const NODE_KINDS = ["person", "place"] as const;
export type NodeKind = (typeof NODE_KINDS)[number];

/** Place types: kept short on purpose (docs/02-product-scope.md M2). */
export const PLACE_TYPES = [
  "work",
  "home",
  "school",
  "conference",
  "work_event",
  "family_event",
  "community",
  "linkedin",
  "other",
] as const;
export type PlaceType = (typeof PLACE_TYPES)[number];

/** Connection types for people. */
export const CONNECTION_TYPES = [
  "partner",
  "ex",
  "family",
  "close_friend",
  "friend",
  "coworker",
  "business_partner",
  "client",
  "mentor",
  "classmate",
  "neighbor",
  "acquaintance",
  "linkedin",
] as const;
export type ConnectionType = (typeof CONNECTION_TYPES)[number];

export const FAMILY_SUBTYPES = ["parent", "child", "sibling", "grandparent", "extended"] as const;
export type FamilySubtype = (typeof FAMILY_SUBTYPES)[number];

/** Link state between a node on my map and a real Tela profile. */
export const LINK_STATUSES = ["none", "suggested", "faint", "confirmed"] as const;
export type LinkStatus = (typeof LINK_STATUSES)[number];
