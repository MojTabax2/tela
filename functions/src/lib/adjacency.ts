import type { World } from "@tela/core";
import { dbFor } from "./world.ts";

/** A routable edge: the owner's rating, whether it's faint, and how they know them (ConnectionType). */
export type Edges = Record<string, { r: number; faint?: boolean; type?: string; g?: number }>;
export type Adjacency = Record<string, Edges>;

const CACHE_MS = 120_000;
const cache = new Map<World, { at: number; adj: Adjacency }>();

/** adj/{uid}.out → routable edges: other Tela users (u:) and public entities (e:). Private-only nodes (n:) don't route. */
export function toEdges(out: unknown): Edges {
  const edges: Edges = {};
  for (const [key, v] of Object.entries((out ?? {}) as Record<string, { r?: unknown; faint?: unknown; type?: unknown; g?: unknown }>)) {
    if (typeof v?.r !== "number") continue;
    const edge = {
      r: v.r,
      ...(v.faint === true ? { faint: true } : {}),
      ...(typeof v.type === "string" ? { type: v.type } : {}),
      ...(typeof v.g === "number" ? { g: v.g } : {}),
    };
    if (key.startsWith("u:")) edges[key.slice(2)] = edge;
    else if (key.startsWith("e:")) edges[key] = edge;
  }
  return edges;
}

/** The whole world's routing graph, cached briefly per instance (1,000 people ≈ 1,000 small reads). */
export async function loadAdjacency(world: World): Promise<Adjacency> {
  const hit = cache.get(world);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.adj;
  const snap = await dbFor(world).collection("adj").get();
  const adj: Adjacency = {};
  for (const d of snap.docs) adj[d.id] = toEdges(d.get("out"));
  cache.set(world, { at: Date.now(), adj });
  return adj;
}

/**
 * The graph as one caller may route through it. In the demo world that's the synthetic network
 * ("demo-" ids), public figures and the caller only: every judge's demo map is built from the same
 * template, so other real accounts would otherwise bridge the story's people (and show their
 * names on your routes). The real world is unchanged.
 */
export function forCaller(world: World, adj: Adjacency, uid: string): Adjacency {
  if (world !== "demo") return adj;
  const keep = (id: string) => id === uid || id.startsWith("demo-") || id.startsWith("e:");
  const out: Adjacency = {};
  for (const [from, edges] of Object.entries(adj)) {
    if (!keep(from)) continue;
    const row: Edges = {};
    for (const [to, e] of Object.entries(edges)) if (keep(to)) row[to] = e;
    out[from] = row;
  }
  return out;
}

/** Drop the cache after this instance changes links (accepting a request), so the next read sees it. */
export function invalidateAdjacency(world: World): void {
  cache.delete(world);
}
