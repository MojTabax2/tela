import { parseMapNode } from "@tela/core";

/**
 * The routing graph (`adj/{uid}`) is a projection of a user's map: one entry per
 * node, keyed by what the node points at, so Reach can walk from user to user.
 * Pure functions here; the Firestore trigger only applies their result.
 */

export interface AdjEntry {
  /** The owner's value for this node (0.5–10). Server-only, never shown to others. */
  r: number;
  kind: "person" | "place";
  type: string;
  /** A pending (faint) link to a Tela user. */
  faint: boolean;
  /** The owner's gravity rating for this node, when set (Reach explanations; later scoring). */
  g?: number;
}

interface KeyFields {
  linkedUid?: unknown;
  linkStatus?: unknown;
  publicEntityId?: unknown;
}

const nonEmpty = (v: unknown): v is string => typeof v === "string" && v.length > 0;

/**
 * - `u:<uid>`: the node is linked to a Tela user (link faint or confirmed). A link
 *   that is only *suggested* doesn't route through that user yet.
 * - `e:<entityId>`: a public figure or org (entities/), shared across maps.
 * - `n:<nodeId>`: a person or place only you have.
 */
export function adjKey(nodeId: string, data: KeyFields | null | undefined): string {
  if (data && nonEmpty(data.linkedUid) && (data.linkStatus === "faint" || data.linkStatus === "confirmed")) {
    return `u:${data.linkedUid}`;
  }
  if (data && nonEmpty(data.publicEntityId)) return `e:${data.publicEntityId}`;
  return `n:${nodeId}`;
}

/** The entry for a node document, or null when the document isn't a valid node. */
export function adjEntry(data: unknown): AdjEntry | null {
  const parsed = parseMapNode(data);
  if (!parsed.success) return null;
  const n = parsed.data;
  return { r: n.value, kind: n.kind, type: n.type, faint: n.linkStatus === "faint", ...(n.gravity != null ? { g: n.gravity } : {}) };
}

export interface AdjChange {
  set?: { key: string; entry: AdjEntry };
  remove?: string;
}

/**
 * What to do to `adj/{uid}` for one node write. Idempotent: replaying the same
 * before/after produces the same document.
 */
export function adjChange(nodeId: string, before: unknown, after: unknown): AdjChange {
  const beforeKey = before ? adjKey(nodeId, before as KeyFields) : undefined;
  const entry = after ? adjEntry(after) : null;
  const afterKey = entry ? adjKey(nodeId, after as KeyFields) : undefined;
  const change: AdjChange = {};
  if (entry && afterKey) change.set = { key: afterKey, entry };
  if (beforeKey && beforeKey !== afterKey) change.remove = beforeKey;
  return change;
}
