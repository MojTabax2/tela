import { HttpsError, onCall } from "firebase-functions/https";
import { bandOf, EXPAND_MAX_DEPTH, ExpandV1Request, hopStrength, ProfileDoc, type ExpandV1Response } from "@tela/core";
import { CALLABLE_INVOKER, ENFORCE_APP_CHECK } from "../config.ts";
import { forCaller, loadAdjacency, type Adjacency } from "../lib/adjacency.ts";
import { publicCard } from "../lib/people.ts";
import { dbFor, worldOf } from "../lib/world.ts";

/** Confirmed Tela-user links out of someone (faint and entity links don't count). */
const confirmedOut = (adj: Adjacency, uid: string) =>
  Object.entries(adj[uid] ?? {}).filter(([k, e]) => !k.startsWith("e:") && !e.faint);

/** Links from `from` to `to` along confirmed links, up to `max` (null when further). */
export function distance(adj: Adjacency, from: string, to: string, max = EXPAND_MAX_DEPTH): number | null {
  let frontier = [from];
  const seen = new Set(frontier);
  for (let d = 1; d <= max; d++) {
    const next: string[] = [];
    for (const u of frontier) {
      for (const [v] of confirmedOut(adj, u)) {
        if (v === to) return d;
        if (!seen.has(v)) {
          seen.add(v);
          next.push(v);
        }
      }
    }
    frontier = next;
  }
  return null;
}

const CAP = 40;

/**
 * Someone's constellation, seen from your map (docs/03 §5): their connections must be within
 * 3 confirmed links of you, so you can open people up to 2 links away. Returns their public card and their confirmed Tela connections,
 * each with only the band of the link (never anyone's ratings).
 */
export const expandV1 = onCall({ enforceAppCheck: ENFORCE_APP_CHECK, memory: "512MiB", invoker: CALLABLE_INVOKER }, async (request): Promise<ExpandV1Response> => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError("unauthenticated", "Sign in first.");
  const parsed = ExpandV1Request.safeParse(request.data ?? {});
  if (!parsed.success) throw new HttpsError("invalid-argument", "Invalid request.", parsed.error.issues);
  const target = parsed.data.uid;
  if (target === uid) throw new HttpsError("invalid-argument", "That's you.");
  const world = worldOf(request);
  const db = dbFor(world);

  const me = await db.doc(`users/${uid}`).get();
  if (!ProfileDoc.safeParse(me.data() ?? {}).data?.onboarded) throw new HttpsError("failed-precondition", "Finish your profile first.");

  const adj = forCaller(world, await loadAdjacency(world), uid);
  // Your own links are read fresh (the cache may predate a connection you just made).
  const mine = (await db.doc(`adj/${uid}`).get()).get("out") as Record<string, { r: number; faint?: boolean }> | undefined;
  const view: Adjacency = { ...adj, [uid]: Object.fromEntries(Object.entries(mine ?? {}).filter(([k]) => k.startsWith("u:")).map(([k, e]) => [k.slice(2), e])) };
  // Their connections are one link further, so the deepest you can open is 2 links away (they show layer 3).
  const depth = distance(view, uid, target, EXPAND_MAX_DEPTH - 1);
  if (depth == null) throw new HttpsError("permission-denied", `You can see people up to ${EXPAND_MAX_DEPTH} links from you.`);

  const links = confirmedOut(view, target)
    .filter(([v]) => v !== uid)
    .map(([v, e]) => ({ v, s: hopStrength(e.r, view[v]?.[target]?.r) }))
    .sort((a, b) => b.s - a.s);
  const shown = links.slice(0, CAP);
  const snaps = await db.getAll(db.doc(`users/${target}`), ...shown.map((l) => db.doc(`users/${l.v}`)));
  const onMine = new Set(Object.keys(view[uid] ?? {}));
  return {
    person: publicCard(target, snaps[0]!.data()),
    depth,
    connections: shown.map((l, i) => ({ ...publicCard(l.v, snaps[i + 1]!.data()), band: bandOf(l.s), onYourMap: onMine.has(l.v) })),
    more: links.length - shown.length,
  };
});
