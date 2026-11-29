import { HttpsError } from "firebase-functions/https";
import { bandOf, findRoutes, graphFromAdjacency, ProfileDoc, profileNameParts, type ReachPersonV1, type ReachV1Response, type World } from "@tela/core";
import { forCaller, loadAdjacency, toEdges, type Adjacency } from "./adjacency.ts";
import { dbFor } from "./world.ts";

/**
 * The top introduction chains from `uid` to `target` (a Tela user or "e:<entity>"), with
 * names for everyone on them. Only bands for other people's hops; your own first-hop
 * rating is yours. Shared by Reach and by profile views ("how you're connected").
 */
/** The routing graph as `uid` sees it: the cached world + your own latest links (+ how the demo template rates you). */
export async function reachAdjacency(world: World, uid: string): Promise<Adjacency> {
  const db = dbFor(world);
  const cached = forCaller(world, await loadAdjacency(world), uid);
  const adjacency: Adjacency = { ...cached, [uid]: toEdges((await db.doc(`adj/${uid}`).get()).get("out")) };
  if (world === "demo") {
    const inRatings = ((await db.doc("demoTemplate/you").get()).get("inRatings") ?? {}) as Record<string, number>;
    for (const [from, r] of Object.entries(inRatings)) {
      adjacency[from] = { ...adjacency[from], [uid]: { r } }; // copy: never mutate the cache
    }
  }
  return adjacency;
}

export async function computeReach(world: World, uid: string, target: string, top: number): Promise<ReachV1Response> {
  const db = dbFor(world);
  const adjacency = await reachAdjacency(world, uid);

  const started = performance.now();
  const result = findRoutes(graphFromAdjacency(adjacency), uid, target, { top });
  const ms = Math.round(performance.now() - started);

  // Names for everyone on the routes (and the target).
  const mine = adjacency[uid] ?? {};
  const ids = new Set<string>([target, ...result.routes.flatMap((r) => r.path)]);
  const people: Record<string, ReachPersonV1> = {};
  const userIds = [...ids].filter((id) => id !== uid && !id.startsWith("e:"));
  const entityIds = [...ids].filter((id) => id.startsWith("e:"));
  const [userSnaps, entitySnaps] = await Promise.all([
    userIds.length ? db.getAll(...userIds.map((id) => db.doc(`users/${id}`))) : Promise.resolve([]),
    entityIds.length ? db.getAll(...entityIds.map((id) => db.doc(`entities/${id.slice(2)}`))) : Promise.resolve([]),
  ]);
  // Demo family members carry your last name ("Hedy {{you.lastName}}").
  const myLast = profileNameParts(ProfileDoc.safeParse((await db.doc(`users/${uid}`).get()).data() ?? {}).data).lastName ?? "";
  const personalize = (name: string) => name.replaceAll("{{you.lastName}}", myLast).replace(/\s+/g, " ").trim();
  people[uid] = { id: uid, name: "You", kind: "you", onYourMap: false };
  for (const s of userSnaps) {
    const d = s.data() ?? {};
    const work = d.work as { company?: string; title?: string } | undefined;
    const role = (d.role as string | undefined) ?? (work?.title && work.company ? `${work.title} at ${work.company}` : work?.company);
    people[s.id] = { id: s.id, name: personalize((d.name as string | undefined) ?? "A Tela member"), ...(role ? { role } : {}), kind: "person", onYourMap: s.id in mine };
  }
  for (const s of entitySnaps) {
    const d = s.data() ?? {};
    const id = `e:${s.id}`;
    people[id] = { id, name: (d.name as string | undefined) ?? s.id, ...(d.role ? { role: d.role as string } : {}), kind: "entity", onYourMap: id in mine };
  }
  const targetPerson = people[target];
  if (!targetPerson) throw new HttpsError("not-found", "We couldn't find that person.");

  return {
    target: targetPerson,
    people,
    routes: result.routes.map((r) => ({
      path: r.path,
      probability: r.probability,
      weakest: r.weakest,
      hops: r.hops.map((h, i) => {
        const type = adjacency[h.from]?.[h.to]?.type;
        return {
          from: h.from,
          to: h.to,
          band: bandOf(h.strength),
          ...(i === 0 && mine[h.to] ? { yours: mine[h.to]!.r } : {}),
          ...(type ? { type } : {}),
        };
      }),
    })),
    overall: result.overall,
    searched: result.searched,
    ms,
  };
}
