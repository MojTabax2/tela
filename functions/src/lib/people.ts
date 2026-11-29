import { FieldValue, type Firestore } from "firebase-admin/firestore";
import { ProfileDoc, profileNameParts, type PublicPersonV1 } from "@tela/core";

/** "Product manager at Stripe" from a profile (synthetic demo profiles carry `role` directly). */
export function roleOf(raw: Record<string, unknown> | undefined): string | undefined {
  if (typeof raw?.role === "string" && raw.role) return raw.role;
  const work = raw?.work as { company?: string; title?: string } | undefined;
  if (work?.title && work.company) return `${work.title} at ${work.company}`;
  return work?.title || work?.company || undefined;
}

/** What another Tela user may see about someone: never values, notes, traits or contact details. */
export function publicCard(uid: string, raw: Record<string, unknown> | undefined): PublicPersonV1 {
  const p = ProfileDoc.safeParse(raw ?? {}).data;
  const { firstName, lastName } = profileNameParts(p);
  const fact = raw?.fact as { text?: string; visible?: boolean } | undefined;
  return {
    uid,
    name: [firstName, lastName].filter(Boolean).join(" ") || "Someone on Tela",
    ...(roleOf(raw) ? { role: roleOf(raw) } : {}),
    ...(p?.city ? { city: p.city } : {}),
    ...(p?.bio ? { bio: p.bio } : {}),
    ...(fact?.text && fact.visible !== false ? { fact: fact.text } : {}),
    interests: p?.interests ?? [],
  };
}

export const edgeId = (a: string, b: string) => (a < b ? `${a}_${b}` : `${b}_${a}`);
export const requestId = (from: string, to: string) => `${from}_${to}`;

/** Link two users (faint until the other side accepts). Readable by both parties. */
export async function setEdge(db: Firestore, a: string, b: string, status: "faint" | "confirmed", requestedBy: string): Promise<void> {
  await db.doc(`edges/${edgeId(a, b)}`).set(
    { parties: [a, b].sort(), status, requestedBy, updatedAt: FieldValue.serverTimestamp() },
    { merge: true },
  );
}

/** Confirmed connections of a user (for who sees their news). */
export async function confirmedConnections(db: Firestore, uid: string): Promise<string[]> {
  const snap = await db.collection("edges").where("parties", "array-contains", uid).get();
  return snap.docs.filter((d) => d.get("status") === "confirmed").map((d) => (d.get("parties") as string[]).find((p) => p !== uid)!).filter(Boolean);
}

/** A rating that fits how someone describes the link, for synthetic demo users who "accept" (they have no map). */
export const DEMO_RATING: Record<string, number> = {
  partner: 9.5,
  ex: 3,
  family: 8,
  close_friend: 8,
  friend: 6,
  mentor: 6,
  business_partner: 6,
  coworker: 5.5,
  classmate: 5,
  client: 5,
  neighbor: 4,
  acquaintance: 3.5,
  linkedin: 2,
};
