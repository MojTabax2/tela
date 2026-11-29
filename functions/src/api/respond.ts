import { FieldValue, type Firestore } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/https";
import { capAfterDeclines, ConnectionRequest, ProfileDoc, profileNameParts, RespondV1Request, type RespondV1Response } from "@tela/core";
import { CALLABLE_INVOKER, ENFORCE_APP_CHECK } from "../config.ts";
import { invalidateAdjacency } from "../lib/adjacency.ts";
import { DEMO_RATING, edgeId, roleOf, setEdge } from "../lib/people.ts";
import { dbFor, worldOf } from "../lib/world.ts";

/** Both people's stars for each other, wherever they are. */
async function starsBetween(db: Firestore, a: string, b: string, aNodeId?: string) {
  const [aNodes, bNodes] = await Promise.all([
    aNodeId ? db.doc(`users/${a}/nodes/${aNodeId}`).get().then((s) => (s.exists ? [s.ref] : [])) : Promise.resolve([]),
    db.collection(`users/${b}/nodes`).where("linkedUid", "==", a).get().then((q) => q.docs.map((d) => d.ref)),
  ]);
  const more = await db.collection(`users/${a}/nodes`).where("linkedUid", "==", b).get();
  const aRefs = [...aNodes, ...more.docs.map((d) => d.ref).filter((r) => !aNodes.some((x) => x.path === r.path))];
  return { aRefs, bRefs: bNodes };
}

/**
 * Accept or decline "A has you on their map".
 * - Accept: the link is confirmed both ways, every closeness cap between you is lifted, and the
 *   app offers to add A to your map with your own closeness.
 * - Decline: you stay on A's map, but A's closeness for you is capped: 7, then 5, then 3 with each
 *   declined request. A can ask again after 14 days while the cap is 5 or more; below that only
 *   you can reconnect.
 */
export const respondV1 = onCall({ enforceAppCheck: ENFORCE_APP_CHECK, invoker: CALLABLE_INVOKER }, async (request): Promise<RespondV1Response> => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError("unauthenticated", "Sign in first.");
  const parsed = RespondV1Request.safeParse(request.data ?? {});
  if (!parsed.success) throw new HttpsError("invalid-argument", "Invalid request.", parsed.error.issues);
  const world = worldOf(request);
  const db = dbFor(world);

  const ref = db.doc(`connectionRequests/${parsed.data.requestId}`);
  const req = ConnectionRequest.safeParse((await ref.get()).data());
  if (!req.success || req.data.to !== uid) throw new HttpsError("not-found", "That request is gone.");
  const r = req.data;
  if (r.status !== "pending") return { status: r.status };
  const edgeRef = db.doc(`edges/${edgeId(r.from, uid)}`);
  const { aRefs: requesterStars, bRefs: myStars } = await starsBetween(db, r.from, uid, r.fromNodeId);

  if (!parsed.data.accept) {
    const declines = Number((await edgeRef.get()).get("declines") ?? 0) + 1;
    const cap = capAfterDeclines(declines);
    await Promise.all([
      ref.update({ status: "declined", respondedAt: new Date().toISOString() }),
      edgeRef.set({ parties: [r.from, uid].sort(), status: "faint", declines, cap, declinedBy: uid, declinedAt: new Date().toISOString() }, { merge: true }),
      // Still on their map, now capped; they can ask again later (see connectV1).
      ...requesterStars.map(async (s) => {
        const v = Number((await s.get()).get("value") ?? cap);
        return s.update({ cap, value: Math.min(v, cap), linkStatus: "suggested", linkedUid: uid });
      }),
    ]);
    return { status: "declined" };
  }

  const fromSnap = await db.doc(`users/${r.from}`).get();
  const from = fromSnap.data();
  const writes: Array<Promise<unknown>> = [
    ref.update({ status: "accepted", respondedAt: new Date().toISOString() }),
    setEdge(db, r.from, uid, "confirmed", r.from),
    edgeRef.set({ declines: 0, cap: FieldValue.delete(), declinedBy: FieldValue.delete() }, { merge: true }),
    ...requesterStars.map((s) => s.update({ linkStatus: "confirmed", linkedUid: uid, cap: FieldValue.delete() })),
    ...myStars.map((s) => s.update({ linkStatus: "confirmed", cap: FieldValue.delete() })),
    // You once declined them and they asked again, or the other way round: that old request is settled too.
    db.doc(`connectionRequests/${uid}_${r.from}`).get().then((o) => (o.get("status") === "declined" ? o.ref.update({ status: "accepted" }) : undefined)),
  ];
  if (world === "demo" && from?.synthetic === true) {
    // Synthetic people have no map: their side of the link lives in the routing graph only.
    writes.push(db.doc(`adj/${r.from}`).set({ out: { [`u:${uid}`]: { r: DEMO_RATING[r.connectionType] ?? 4, kind: "person", type: r.connectionType, faint: false } } }, { merge: true }));
  }
  await Promise.all(writes);
  invalidateAdjacency(world);

  const { firstName, lastName } = profileNameParts(ProfileDoc.safeParse(from ?? {}).data);
  return {
    status: "accepted",
    // Already on your map (you had them there): nothing to add.
    ...(myStars.length
      ? {}
      : {
          person: {
            uid: r.from,
            firstName: firstName || r.fromName.split(" ")[0] || "Someone",
            ...(lastName ? { lastName } : {}),
            ...(roleOf(from) ? { role: roleOf(from) } : {}),
            connectionType: r.connectionType,
          },
        }),
  };
});
