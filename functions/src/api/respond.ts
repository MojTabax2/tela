import { HttpsError, onCall } from "firebase-functions/https";
import { ConnectionRequest, ProfileDoc, profileNameParts, RespondV1Request, type RespondV1Response } from "@tela/core";
import { CALLABLE_INVOKER, ENFORCE_APP_CHECK } from "../config.ts";
import { invalidateAdjacency } from "../lib/adjacency.ts";
import { DEMO_RATING, roleOf, setEdge } from "../lib/people.ts";
import { dbFor, worldOf } from "../lib/world.ts";

/**
 * Accept or decline "A has you on their map". Accepting confirms the link both ways
 * (A's node now points at you) and returns who A is, so the app can offer to add them to
 * your map with your own closeness. Declining is silent: A is never told.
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

  if (!parsed.data.accept) {
    await ref.update({ status: "declined", respondedAt: new Date().toISOString() });
    return { status: "declined" };
  }

  const fromSnap = await db.doc(`users/${r.from}`).get();
  const from = fromSnap.data();
  const writes: Array<Promise<unknown>> = [
    ref.update({ status: "accepted", respondedAt: new Date().toISOString() }),
    setEdge(db, r.from, uid, "confirmed", r.from),
  ];
  if (world === "demo" && from?.synthetic === true) {
    // Synthetic people have no map: their side of the link lives in the routing graph only.
    writes.push(db.doc(`adj/${r.from}`).set({ out: { [`u:${uid}`]: { r: DEMO_RATING[r.connectionType] ?? 4, kind: "person", type: r.connectionType, faint: false } } }, { merge: true }));
  } else if (r.fromNodeId) {
    const nodeRef = db.doc(`users/${r.from}/nodes/${r.fromNodeId}`);
    if ((await nodeRef.get()).exists) writes.push(nodeRef.update({ linkStatus: "confirmed", linkedUid: uid }));
  }
  await Promise.all(writes);
  invalidateAdjacency(world);

  const { firstName, lastName } = profileNameParts(ProfileDoc.safeParse(from ?? {}).data);
  return {
    status: "accepted",
    person: {
      uid: r.from,
      firstName: firstName || r.fromName.split(" ")[0] || "Someone",
      ...(lastName ? { lastName } : {}),
      ...(roleOf(from) ? { role: roleOf(from) } : {}),
      connectionType: r.connectionType,
    },
  };
});
