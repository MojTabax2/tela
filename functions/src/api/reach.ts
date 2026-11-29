import { HttpsError, onCall } from "firebase-functions/https";
import {
  bandOf,
  findRoutes,
  graphFromAdjacency,
  ProfileDoc,
  profileCompleteness,
  profileNameParts,
  reachUnlock,
  ReachV1Request,
  UNLOCKS,
  type ReachPersonV1,
  type ReachV1Response,
  type World,
} from "@tela/core";
import { CALLABLE_INVOKER, ENFORCE_APP_CHECK } from "../config.ts";
import { dbFor, worldOf } from "../lib/world.ts";

/** A routable edge: the owner's rating, whether it's faint, and how they know them (ConnectionType). */
type Edges = Record<string, { r: number; faint?: boolean; type?: string }>;
type Adjacency = Record<string, Edges>;

const CACHE_MS = 120_000;
const cache = new Map<World, { at: number; adj: Adjacency }>();

/** adj/{uid}.out → routable edges: other Tela users (u:) and public entities (e:). Private-only nodes (n:) don't route. */
function toEdges(out: unknown): Edges {
  const edges: Edges = {};
  for (const [key, v] of Object.entries((out ?? {}) as Record<string, { r?: unknown; faint?: unknown; type?: unknown }>)) {
    if (typeof v?.r !== "number") continue;
    const edge = { r: v.r, ...(v.faint === true ? { faint: true } : {}), ...(typeof v.type === "string" ? { type: v.type } : {}) };
    if (key.startsWith("u:")) edges[key.slice(2)] = edge;
    else if (key.startsWith("e:")) edges[key] = edge;
  }
  return edges;
}

/** The whole world's routing graph, cached briefly per instance (1,000 people ≈ 1,000 small reads). */
async function loadAdjacency(world: World): Promise<Adjacency> {
  const hit = cache.get(world);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.adj;
  const snap = await dbFor(world).collection("adj").get();
  const adj: Adjacency = {};
  for (const d of snap.docs) adj[d.id] = toEdges(d.get("out"));
  cache.set(world, { at: Date.now(), adj });
  return adj;
}

/**
 * Reach (docs/04-connection-algorithm.md): the top introduction chains from the caller
 * to a Tela user or a public entity. Runs on everyone's private ratings server-side and
 * returns only bands for other people's hops (your own first-hop rating is yours).
 */
export const reachV1 = onCall(
  { enforceAppCheck: ENFORCE_APP_CHECK, memory: "512MiB", invoker: CALLABLE_INVOKER },
  async (request): Promise<ReachV1Response> => {
    const uid = request.auth?.uid;
    if (!uid) throw new HttpsError("unauthenticated", "Sign in first.");
    const parsed = ReachV1Request.safeParse(request.data ?? {});
    if (!parsed.success) throw new HttpsError("invalid-argument", "Invalid request.", parsed.error.issues);
    const target = parsed.data.target;
    if (target === uid) throw new HttpsError("invalid-argument", "That's you.");

    const world = worldOf(request);
    const db = dbFor(world);

    // Soft unlock, re-checked server-side (always open in the demo world).
    if (world === "real") {
      const [profileSnap, peopleAgg] = await Promise.all([
        db.doc(`users/${uid}`).get(),
        db.collection(`users/${uid}/nodes`).where("kind", "==", "person").count().get(),
      ]);
      const score = profileCompleteness(ProfileDoc.safeParse(profileSnap.data() ?? {}).data).score;
      if (!reachUnlock(score, peopleAgg.data().count).unlocked) {
        throw new HttpsError(
          "failed-precondition",
          `Reach unlocks when your star is ${UNLOCKS.reach.profile}% lit and ${UNLOCKS.reach.people} people are on your map.`,
        );
      }
    }

    // Graph: cached world + your own latest links (+ how the demo template rates you).
    const cached = await loadAdjacency(world);
    const adjacency: Adjacency = { ...cached, [uid]: toEdges((await db.doc(`adj/${uid}`).get()).get("out")) };
    if (world === "demo") {
      const inRatings = ((await db.doc("demoTemplate/you").get()).get("inRatings") ?? {}) as Record<string, number>;
      for (const [from, r] of Object.entries(inRatings)) {
        adjacency[from] = { ...adjacency[from], [uid]: { r } }; // copy: never mutate the cache
      }
    }

    const started = performance.now();
    const result = findRoutes(graphFromAdjacency(adjacency), uid, target, { top: 3 });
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
  },
);
