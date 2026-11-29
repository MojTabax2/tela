import { FieldPath, FieldValue } from "firebase-admin/firestore";
import { onDocumentWritten, type FirestoreEvent } from "firebase-functions/v2/firestore";
import type { Change, DocumentSnapshot } from "firebase-functions/v2/firestore";
import { DATABASE_ID, type World } from "@tela/core";
import { DEMO_WORLD } from "../config.ts";
import { adjChange } from "../lib/adj.ts";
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

export const adjOnNodeWriteReal = onDocumentWritten(
  { document: NODE_PATH, database: DATABASE_ID.real },
  (event) => project("real", event),
);

export const adjOnNodeWriteDemo = onDocumentWritten(
  { document: NODE_PATH, database: DATABASE_ID.demo },
  async (event) => {
    if (!DEMO_WORLD.value()) return;
    await project("demo", event);
  },
);
