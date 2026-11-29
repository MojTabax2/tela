import { FieldValue, type Firestore } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/https";
import { CRUSH, CrushV1Request, parseMapNode, ProfileDoc, profileNameParts, type CrushV1Response } from "@tela/core";
import { CALLABLE_INVOKER, ENFORCE_APP_CHECK } from "../config.ts";
import { dbFor, worldOf } from "../lib/world.ts";

/** Both sides marked each other Partner and the link is confirmed (docs/03 §9). */
async function hasConfirmedPartner(db: Firestore, uid: string): Promise<boolean> {
  const partners = await db.collection(`users/${uid}/nodes`).where("type", "==", "partner").where("linkStatus", "==", "confirmed").get();
  for (const d of partners.docs) {
    const p = d.get("linkedUid") as string | undefined;
    if (!p) continue;
    const back = await db.collection(`users/${p}/nodes`).where("linkedUid", "==", uid).where("type", "==", "partner").limit(1).get();
    if (!back.empty) return true;
  }
  return false;
}

const firstNameOf = (raw: Record<string, unknown> | undefined) => profileNameParts(ProfileDoc.safeParse(raw ?? {}).data).firstName || "Someone";

/**
 * Secret crush on a linked Tela user. Stored only in server-only `crushes/{uid}`.
 * Mutual → both are told. They have a confirmed partner → "unavailable". Otherwise nothing, ever.
 * At most 3 active, and changes at most once a day, so nobody can probe relationship status.
 */
export const crushV1 = onCall({ enforceAppCheck: ENFORCE_APP_CHECK, invoker: CALLABLE_INVOKER }, async (request): Promise<CrushV1Response> => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError("unauthenticated", "Sign in first.");
  const parsed = CrushV1Request.safeParse(request.data ?? {});
  if (!parsed.success) throw new HttpsError("invalid-argument", "Invalid request.", parsed.error.issues);
  const world = worldOf(request);
  const db = dbFor(world);

  const nodeRef = db.doc(`users/${uid}/nodes/${parsed.data.nodeId}`);
  const node = parseMapNode((await nodeRef.get()).data());
  if (!node.success || node.data.kind !== "person" || node.data.linkStatus !== "confirmed" || !node.data.linkedUid) {
    throw new HttpsError("failed-precondition", "Crushes are for people you're connected with on Tela.");
  }
  const to = node.data.linkedUid;
  const mineRef = db.doc(`crushes/${uid}`);
  const mine = (await mineRef.get()).data() ?? {};
  const active = (mine.to as string[] | undefined) ?? [];
  const on = parsed.data.on;

  // Their side: a real crush doc, or (demo) the template's "has a crush on you".
  const theyCrush = async () => {
    if (world === "demo") {
      const demoCrushes = ((await db.doc("demoTemplate/you").get()).get("crushOnYou") ?? []) as string[];
      if (demoCrushes.includes(to)) return true;
    }
    return (((await db.doc(`crushes/${to}`).get()).get("to") as string[] | undefined) ?? []).includes(uid);
  };

  /** Your own star shows it to you (owner-only); theirs for you turns "mutual" when it is. */
  const mark = async (state: "secret" | "mutual" | null) => {
    if ((node.data.crush ?? null) !== state) await nodeRef.update({ crush: state ?? FieldValue.delete() });
  };
  const markTheirs = async (state: "secret" | "mutual") => {
    const theirs = await db.collection(`users/${to}/nodes`).where("linkedUid", "==", uid).get();
    await Promise.all(theirs.docs.filter((d) => d.get("crush")).map((d) => d.ref.update({ crush: state })));
  };

  if (on === undefined) {
    if (!active.includes(to)) {
      await mark(null);
      return { status: "off" };
    }
    const mutual = await theyCrush();
    await mark(mutual ? "mutual" : "secret");
    return { status: mutual ? "mutual" : "secret" };
  }
  if (on === active.includes(to)) return { status: on ? ((await theyCrush()) ? "mutual" : "secret") : "off" };

  const last = Date.parse(String(mine.changedAt ?? ""));
  if (Number.isFinite(last) && Date.now() - last < CRUSH.changeEveryHours * 3_600_000) {
    throw new HttpsError("resource-exhausted", "You can change a crush once a day.");
  }
  if (on && active.length >= CRUSH.maxActive) throw new HttpsError("resource-exhausted", `At most ${CRUSH.maxActive} crushes at a time.`);

  if (!on) {
    await mineRef.set({ to: FieldValue.arrayRemove(to), changedAt: new Date().toISOString() }, { merge: true });
    await Promise.all([mark(null), markTheirs("secret")]);
    return { status: "off" };
  }
  await mineRef.set({ to: FieldValue.arrayUnion(to), changedAt: new Date().toISOString() }, { merge: true });

  if (await theyCrush()) {
    const [me, them] = await Promise.all([db.doc(`users/${uid}`).get(), db.doc(`users/${to}`).get()]);
    const at = new Date().toISOString();
    await Promise.all([
      db.doc(`users/${uid}/notifications/crush-${to}`).set({ kind: "crush", title: `It's mutual with ${firstNameOf(them.data())} 💘`, nodeId: parsed.data.nodeId, read: false, createdAt: at }),
      // Synthetic demo people have no inbox.
      them.get("synthetic") === true ? Promise.resolve() : db.doc(`users/${to}/notifications/crush-${uid}`).set({ kind: "crush", title: `It's mutual with ${firstNameOf(me.data())} 💘`, read: false, createdAt: at }),
    ]);
    await Promise.all([mark("mutual"), markTheirs("mutual")]);
    return { status: "mutual" };
  }
  await mark("secret");
  if (await hasConfirmedPartner(db, to)) return { status: "unavailable" };
  return { status: "secret" };
});
