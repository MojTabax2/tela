/**
 * Reach: the most likely chain of warm introductions from `source` to `target`
 * (docs/04-connection-algorithm.md, calibrated by docs/reach-calibration.mjs).
 *
 * - Hop strength s(u→v) = r_uv^α · r_vu^(1−α) when both ratings exist,
 *   κ · (the one that exists) otherwise, × 0.8 while the link is faint.
 * - Pass-through p(s) = 1 / (1 + e^(−k(s − s0))).
 * - Friction λ per handoff: P(route) = Π p(s_i) · λ^(hops − 1).
 * - cost(u→v) = −ln(p · λ) ≥ 0, so most-likely = cheapest. One reverse, hop-limited
 *   Bellman–Ford from the target (exact under the hop cap), then the best route per
 *   distinct first ask (who you message first).
 * Pure TS: no Firebase, no Node-only APIs.
 */

export const REACH = {
  ALPHA: 0.4,
  KAPPA: 0.85,
  FAINT: 0.8,
  K: 0.9,
  S0: 5,
  LAMBDA: 0.85,
  MAX_HOPS: 6,
} as const;

export type ReachBand = "strong" | "good" | "fair" | "weak";

/**
 * Bands follow doc 04 §6 (Strong: p ≥ 85%, Good: 50–85%), with the doc's "weak" range
 * split at p = 25% into fair / weak. In strength terms: strong ≥ ~6.9, good ≥ 5, fair ≥ ~3.8.
 */
export function bandOf(strength: number): ReachBand {
  const p = passThrough(strength);
  return p >= 0.85 ? "strong" : p >= 0.5 ? "good" : p >= 0.25 ? "fair" : "weak";
}

/** Strength of the hop u→v from u's rating of v and v's rating of u. 0 when neither is known. */
export function hopStrength(rUV: number | undefined, rVU: number | undefined, faint = false): number {
  let s: number;
  if (rUV != null && rVU != null) s = rUV ** REACH.ALPHA * rVU ** (1 - REACH.ALPHA);
  else if (rUV != null || rVU != null) s = REACH.KAPPA * (rUV ?? rVU)!;
  else return 0;
  return faint ? s * REACH.FAINT : s;
}

/** Probability that one person passes the ask along, given hop strength. */
export function passThrough(strength: number): number {
  return 1 / (1 + Math.exp(-REACH.K * (strength - REACH.S0)));
}

/** Directed ratings graph. ids are opaque strings (e.g. a uid, or "e:sergey-brin" for a public entity). */
export interface ReachGraph {
  /** Out-neighbours of `id` with the owner's rating of them (0.5–10) and whether the link is faint. */
  out(id: string): Iterable<{ to: string; r: number; faint?: boolean }>;
  /** In-neighbours of `id`: who rates `id`, with their rating. Needed for the reverse search. */
  in(id: string): Iterable<{ from: string; r: number; faint?: boolean }>;
  /** rating of b by a, if any */
  rating(a: string, b: string): number | undefined;
}

export interface ReachHop {
  from: string;
  to: string;
  strength: number;
  band: ReachBand;
  p: number;
}

export interface ReachRoute {
  path: string[];
  hops: ReachHop[];
  probability: number;
  /** index into hops of the weakest hop */
  weakest: number;
}

export interface ReachResult {
  routes: ReachRoute[];
  overall: number;
  /** number of distinct nodes the search touched */
  searched: number;
}

interface Entry {
  cost: number;
  /** Next node toward the target (null at the target). */
  next: string | null;
  /** Layer the entry was set in; `next`'s entry lives in layer − 1. */
  layer: number;
}

/**
 * Top routes from `source` to `target`, best per first ask, most likely first.
 * `overall` ≈ chance at least one of the returned top routes works (treated as independent).
 */
