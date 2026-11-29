import { HttpsError, onCall } from "firebase-functions/https";
import { factsOf, FindV1Request, matchVerdict, MATCH_MIN_FACTS, normEmail, normPhone, type FindV1Response } from "@tela/core";
import { CALLABLE_INVOKER, ENFORCE_APP_CHECK } from "../config.ts";
import { lookup, profileFacts } from "../lib/identity.ts";
import { publicCard } from "../lib/people.ts";
import { dbFor, worldOf } from "../lib/world.ts";

/**
 * Search-to-add (docs/03 §4): finds someone on Tela only from at least 4 correct facts
 * (name, birthday, email, phone, social), no exceptions, and reveals only their name and
 * role. Real world: the blind index of findable facts. Demo world: synthetic people who carry
 * contact facts (the seeded "find me" person).
 */
export const findV1 = onCall({ enforceAppCheck: ENFORCE_APP_CHECK, invoker: CALLABLE_INVOKER }, async (request): Promise<FindV1Response> => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError("unauthenticated", "Sign in first.");
  const parsed = FindV1Request.safeParse(request.data ?? {});
  if (!parsed.success) throw new HttpsError("invalid-argument", "Invalid request.", parsed.error.issues);
  const q = parsed.data;
  const world = worldOf(request);
  const db = dbFor(world);

  const facts = factsOf({
    firstName: q.firstName,
    lastName: q.lastName,
    dob: q.dob,
    emails: q.email ? [q.email] : [],
    phones: q.phone ? [q.phone] : [],
    socials: q.social?.handle ? [q.social] : [],
  });
  if (facts.length < MATCH_MIN_FACTS) return { found: null, given: facts.length };

  let candidates: string[] = [];
  if (world === "real") {
    candidates = [...(await lookup(world, db, "idx", facts)).entries()].filter(([c, n]) => c !== uid && n >= MATCH_MIN_FACTS).map(([c]) => c);
  } else {
    const email = q.email ? normEmail(q.email) : null;
    const phone = q.phone ? normPhone(q.phone) : null;
    const snaps = await Promise.all([
      email ? db.collection("users").where("email", "==", email).limit(5).get() : null,
      phone ? db.collection("users").where("phones", "array-contains", phone).limit(5).get() : null,
    ]);
    candidates = [...new Set(snaps.flatMap((s) => s?.docs.map((d) => d.id) ?? []))].filter((c) => c !== uid);
  }

  for (const c of candidates.slice(0, 5)) {
    const them = (await db.doc(`users/${c}`).get()).data();
    if (!them) continue;
    const v = matchVerdict(facts, profileFacts(them, world === "real"));
    if (v.match && v.shared >= MATCH_MIN_FACTS) {
      const card = publicCard(c, them);
      return { found: { uid: c, name: card.name, ...(card.role ? { role: card.role } : {}) }, given: facts.length };
    }
  }
  return { found: null, given: facts.length };
});
