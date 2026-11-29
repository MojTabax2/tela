import { HttpsError, onCall } from "firebase-functions/https";
import { isPostLive, parseMapNode, ProfileDoc, ProfilePost, ProfileV1Request, type ProfileV1Response, type PublicPostV1 } from "@tela/core";
import { CALLABLE_INVOKER, ENFORCE_APP_CHECK } from "../config.ts";
import { forCaller, loadAdjacency, type Adjacency } from "../lib/adjacency.ts";
import { edgeId, publicCard, requestId } from "../lib/people.ts";
import { computeReach } from "../lib/reachRoutes.ts";
import { dbFor, worldOf } from "../lib/world.ts";
import { distance } from "./expand.ts";

const iso = (d: Date) => d.toISOString().slice(0, 10);

/**
 * Someone's profile as you may see it (docs/03 §2: other people only through callables).
 * Allowed when you have a reason to: a request between you, a link, them on your map, or them
 * within 3 confirmed links. The public card always; their own traits and live news only once
 * you're connected; and the best chain from you to them.
 */
export const profileV1 = onCall({ enforceAppCheck: ENFORCE_APP_CHECK, memory: "512MiB", invoker: CALLABLE_INVOKER }, async (request): Promise<ProfileV1Response> => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError("unauthenticated", "Sign in first.");
  const parsed = ProfileV1Request.safeParse(request.data ?? {});
  if (!parsed.success) throw new HttpsError("invalid-argument", "Invalid request.", parsed.error.issues);
  const target = parsed.data.uid;
  if (target === uid) throw new HttpsError("invalid-argument", "That's you.");
  const world = worldOf(request);
  const db = dbFor(world);

  const [themSnap, edgeSnap, inbound, outbound, myNodes] = await Promise.all([
    db.doc(`users/${target}`).get(),
    db.doc(`edges/${edgeId(uid, target)}`).get(),
    db.doc(`connectionRequests/${requestId(target, uid)}`).get(),
    db.doc(`connectionRequests/${requestId(uid, target)}`).get(),
    db.collection(`users/${uid}/nodes`).where("linkedUid", "==", target).limit(1).get(),
  ]);
  const them = themSnap.data();
  if (!them) throw new HttpsError("not-found", "That profile is gone.");

  const myNode = myNodes.docs[0] ? parseMapNode(myNodes.docs[0].data()) : null;
  const synthetic = world === "demo" && them.synthetic === true;
  // Connected: a confirmed link both ways. Synthetic demo people have no edges; your confirmed star stands in.
  const connected = edgeSnap.get("status") === "confirmed" || (synthetic && myNode?.success === true && myNode.data.linkStatus === "confirmed");

  let allowed = connected || edgeSnap.exists || inbound.exists || outbound.exists || !myNodes.empty;
  if (!allowed) {
    const adj: Adjacency = forCaller(world, await loadAdjacency(world), uid);
    const mine = (await db.doc(`adj/${uid}`).get()).get("out") as Record<string, { r: number; faint?: boolean }> | undefined;
    const view = { ...adj, [uid]: Object.fromEntries(Object.entries(mine ?? {}).filter(([k]) => k.startsWith("u:")).map(([k, e]) => [k.slice(2), e])) };
    allowed = distance(view, uid, target) != null;
  }
  if (!allowed) throw new HttpsError("permission-denied", "You can see people within 3 links of you.");

  let traits: ProfileV1Response["traits"] = [];
  let posts: PublicPostV1[] = [];
  if (connected) {
    const p = ProfileDoc.safeParse(them).data;
    traits = (p?.traits ?? []).filter((t) => !t.until).map((t) => ({ text: t.text, ...(t.sentiment ? { sentiment: t.sentiment } : {}), ...(t.asOf ? { asOf: t.asOf } : {}) }));
    posts = ((them.posts as unknown[] | undefined) ?? []).flatMap((x) => {
      const r = ProfilePost.safeParse(x);
      return r.success && isPostLive(r.data) ? [{ text: r.data.text, date: r.data.date, major: r.data.major, ...(r.data.keep ? { keep: r.data.keep } : {}) }] : [];
    });
    if (synthetic) {
      // Seeded milestones count as their news in the demo world.
      const evs = await db.collection("lifeEvents").where("uid", "==", target).where("public", "==", true).get();
      for (const d of evs.docs) {
        const date = iso(new Date(Date.now() - Number(d.get("daysAgo") ?? 0) * 86_400_000));
        const trait = d.get("trait") as { text?: string } | undefined;
        posts.push({ text: String(d.get("headline") ?? ""), date, major: d.get("major") === true, ...(trait?.text ? { keep: trait.text } : {}) });
      }
    }
    posts.sort((a, b) => b.date.localeCompare(a.date));
  }

  let route: ProfileV1Response["route"] = null;
  try {
    const r = await computeReach(world, uid, target, 1);
    route = r.routes.length ? r : null;
  } catch {
    route = null;
  }

  return {
    person: publicCard(target, them),
    relation: connected ? "connected" : inbound.get("status") === "pending" ? "requested" : "none",
    traits,
    posts,
    route,
  };
});
