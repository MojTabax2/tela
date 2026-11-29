import { FieldPath, FieldValue } from "firebase-admin/firestore";
import { onDocumentWritten, type FirestoreEvent } from "firebase-functions/v2/firestore";
import type { Change, DocumentSnapshot } from "firebase-functions/v2/firestore";
import { DATABASE_ID, matchVerdict, parseMapNode, type PersonNode, type World } from "@tela/core";
import { DEMO_WORLD } from "../config.ts";
import { adjChange } from "../lib/adj.ts";
import { syncBond } from "../lib/bond.ts";
import { lookup, nodeFacts, profileFacts, reindex, sameFacts } from "../lib/identity.ts";
import { dbFor } from "../lib/world.ts";

/**
 * Keeps the server-only routing graph `adj/{uid}` in step with the user's map.
 * One trigger per database, so each world projects into its own database only.
 */
const NODE_PATH = "users/{uid}/nodes/{nodeId}";

type NodeEvent = FirestoreEvent<Change<DocumentSnapshot> | undefined, { uid: string; nodeId: string }>;

function isNotFound(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  return code === 5 || code === "not-found";
}

async function project(world: World, event: NodeEvent): Promise<void> {
  const { uid, nodeId } = event.params;
  const before = event.data?.before.exists ? event.data.before.data() : undefined;
  const after = event.data?.after.exists ? event.data.after.data() : undefined;
  const change = adjChange(nodeId, before, after);
  const ref = dbFor(world).collection("adj").doc(uid);

  if (change.set) {
    await ref.set(
      { out: { [change.set.key]: change.set.entry }, updatedAt: FieldValue.serverTimestamp() },
      { merge: true },
    );
  }
  if (change.remove) {
    try {
      await ref.update(new FieldPath("out", change.remove), FieldValue.delete(), "updatedAt", FieldValue.serverTimestamp());
    } catch (error) {
      if (!isNotFound(error)) throw error; // nothing projected yet: already in the desired state
    }
  }
}

const personOf = (data: unknown): PersonNode | null => {
  const p = parseMapNode(data);
  return p.success && p.data.kind === "person" ? p.data : null;
};

/**
 * Matching (docs/03 §4), real world only: keeps this node's facts in the shadow index
 * (for sign-up backfill) and, when its facts change, looks for a Tela profile with ≥ 4
 * matching findable facts. A match marks the node "suggested" ("They're on Tela").
 */
async function matchNode(event: NodeEvent): Promise<void> {
  const { uid, nodeId } = event.params;
  const db = dbFor("real");
  const before = personOf(event.data?.before.exists ? event.data.before.data() : undefined);
  const after = personOf(event.data?.after.exists ? event.data.after.data() : undefined);
  const bf = before ? nodeFacts(before) : [];
  const af = after ? nodeFacts(after) : [];
  if (sameFacts(bf, af)) return; // our own linkStatus updates land here and stop
  await reindex("real", db, "shadowIdx", `${uid}/${nodeId}`, bf, af);
  if (!after || after.linkStatus === "faint" || after.linkStatus === "confirmed") return;

  const candidates = [...(await lookup("real", db, "idx", af)).entries()]
    .filter(([cand, n]) => cand !== uid && n >= 3)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);
  let found: string | null = null;
  for (const [cand] of candidates) {
    const them = (await db.doc(`users/${cand}`).get()).data();
    if (them && matchVerdict(af, profileFacts(them, true)).match) {
      found = cand;
      break;
    }
  }
  const ref = db.doc(`users/${uid}/nodes/${nodeId}`);
  if (found && (after.linkStatus !== "suggested" || after.linkedUid !== found)) {
    await ref.update({ linkStatus: "suggested", linkedUid: found });
  } else if (!found && after.linkStatus === "suggested") {
    await ref.update({ linkStatus: "none", linkedUid: FieldValue.delete() });
  }
}

/** Both marked each other Partner: the filled heart on both stars. */
function bond(world: World, event: NodeEvent): Promise<void> {
  const before = event.data?.before.exists ? event.data.before.data() : undefined;
  const after = event.data?.after.exists ? event.data.after.data() : undefined;
  return syncBond(world, event.params.uid, event.params.nodeId, before, after);
}

export const adjOnNodeWriteReal = onDocumentWritten(
  { document: NODE_PATH, database: DATABASE_ID.real },
  async (event) => {
    await project("real", event);
    await matchNode(event);
    await bond("real", event);
  },
);

export const adjOnNodeWriteDemo = onDocumentWritten(
  { document: NODE_PATH, database: DATABASE_ID.demo },
  async (event) => {
    if (!DEMO_WORLD.value()) return;
    await project("demo", event);
    await bond("demo", event);
  },
);
