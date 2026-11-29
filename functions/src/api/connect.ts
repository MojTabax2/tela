import { FieldValue, type DocumentData } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/https";
import {
  ConnectionRequest,
  ConnectV1Request,
  DECLINE,
  matchVerdict,
  parseMapNode,
  profileNameParts,
  ProfileDoc,
  type ConnectV1Response,
} from "@tela/core";
import { CALLABLE_INVOKER, ENFORCE_APP_CHECK } from "../config.ts";
import { invalidateAdjacency } from "../lib/adjacency.ts";
import { nodeFacts, profileFacts } from "../lib/identity.ts";
import { DEMO_RATING, edgeId, requestId, roleOf, setEdge } from "../lib/people.ts";
import { dbFor, worldOf } from "../lib/world.ts";

const fmt = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

/** Your public card on a request you send. */
function card(uid: string, me: DocumentData | undefined) {
  const { firstName, lastName } = profileNameParts(ProfileDoc.safeParse(me ?? {}).data);
  const fact = me?.fact as { text?: string; visible?: boolean } | undefined;
  return {
    from: uid,
    fromName: [firstName, lastName].filter(Boolean).join(" "),
    ...(roleOf(me) ? { fromRole: roleOf(me) } : {}),
    ...(typeof me?.city === "string" ? { fromCity: me.city } : {}),
    ...(fact?.text && fact.visible !== false ? { fromFact: fact.text } : {}),
  };
}

/**
 * Ask to connect:
 * - from a matched star ("Bob is on Tela. Connect"): re-checks the match first;
 * - or reach back to someone whose request you declined (`requestId`).
 * After they declined you, you can ask again 14 days later while your cap is 5 or more;
 * below that only they can reconnect. Synthetic demo people accept at once.
 */
export const connectV1 = onCall({ enforceAppCheck: ENFORCE_APP_CHECK, invoker: CALLABLE_INVOKER }, async (request): Promise<ConnectV1Response> => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError("unauthenticated", "Sign in first.");
  const parsed = ConnectV1Request.safeParse(request.data ?? {});
  if (!parsed.success) throw new HttpsError("invalid-argument", "Invalid request.", parsed.error.issues);
  const world = worldOf(request);
  const db = dbFor(world);
  const me = (await db.doc(`users/${uid}`).get()).data();
  if (!ProfileDoc.safeParse(me ?? {}).data?.onboarded) throw new HttpsError("failed-precondition", "Finish your profile first.");

  // You declined them earlier and now reach back: they get a request; their cap lifts when they accept.
  if ("requestId" in parsed.data) {
    const old = ConnectionRequest.safeParse((await db.doc(`connectionRequests/${parsed.data.requestId}`).get()).data());
    if (!old.success || old.data.to !== uid || old.data.status !== "declined") throw new HttpsError("not-found", "That request is gone.");
    const to = old.data.from;
    const mine = await db.collection(`users/${uid}/nodes`).where("linkedUid", "==", to).limit(1).get();
    const synthetic = world === "demo" && (await db.doc(`users/${to}`).get()).get("synthetic") === true;
    await db.doc(`connectionRequests/${requestId(uid, to)}`).set({
      ...card(uid, me),
      to,
      connectionType: mine.docs[0]?.get("type") ?? old.data.connectionType,
      ...(mine.docs[0] ? { fromNodeId: mine.docs[0].id } : {}),
      status: synthetic ? "accepted" : "pending",
      via: "match",
      createdAt: new Date().toISOString(),
    } satisfies ConnectionRequest);
    if (!synthetic) return { status: "sent" };
    // Synthetic demo people accept at once (they wanted to connect in the first place).
    await Promise.all([
      db.doc(`connectionRequests/${parsed.data.requestId}`).update({ status: "accepted", respondedAt: new Date().toISOString() }),
      setEdge(db, uid, to, "confirmed", uid),
      db.doc(`edges/${edgeId(uid, to)}`).set({ declines: 0, cap: FieldValue.delete(), declinedBy: FieldValue.delete() }, { merge: true }),
      ...mine.docs.map((d) => d.ref.update({ linkStatus: "confirmed", cap: FieldValue.delete() })),
      db.doc(`adj/${to}`).set({ out: { [`u:${uid}`]: { r: DEMO_RATING[old.data.connectionType] ?? 4, kind: "person", type: old.data.connectionType, faint: false } } }, { merge: true }),
    ]);
    invalidateAdjacency(world);
    return { status: "connected" };
  }

  const nodeRef = db.doc(`users/${uid}/nodes/${parsed.data.nodeId}`);
  const nodeSnap = await nodeRef.get();
  const node = parseMapNode(nodeSnap.data());
  if (!node.success || node.data.kind !== "person") throw new HttpsError("not-found", "That person isn't on your map.");
  const n = node.data;
  const to = n.linkedUid;
  if (!to || to === uid || (n.linkStatus !== "suggested" && n.linkStatus !== "faint")) {
    throw new HttpsError("failed-precondition", "There's no Tela profile to connect to.");
  }

  // The decline rules, when they declined you.
  const edge = (await db.doc(`edges/${edgeId(uid, to)}`).get()).data();
  if (edge?.declinedBy === to) {
    const first = n.firstName;
    if (Number(edge.cap ?? 10) < DECLINE.blockedBelow) throw new HttpsError("failed-precondition", `Only ${first} can reconnect now.`);
    const again = new Date(Date.parse(String(edge.declinedAt)) + DECLINE.waitDays * 86_400_000);
    if (Date.now() < again.getTime()) throw new HttpsError("failed-precondition", `You can ask ${first} again on ${fmt(again)}.`);
  }

  const themSnap = await db.doc(`users/${to}`).get();
  const them = themSnap.data();
  if (!them) throw new HttpsError("not-found", "That profile is gone.");
  const synthetic = world === "demo" && them.synthetic === true;
  // Real people: the match must still hold on their findable facts (a client can't point a node at anyone).
  if (!synthetic && !matchVerdict(nodeFacts(n), profileFacts(them, true)).match) {
    await nodeRef.update({ linkStatus: "none", linkedUid: FieldValue.delete() });
    throw new HttpsError("failed-precondition", "That doesn't look like the same person anymore.");
  }

  const req: ConnectionRequest = {
    ...card(uid, me),
    to,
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
      nodeRef.update({ linkStatus: "confirmed", cap: FieldValue.delete() }),
      db.doc(`adj/${to}`).set({ out: { [`u:${uid}`]: { r: DEMO_RATING[n.type] ?? 4, kind: "person", type: n.type, faint: false } } }, { merge: true }),
    ]);
    invalidateAdjacency(world);
    return { status: "connected" };
  }
  await Promise.all([setEdge(db, uid, to, "faint", uid), nodeRef.update({ linkStatus: "faint" })]);
  return { status: "sent" };
});