export function findRoutes(
  graph: ReachGraph,
  source: string,
  target: string,
  opts: { maxHops?: number; top?: number } = {},
): ReachResult {
  const maxHops = Math.max(1, opts.maxHops ?? REACH.MAX_HOPS);
  const top = Math.max(1, opts.top ?? 3);
  if (source === target) return { routes: [], overall: 0, searched: 0 };

  const touched = new Set<string>([target]);

  // A link is faint if either direction says so.
  const faintBetween = (a: string, b: string): boolean => {
    for (const e of graph.out(a)) if (e.to === b) return !!e.faint;
    for (const e of graph.out(b)) if (e.to === a) return !!e.faint;
    return false;
  };
  const strengthOf = (u: string, v: string) => {
    const rUV = graph.rating(u, v);
    const rVU = graph.rating(v, u);
    if (rUV == null && rVU == null) return 0;
    return hopStrength(rUV, rVU, faintBetween(u, v));
  };
  const costOf = (strength: number) => -Math.log(passThrough(strength) * REACH.LAMBDA);
  const hopCost = (u: string, v: string): number => costOf(strengthOf(u, v));

  // Intermediaries must be able to pass the ask on: Tela users, i.e. people who rate someone.
  // (Public entities and private non-user nodes only ever appear as the target.)
  const userCache = new Map<string, boolean>();
  const isUser = (id: string): boolean => {
    let u = userCache.get(id);
    if (u === undefined) {
      u = false;
      for (const _ of graph.out(id)) {
        u = true;
        break;
      }
      userCache.set(id, u);
    }
    return u;
  };

  // Everyone linked to w in either direction.
  const neighbors = function* (w: string): Generator<string> {
    for (const e of graph.in(w)) yield e.from;
    for (const e of graph.out(w)) yield e.to;
  };

  // best[h]: cheapest v → … → target using ≤ h hops (source excluded as an intermediary).
  const tailHops = maxHops - 1;
  const best: Map<string, Entry>[] = [new Map([[target, { cost: 0, next: null, layer: 0 }]])];
  for (let h = 1; h <= tailHops; h++) {
    const prev = best[h - 1]!;
    const layer = new Map(prev);
    // Relax hop v → w. The edge in hand carries one rating and the link's faint flag;
    // the other direction is a single lookup (no scans, no string keys).
    const relax = (v: string, w: string, rVW: number | undefined, rWV: number | undefined, faint: boolean | undefined, base: number) => {
      touched.add(v);
      if (v === source || v === target || !isUser(v)) return;
      const c = base + costOf(hopStrength(rVW, rWV, !!faint));
      const cur = layer.get(v);
      if (cur === undefined || c < cur.cost) layer.set(v, { cost: c, next: w, layer: h });
    };
    for (const [w, { cost }] of prev) {
      for (const e of graph.in(w)) relax(e.from, w, e.r, graph.rating(w, e.from), e.faint, cost);
      for (const e of graph.out(w)) relax(e.to, w, graph.rating(e.to, w), e.r, e.faint, cost);
    }
    best.push(layer);
  }
  const last = best[tailHops]!;

  // Each possible first ask: anyone linked to the source.
  const firstAsks = new Set<string>();
  for (const n of neighbors(source)) if (n !== source) firstAsks.add(n);

  const candidates: { first: string; cost: number }[] = [];
  for (const n of firstAsks) {
    touched.add(n);
    const tail = last.get(n);
    if (!tail) continue;
    candidates.push({ first: n, cost: hopCost(source, n) + tail.cost });
  }
  candidates.sort((a, b) => a.cost - b.cost);

  const routes = candidates.slice(0, top).map(({ first }) => buildRoute(first));
  const overall = 1 - routes.reduce((q, r) => q * (1 - r.probability), 1);
  return { routes, overall, searched: touched.size };

  function buildRoute(first: string): ReachRoute {
    const path = [source, first];
    let entry = last.get(first)!;
    while (entry.next !== null) {
      const next: string = entry.next;
      path.push(next);
      entry = best[entry.layer - 1]!.get(next)!;
    }
    const hops: ReachHop[] = [];
    let probability = 1;
    let weakest = 0;
    for (let i = 0; i < path.length - 1; i++) {
      const from = path[i]!;
      const to = path[i + 1]!;
      const strength = strengthOf(from, to);
      const p = passThrough(strength);
      hops.push({ from, to, strength, band: bandOf(strength), p });
      probability *= p * (i > 0 ? REACH.LAMBDA : 1);
      if (p < hops[weakest]!.p) weakest = i;
    }
    return { path, hops, probability, weakest };
  }
}

/** Convenience: build a ReachGraph from adjacency maps { [owner]: { [to]: { r, faint? } } } (builds the in-index once). */
export function graphFromAdjacency(adj: Record<string, Record<string, { r: number; faint?: boolean }>>): ReachGraph {
  const outIdx = new Map<string, { to: string; r: number; faint?: boolean }[]>();
  const ratingIdx = new Map<string, Map<string, number>>();
  const inIdx = new Map<string, { from: string; r: number; faint?: boolean }[]>();
  for (const [from, edges] of Object.entries(adj)) {
    const list: { to: string; r: number; faint?: boolean }[] = [];
    for (const [to, { r, faint }] of Object.entries(edges)) {
      if (to === from) continue;
      list.push(faint ? { to, r, faint } : { to, r });
      let ins = inIdx.get(to);
      if (!ins) inIdx.set(to, (ins = []));
      ins.push(faint ? { from, r, faint } : { from, r });
    }
    outIdx.set(from, list);
    ratingIdx.set(from, new Map(list.map((e) => [e.to, e.r])));
  }
  const EMPTY: never[] = [];
  return {
    out: (id) => outIdx.get(id) ?? EMPTY,
    in: (id) => inIdx.get(id) ?? EMPTY,
    rating: (a, b) => ratingIdx.get(a)?.get(b),
  };
}
