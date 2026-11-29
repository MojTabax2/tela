import { FieldValue } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/https";
import { ConnectV1Request, matchVerdict, parseMapNode, profileNameParts, ProfileDoc, type ConnectionRequest, type ConnectV1Response } from "@tela/core";
import { CALLABLE_INVOKER, ENFORCE_APP_CHECK } from "../config.ts";
import { invalidateAdjacency } from "../lib/adjacency.ts";
import { nodeFacts, profileFacts } from "../lib/identity.ts";
import { DEMO_RATING, requestId, roleOf, setEdge } from "../lib/people.ts";
import { dbFor, worldOf } from "../lib/world.ts";

/**
 * "They're on Tela: connect?" A node on the caller's map was matched to a profile
 * (linkStatus "suggested"). This re-checks the match, then sends that person a request
 * and draws a faint link. Synthetic demo people accept at once.
 */
export const connectV1 = onCall({ enforceAppCheck: ENFORCE_APP_CHECK, invoker: CALLABLE_INVOKER }, async (request): Promise<ConnectV1Response> => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError("unauthenticated", "Sign in first.");
  const parsed = ConnectV1Request.safeParse(request.data ?? {});
  if (!parsed.success) throw new HttpsError("invalid-argument", "Invalid request.", parsed.error.issues);
  const world = worldOf(request);
  const db = dbFor(world);

  const nodeRef = db.doc(`users/${uid}/nodes/${parsed.data.nodeId}`);
  const [nodeSnap, meSnap] = await Promise.all([nodeRef.get(), db.doc(`users/${uid}`).get()]);
  const node = parseMapNode(nodeSnap.data());
  if (!node.success || node.data.kind !== "person") throw new HttpsError("not-found", "That person isn't on your map.");
  const n = node.data;
  const to = n.linkedUid;
  if (!to || to === uid || (n.linkStatus !== "suggested" && n.linkStatus !== "faint")) {
    throw new HttpsError("failed-precondition", "There's no Tela profile to connect to.");
  }
  const me = meSnap.data();
  if (!ProfileDoc.safeParse(me ?? {}).data?.onboarded) throw new HttpsError("failed-precondition", "Finish your profile first.");

  const themSnap = await db.doc(`users/${to}`).get();
  const them = themSnap.data();
  if (!them) throw new HttpsError("not-found", "That profile is gone.");
  const synthetic = world === "demo" && them.synthetic === true;
  // Real people: the match must still hold on their findable facts (a client can't point a node at anyone).
  if (!synthetic && !matchVerdict(nodeFacts(n), profileFacts(them, true)).match) {
    await nodeRef.update({ linkStatus: "none", linkedUid: FieldValue.delete() });
    throw new HttpsError("failed-precondition", "That doesn't look like the same person anymore.");
  }

  const { firstName, lastName } = profileNameParts(ProfileDoc.safeParse(me).data);
  const fact = me?.fact as { text?: string; visible?: boolean } | undefined;
  const req: ConnectionRequest = {
    from: uid,
    to,
    fromName: [firstName, lastName].filter(Boolean).join(" "),
    ...(roleOf(me) ? { fromRole: roleOf(me) } : {}),
    ...(typeof me?.city === "string" ? { fromCity: me.city } : {}),
    ...(fact?.text && fact.visible !== false ? { fromFact: fact.text } : {}),
    connectionType: n.type,
    fromNodeId: nodeSnap.id,
    status: synthetic ? "accepted" : "pending",
    via: "match",
    createdAt: new Date().toISOString(),
  };
  await db.doc(`connectionRequests/${requestId(uid, to)}`).set(req);

  if (synthetic) {
    // A synthetic person "accepts": confirmed both ways, and they rate the link back so Reach can route through it.
    await Promise.all([
      setEdge(db, uid, to, "confirmed", uid),
      nodeRef.update({ linkStatus: "confirmed" }),
      db.doc(`adj/${to}`).set({ out: { [`u:${uid}`]: { r: DEMO_RATING[n.type] ?? 4, kind: "person", type: n.type, faint: false } } }, { merge: true }),
    ]);
    invalidateAdjacency(world);
    return { status: "connected" };
  }
  await Promise.all([setEdge(db, uid, to, "faint", uid), nodeRef.update({ linkStatus: "faint" })]);
  return { status: "sent" };
});
