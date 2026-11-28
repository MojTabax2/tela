/**
 * A "world" is the dataset a session is bound to.
 * - real: the (default) Firestore database, which holds real users only.
 * - demo: the named database "demo", a synthetic network that is deleted after the hackathon.
 *
 * The world travels in a custom auth claim, so the client, the security rules and
 * the Functions all agree on it without trusting anything the client sends.
 */
export const WORLDS = ["real", "demo"] as const;
export type World = (typeof WORLDS)[number];

export const WORLD_CLAIM = "world";

/** Firestore database id for each world. */
export const DATABASE_ID: Readonly<Record<World, string>> = {
  real: "(default)",
  demo: "demo",
};

export function isWorld(value: unknown): value is World {
  return typeof value === "string" && (WORLDS as readonly string[]).includes(value);
}

/** Reads the world from decoded token claims. A missing or invalid claim means "real". */
export function worldFromClaims(claims: Record<string, unknown> | undefined | null): World {
  const value = claims?.[WORLD_CLAIM];
  return isWorld(value) ? value : "real";
}

/** True when the claims carry an explicit world, i.e. the session has been initialized. */
export function hasWorldClaim(claims: Record<string, unknown> | undefined | null): boolean {
  return isWorld(claims?.[WORLD_CLAIM]);
}
