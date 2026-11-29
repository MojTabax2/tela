import type { MapNode } from "./node.ts";

/**
 * Gravity vs closeness. Closeness answers "will they help me?"; gravity answers
 * "how far can their help go?". High gravity + low closeness = a relationship worth
 * warming up (the weak-ties insight, made actionable).
 */
export const WARM_UP = { minGravity: 7, maxCloseness: 4 } as const;

export interface WarmUpPick<T> {
  item: T;
  gravity: number;
  closeness: number;
  /** gravity − closeness: how much untapped pull there is. */
  gap: number;
}

/** People with a lot of pull you're not close to yet, most untapped first. */
export function warmUpCandidates<T extends { node: MapNode }>(items: readonly T[], limit = 3): WarmUpPick<T>[] {
  return items
    .filter((i) => i.node.kind === "person" && i.node.gravity != null)
    .map((i) => ({ item: i, gravity: i.node.gravity!, closeness: i.node.value, gap: i.node.gravity! - i.node.value }))
    .filter((p) => p.gravity >= WARM_UP.minGravity && p.closeness <= WARM_UP.maxCloseness)
    .sort((a, b) => b.gap - a.gap || b.gravity - a.gravity)
    .slice(0, limit);
}

/** Plain-language band for a gravity value (cards, tooltips). */
export function gravityWord(g: number): string {
  return g >= 8.5 ? "opens big doors" : g >= 7 ? "very connected" : g >= 5 ? "well connected" : g >= 3 ? "some pull" : "little pull";
}
