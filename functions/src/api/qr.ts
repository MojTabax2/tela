import { randomBytes } from "node:crypto";
import { FieldValue, type Firestore } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/https";
import { displayName, ProfileDoc, profileNameParts, QrConnectV1Request, QrV1Request, type QrConnectV1Response, type QrV1Response } from "@tela/core";
import { CALLABLE_INVOKER, ENFORCE_APP_CHECK } from "../config.ts";
import { invalidateAdjacency } from "../lib/adjacency.ts";
import { edgeId, roleOf, setEdge } from "../lib/people.ts";
import { dbFor, worldOf } from "../lib/world.ts";

/**
 * Your private connect code. `qr/{token}` is server-only (rules deny all); your own profile
 * keeps the current token so the app can draw it. Rotating retires the old code.
 */
export const qrV1 = onCall({ enforceAppCheck: ENFORCE_APP_CHECK, invoker: CALLABLE_INVOKER }, async (request): Promise<QrV1Response> => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError("unauthenticated", "Sign in first.");
  const parsed = QrV1Request.safeParse(request.data ?? {});
  if (!parsed.success) throw new HttpsError("invalid-argument", "Invalid request.", parsed.error.issues);
  const db = dbFor(worldOf(request));
  const profileRef = db.doc(`users/${uid}`);
  const current = (await profileRef.get()).get("qrToken") as string | undefined;
  if (current && !parsed.data.rotate) return { token: current };
  const token = randomBytes(18).toString("base64url");
  await Promise.all([
    db.doc(`qr/${token}`).set({ uid, createdAt: FieldValue.serverTimestamp() }),
    profileRef.set({ qrToken: token }, { merge: true }),
    ...(current ? [db.doc(`qr/${current}`).delete()] : []),
  ]);
  return { token };
});

/** Them on your map, linked and confirmed (an existing star is upgraded; otherwise a new one). */
async function linkStar(db: Firestore, owner: string, other: string, them: Record<string, unknown> | undefined): Promise<string> {
  const existing = await db.collection(`users/${owner}/nodes`).where("linkedUid", "==", other).limit(1).get();
  if (!existing.empty) {
    await existing.docs[0]!.ref.update({ linkStatus: "confirmed", cap: FieldValue.delete() });
    return existing.docs[0]!.id;
  }
  const { firstName, lastName } = profileNameParts(ProfileDoc.safeParse(them ?? {}).data);
  const first = firstName || "Someone";
  const ref = db.collection(`users/${owner}/nodes`).doc();
  await ref.set({
    kind: "person",
    name: displayName(first, lastName),
    firstName: first,
    ...(lastName ? { lastName } : {}),
    ...(roleOf(them) ? { role: roleOf(them) } : {}),
    type: "acquaintance",
    value: 5,
    description: `Connected by scanning a Tela code on ${new Date().toISOString().slice(0, 10)}.`,
    traits: [],
    contacts: [],
    socials: [],
    newsPull: false,
    linkStatus: "confirmed",
    linkedUid: other,
    hidden: false,
    source: "qr",
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });
  return ref.id;
}

/**
 * Scanning someone's code connects you at once: a confirmed link, each of you on the other's map
 * (an existing star is upgraded), any cap or pending request between you cleared.
 */
export const qrConnectV1 = onCall({ enforceAppCheck: ENFORCE_APP_CHECK, invoker: CALLABLE_INVOKER }, async (request): Promise<QrConnectV1Response> => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError("unauthenticated", "Sign in first.");
  const parsed = QrConnectV1Request.safeParse(request.data ?? {});
  if (!parsed.success) throw new HttpsError("invalid-argument", "That code isn't valid.");
  const world = worldOf(request);
  const db = dbFor(world);
  const owner = (await db.doc(`qr/${parsed.data.token}`).get()).get("uid") as string | undefined;
  if (!owner) throw new HttpsError("not-found", "That code has expired. Ask them to show it again.");
  if (owner === uid) throw new HttpsError("invalid-argument", "That's your own code.");

  const [meSnap, themSnap] = await Promise.all([db.doc(`users/${uid}`).get(), db.doc(`users/${owner}`).get()]);
  const me = meSnap.data();
  if (!ProfileDoc.safeParse(me ?? {}).data?.onboarded) throw new HttpsError("failed-precondition", "Finish your profile first.");
  const them = themSnap.data();

  const [myNodeId] = await Promise.all([
    linkStar(db, uid, owner, them),
    linkStar(db, owner, uid, me),
    setEdge(db, uid, owner, "confirmed", uid),
    db.doc(`edges/${edgeId(uid, owner)}`).set({ declines: 0, cap: FieldValue.delete(), declinedBy: FieldValue.delete() }, { merge: true }),
  ]);
  for (const id of [`${uid}_${owner}`, `${owner}_${uid}`]) {
    const r = db.doc(`connectionRequests/${id}`);
    if ((await r.get()).get("status") === "pending") await r.update({ status: "accepted", respondedAt: new Date().toISOString() });
  }
  invalidateAdjacency(world);
  const { firstName, lastName } = profileNameParts(ProfileDoc.safeParse(them ?? {}).data);
  return { nodeId: myNodeId, name: displayName(firstName || "Someone", lastName) };
});
