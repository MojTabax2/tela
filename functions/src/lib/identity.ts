import { createHmac, randomBytes } from "node:crypto";
import { FieldValue, type Firestore } from "firebase-admin/firestore";
import { factsOf, isFindable, ProfileDoc, profileNameParts, splitName, type Fact, type PersonNode, type World } from "@tela/core";

/**
 * Blind index for matching (docs/03-architecture.md §4). Facts are stored only as
 * HMAC-SHA256(pepper, "kind:value"), so a leaked index can't be brute-forced without the
 * pepper. One random pepper per world, in a server-only document (`_server/pepper`: rules
 * deny every client read). Moving it to Secret Manager later changes only this file.
 */
const peppers = new Map<World, Promise<Buffer>>();

export function pepperFor(world: World, db: Firestore): Promise<Buffer> {
  let p = peppers.get(world);
  if (!p) {
    p = db.runTransaction(async (tx) => {
      const ref = db.doc("_server/pepper");
      const snap = await tx.get(ref);
      const existing = snap.get("value") as string | undefined;
      if (existing) return Buffer.from(existing, "base64");
      const value = randomBytes(32);
      tx.create(ref, { value: value.toString("base64"), createdAt: FieldValue.serverTimestamp() });
      return value;
    });
    p.catch(() => peppers.delete(world));
    peppers.set(world, p);
  }
  return p;
}

export const hmacOf = (pepper: Buffer, fact: Fact) => createHmac("sha256", pepper).update(fact.key).digest("base64url");

/** A profile's facts: all of them (backfill, which only ever reveals requests to the person themselves), or only findable ones (idx). */
export function profileFacts(raw: unknown, findableOnly: boolean): Fact[] {
  const p = ProfileDoc.safeParse(raw ?? {}).data;
  if (!p) return [];
  const { firstName, lastName } = profileNameParts(p);
  const can = (f: Parameters<typeof isFindable>[1]) => !findableOnly || isFindable(p, f);
  return factsOf({
    firstName,
    lastName,
    dob: can("dob") ? p.dob : undefined,
    emails: can("email") ? [p.email ?? "", ...(p.emails ?? [])].filter(Boolean) : [],
    phones: can("phone") ? (p.phones ?? []) : [],
    socials: can("socials") ? (p.socials ?? []) : [],
  });
}

/** The facts a node on someone's map holds about a person. */
export function nodeFacts(n: PersonNode): Fact[] {
  const names = n.firstName ? { firstName: n.firstName, lastName: n.lastName } : splitName(n.name);
  return factsOf({
    ...names,
    dob: n.dob,
    emails: n.contacts.filter((c) => c.kind === "email").map((c) => c.value),
    phones: n.contacts.filter((c) => c.kind === "phone").map((c) => c.value),
    socials: n.socials,
  });
}

export const sameFacts = (a: readonly Fact[], b: readonly Fact[]) => a.length === b.length && a.every((f) => b.some((g) => g.key === f.key));

/**
 * Applies a fact-set change to an index collection (`idx` holds uids, `shadowIdx` holds
 * "ownerUid/nodeId" refs). Only the differences are written.
 */
export async function reindex(
  world: World,
  db: Firestore,
  collection: "idx" | "shadowIdx",
  member: string,
  before: readonly Fact[],
  after: readonly Fact[],
): Promise<void> {
  const field = collection === "idx" ? "uids" : "refs";
  const pepper = await pepperFor(world, db);
  const b = new Set(before.map((f) => hmacOf(pepper, f)));
  const a = new Set(after.map((f) => hmacOf(pepper, f)));
  const writes: Array<Promise<unknown>> = [];
  for (const h of a) if (!b.has(h)) writes.push(db.doc(`${collection}/${h}`).set({ [field]: FieldValue.arrayUnion(member) }, { merge: true }));
  for (const h of b) if (!a.has(h)) writes.push(db.doc(`${collection}/${h}`).set({ [field]: FieldValue.arrayRemove(member) }, { merge: true }));
  await Promise.all(writes);
}

/** Members per index entry for these facts, counted: how many of the facts each member shares. */
export async function lookup(world: World, db: Firestore, collection: "idx" | "shadowIdx", facts: readonly Fact[]): Promise<Map<string, number>> {
  if (!facts.length) return new Map();
  const field = collection === "idx" ? "uids" : "refs";
  const pepper = await pepperFor(world, db);
  const snaps = await db.getAll(...facts.map((f) => db.doc(`${collection}/${hmacOf(pepper, f)}`)));
  const counts = new Map<string, number>();
  for (const s of snaps) for (const m of (s.get(field) as string[] | undefined) ?? []) counts.set(m, (counts.get(m) ?? 0) + 1);
  return counts;
}
