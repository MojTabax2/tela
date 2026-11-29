import { HttpsError, onCall } from "firebase-functions/https";
import {
  bandOf,
  findRoutes,
  graphFromAdjacency,
  ProfileDoc,
  profileCompleteness,
  reachUnlock,
  ReachIdeasV1Request,
  type ReachIdeaV1,
  type ReachIdeasV1Response,
} from "@tela/core";
import { CALLABLE_INVOKER, ENFORCE_APP_CHECK } from "../config.ts";
import type { Adjacency } from "../lib/adjacency.ts";
import { reachAdjacency } from "../lib/reachRoutes.ts";
import { dbFor, worldOf } from "../lib/world.ts";

/** A small seeded shuffle, so the same person sees the same picks all day. */
function seeded(seed: string): () => number {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}
const shuffle = <T>(xs: readonly T[], rnd: () => number): T[] => {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
};

/** People with real pull: at least two people rate their gravity, averaging 7.5 or more. */
export function notablePeople(adjacency: Adjacency, uid: string): string[] {
  const g = new Map<string, number[]>();
  for (const [from, out] of Object.entries(adjacency)) {
    if (from === uid) continue;
    for (const [to, e] of Object.entries(out)) if (e.g != null && !to.startsWith("e:") && to !== uid) g.set(to, [...(g.get(to) ?? []), e.g]);
  }
  return [...g.entries()].filter(([, gs]) => gs.length >= 2 && gs.reduce((s, x) => s + x, 0) / gs.length >= 7.5).map(([id]) => id);
}

/**
 * Reach ideas (docs/04 §8): up to three interesting people beyond your map you could reach,
 * picked fresh each day: public figures, and people on Tela with real pull. Same privacy as
 * Reach itself: you see the number of intros and the weakest band, never anyone's ratings.
 */
export const reachIdeasV1 = onCall(
  { enforceAppCheck: ENFORCE_APP_CHECK, memory: "512MiB", invoker: CALLABLE_INVOKER },
  async (request): Promise<ReachIdeasV1Response> => {
    const uid = request.auth?.uid;
    if (!uid) throw new HttpsError("unauthenticated", "Sign in first.");
    const parsed = ReachIdeasV1Request.safeParse(request.data ?? {});
    if (!parsed.success) throw new HttpsError("invalid-argument", "Invalid request.", parsed.error.issues);
    const { day } = parsed.data;
    const world = worldOf(request);
    const db = dbFor(world);

    if (world === "real") {
      const [profileSnap, peopleAgg] = await Promise.all([
        db.doc(`users/${uid}`).get(),
        db.collection(`users/${uid}/nodes`).where("kind", "==", "person").count().get(),
      ]);
      const score = profileCompleteness(ProfileDoc.safeParse(profileSnap.data() ?? {}).data).score;
      if (!reachUnlock(score, peopleAgg.data().count).unlocked) return { day, ideas: [] };
    }

    const adjacency = await reachAdjacency(world, uid);
    const mine = adjacency[uid] ?? {};
    const graph = graphFromAdjacency(adjacency);
    const rnd = seeded(`${uid}|${day}`);

    const entitySnaps = (await db.collection("entities").get()).docs.filter((d) => d.get("kind") !== "org");
    const people = shuffle(notablePeople(adjacency, uid).filter((id) => !(id in mine)), rnd).slice(0, 24);
    const entities = shuffle(entitySnaps, rnd);

    // Best single route to each candidate (two or more intros: someone you don't already know).
    const routeTo = (target: string) => {
      const r = findRoutes(graph, uid, target, { top: 1 }).routes[0];
      return r && r.hops.length >= 2 ? r : null;
    };
    const picks: Array<{ target: string; route: NonNullable<ReturnType<typeof routeTo>> }> = [];
    for (const d of entities) {
      if (picks.length >= 2) break;
      const route = routeTo(`e:${d.id}`);
      if (route) picks.push({ target: `e:${d.id}`, route });
    }
    // One strong path to someone with pull, when there is one; then fill up.
    const viable = people.map((id) => ({ target: id, route: routeTo(id) })).filter((x): x is (typeof picks)[number] => !!x.route);
    const strong = viable.find((x) => bandOf(x.route.hops[x.route.weakest]!.strength) === "strong");
    for (const x of [...(strong ? [strong] : []), ...viable]) {
      if (picks.length >= 3) break;
      if (!picks.some((p) => p.target === x.target)) picks.push(x);
    }

    const ideas: ReachIdeaV1[] = [];
    for (const p of shuffle(picks, rnd)) {
      const isEntity = p.target.startsWith("e:");
      const d = isEntity ? entitySnaps.find((e) => `e:${e.id}` === p.target)?.data() : (await db.doc(`users/${p.target}`).get()).data();
      if (!d) continue;
      const work = d.work as { company?: string; title?: string } | undefined;
      const role = (d.role as string | undefined) ?? (work?.title && work.company ? `${work.title} at ${work.company}` : undefined);
      ideas.push({
        target: p.target,
        name: String(d.name ?? "Someone on Tela"),
        ...(role ? { role } : {}),
        kind: isEntity ? "entity" : "person",
        ...(typeof d.headline === "string" ? { headline: d.headline } : {}),
        hops: p.route.hops.length,
        probability: p.route.probability,
        weakest: bandOf(p.route.hops[p.route.weakest]!.strength),
      });
    }
    return { day, ideas };
  },
);
