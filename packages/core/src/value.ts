import type { ConnectionType, FamilySubtype } from "./domain.ts";

/** Relationship values run 0.5–10 in 0.5 steps. 0.5 is reserved for imported weak ties (LinkedIn). */
export const VALUE_MIN = 0.5;
export const VALUE_MAX = 10;
export const VALUE_STEP = 0.5;
/** Lowest value a person can set by hand. */
export const VALUE_MANUAL_MIN = 1;

/** Clamp to [min, 10] and snap to the 0.5 grid. */
export function normalizeValue(value: number, min: number = VALUE_MIN): number {
  if (!Number.isFinite(value)) throw new RangeError(`value must be finite, got ${value}`);
  const snapped = Math.round(value / VALUE_STEP) * VALUE_STEP;
  return Math.min(VALUE_MAX, Math.max(min, snapped));
}

export function isValidValue(value: number): boolean {
  return (
    Number.isFinite(value) &&
    value >= VALUE_MIN &&
    value <= VALUE_MAX &&
    Number.isInteger(value / VALUE_STEP)
  );
}

/** Default value by connection type (docs/04-connection-algorithm.md §8). */
const TYPE_PRIOR: Readonly<Record<ConnectionType, number>> = {
  partner: 9.5,
  ex: 3,
  family: 8,
  close_friend: 8,
  business_partner: 6.5,
  mentor: 6.5,
  friend: 6,
  client: 5,
  coworker: 4.5,
  classmate: 4,
  neighbor: 3.5,
  acquaintance: 2.5,
  linkedin: 0.5,
};

const FAMILY_PRIOR: Readonly<Record<FamilySubtype, number>> = {
  parent: 9,
  child: 9,
  sibling: 8,
  grandparent: 8,
  extended: 5,
};

/** Starting suggestion before the on-device model adjusts it. */
export function valuePrior(type: ConnectionType, familySubtype?: FamilySubtype): number {
  if (type === "family" && familySubtype) return FAMILY_PRIOR[familySubtype];
  return TYPE_PRIOR[type];
}

/** Apply an AI-suggested delta (bounded to ±3) to a prior, staying in the manual range. */
export function applyValueDelta(prior: number, delta: number): number {
  const bounded = Math.max(-3, Math.min(3, delta));
  return normalizeValue(prior + bounded, VALUE_MANUAL_MIN);
}
