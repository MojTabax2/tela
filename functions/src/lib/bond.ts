import { FieldValue, type QueryDocumentSnapshot } from "firebase-admin/firestore";
import type { World } from "@tela/core";
import { dbFor } from "./world.ts";

type Raw = Record<string, unknown> | undefined;

/** The fields that decide a bond; our own `bond` writes don't change them, so they stop here. */
const key = (d: Raw) => (d ? [d.kind, d.type, d.linkStatus, d.linkedUid].join("|") : "");
const marksPartner = (d: Raw) => d?.kind === "person" && d.type === "partner" && d.linkStatus === "confirmed" && typeof d.linkedUid === "string";

/**
 * The filled heart (docs/03 §9): both of you marked each other Partner. Functions keep `bond`
 * on both stars whenever either side's type or link changes. In the demo world, synthetic people
 * who have a crush on you say yes (they have no map of their own to mark).
 */
export async function syncBond(world: World, uid: string, nodeId: string, before: Raw, after: Raw): Promise<void> {
  if (key(before) === key(after)) return;
  const db = dbFor(world);
  const now = typeof after?.linkedUid === "string" ? after.linkedUid : undefined;
  const was = typeof before?.linkedUid === "string" ? before.linkedUid : undefined;
  const writes: Array<Promise<unknown>> = [];
  const setBond = (ref: FirebaseFirestore.DocumentReference, has: boolean, want: boolean) => {
    if (has !== want) writes.push(ref.update({ bond: want ? "partner" : FieldValue.delete() }));
  };

  for (const other of new Set([now, was].filter((x): x is string => !!x))) {
    const theirs: QueryDocumentSnapshot[] = (await db.collection(`users/${other}/nodes`).where("linkedUid", "==", uid).get()).docs;
    let bonded = false;
    if (other === now && marksPartner(after)) {
      bonded = theirs.some((d) => marksPartner(d.data()));
      if (!bonded && world === "demo" && (await db.doc(`users/${other}`).get()).get("synthetic") === true) {
        const crushOnYou = ((await db.doc("demoTemplate/you").get()).get("crushOnYou") ?? []) as string[];
        bonded = crushOnYou.includes(other);
      }
    }
    if (other === now && after) setBond(db.doc(`users/${uid}/nodes/${nodeId}`), after.bond === "partner", bonded);
    for (const d of theirs) setBond(d.ref, d.get("bond") === "partner", bonded && marksPartner(d.data()));
  }
  if (!now && after?.bond === "partner") setBond(db.doc(`users/${uid}/nodes/${nodeId}`), true, false);
  await Promise.all(writes);
}
