import { logger } from "firebase-functions";
import { onDocumentWritten, type FirestoreEvent } from "firebase-functions/v2/firestore";
import type { Change, DocumentSnapshot } from "firebase-functions/v2/firestore";
import { DATABASE_ID, matchVerdict, parseMapNode, ProfileDoc, ProfilePost, profileNameParts, type ConnectionRequest, type World } from "@tela/core";
import { DEMO_WORLD } from "../config.ts";
import { lookup, nodeFacts, profileFacts, reindex, sameFacts } from "../lib/identity.ts";
import { confirmedConnections, requestId, roleOf } from "../lib/people.ts";
import { dbFor } from "../lib/world.ts";

type ProfileEvent = FirestoreEvent<Change<DocumentSnapshot> | undefined, { uid: string }>;

const postsOf = (raw: Record<string, unknown> | undefined) =>
  ((raw?.posts as unknown[] | undefined) ?? []).flatMap((p) => {
    const r = ProfilePost.safeParse(p);
    return r.success ? [r.data] : [];
  });

/**
 * Your own news → `lifeEvents/{uid}_{postId}`, readable by your confirmed connections
 * (`audience`), so it reaches their News Pull and its private review on their device.
 */
async function fanOutPosts(world: World, uid: string, before: Record<string, unknown> | undefined, after: Record<string, unknown> | undefined): Promise<void> {
  const a = postsOf(after);
  const b = postsOf(before);
  const changed = a.filter((p) => JSON.stringify(p) !== JSON.stringify(b.find((x) => x.id === p.id)));
  const removed = b.filter((p) => !a.some((x) => x.id === p.id));
  if (!changed.length && !removed.length) return;
  const db = dbFor(world);
  const audience = changed.length ? await confirmedConnections(db, uid) : [];
  await Promise.all([
    ...changed.map((p) =>
      db.doc(`lifeEvents/${uid}_${p.id}`).set({
        uid,
        headline: p.text,
        date: p.date,
        major: p.major,
        kind: "post",
        ...(p.keep ? { trait: { text: p.keep, sentiment: "fact", object: p.keep.slice(0, 60), category: p.category ?? "other" } } : {}),
        audience,
        public: false,
        updatedAt: new Date().toISOString(),
      }),
    ),
    ...removed.map((p) => db.doc(`lifeEvents/${uid}_${p.id}`).delete()),
  ]);
}

/**
 * Sign-up backfill (docs/03 §4): everyone who already had you on their map (≥ 4 matching
 * facts, no conflicting birthday) becomes a request in your Inbox. Map owners learn nothing
 * unless you accept.
 */
async function backfill(world: World, uid: string, profile: Record<string, unknown>): Promise<number> {
  const db = dbFor(world);
  const mine = profileFacts(profile, false);
  const refs = [...(await lookup(world, db, "shadowIdx", mine)).entries()].filter(([ref, n]) => n >= 3 && !ref.startsWith(`${uid}/`));
  let sent = 0;
  for (const [ref] of refs) {
    const [owner, nodeId] = ref.split("/") as [string, string];
    const [nodeSnap, ownerSnap] = await Promise.all([db.doc(`users/${owner}/nodes/${nodeId}`).get(), db.doc(`users/${owner}`).get()]);
    const node = parseMapNode(nodeSnap.data());
    if (!node.success || node.data.kind !== "person" || node.data.linkStatus === "confirmed") continue;
    if (!matchVerdict(nodeFacts(node.data), mine).match) continue;
    const o = ownerSnap.data();
    const { firstName, lastName } = profileNameParts(ProfileDoc.safeParse(o ?? {}).data);
    const req: ConnectionRequest = {
      from: owner,
      to: uid,
      fromName: [firstName, lastName].filter(Boolean).join(" ") || "Someone on Tela",
      ...(roleOf(o) ? { fromRole: roleOf(o) } : {}),
      ...(typeof o?.city === "string" ? { fromCity: o.city } : {}),
      connectionType: node.data.type,
      fromNodeId: nodeId,
      status: "pending",
      via: "backfill",
      createdAt: new Date().toISOString(),
    };
    await db.doc(`connectionRequests/${requestId(owner, uid)}`).create(req).then(
      () => sent++,
      () => undefined, // already asked
    );
  }
  return sent;
}

async function onProfile(world: World, event: ProfileEvent): Promise<void> {
  const { uid } = event.params;
  if (uid.startsWith("demo-")) return; // synthetic people are seeded, not live
  const before = event.data?.before.exists ? event.data.before.data() : undefined;
  const after = event.data?.after.exists ? event.data.after.data() : undefined;
  await fanOutPosts(world, uid, before, after);
  if (world !== "real") return; // matching runs on real people only (no index in the demo world)

  const db = dbFor(world);
  const bf = before ? profileFacts(before, true) : [];
  const af = after ? profileFacts(after, true) : [];
  if (!sameFacts(bf, af)) await reindex(world, db, "idx", uid, bf, af);

  if (after?.onboarded === true && before?.onboarded !== true) {
    const sent = await backfill(world, uid, after);
    if (sent) logger.info("backfill", { sent });
  }
}

const PROFILE_PATH = "users/{uid}";

export const profileOnWriteReal = onDocumentWritten({ document: PROFILE_PATH, database: DATABASE_ID.real }, (e) => onProfile("real", e));

export const profileOnWriteDemo = onDocumentWritten({ document: PROFILE_PATH, database: DATABASE_ID.demo }, async (e) => {
  if (!DEMO_WORLD.value()) return;
  await onProfile("demo", e);
});
