import { HttpsError, onCall } from "firebase-functions/https";
import { logger } from "firebase-functions";
import {
  EnterDemoV1Request,
  isOnboarded,
  parseMapNode,
  ProfileDoc,
  profileNameParts,
  type EnterDemoV1Response,
} from "@tela/core";
import { CALLABLE_INVOKER, DEMO_WORLD, ENFORCE_APP_CHECK } from "../config.ts";
import { dbFor, worldOf } from "../lib/world.ts";

/** Profile fields carried from your real profile into the demo world (never your map). */
const COPY_FIELDS = [
  "firstName",
  "lastName",
  "name",
  "dob",
  "email",
  "emailVerified",
  "fact",
  "phones",
  "emails",
  "socials",
  "city",
  "work",
  "school",
  "bio",
  "interests",
] as const;

const LAST_NAME_TOKEN = "{{you.lastName}}";

/**
 * Sets up the caller's place in the demo world (docs/07-demo-world.md §1). Idempotent:
 * 1. First entry: copies the gate fields (and the rest of your profile) from your real
 *    profile, so you don't onboard twice. Your real map is never copied.
 * 2. Builds your demo map from the "you" template (demoTemplate/you): family takes your
 *    last name, friends and coworkers are linked to synthetic Tela users. The adj trigger
 *    then projects it into the routing graph.
 * `reset` deletes your demo map and rebuilds it.
 */
export const enterDemoV1 = onCall(
  { enforceAppCheck: ENFORCE_APP_CHECK, memory: "512MiB", invoker: CALLABLE_INVOKER },
  async (request): Promise<EnterDemoV1Response> => {
    const uid = request.auth?.uid;
    if (!uid) throw new HttpsError("unauthenticated", "Sign in first.");
    if (worldOf(request) !== "demo" || !DEMO_WORLD.value()) {
      throw new HttpsError("failed-precondition", "Switch on Demo mode first.");
    }
    const parsed = EnterDemoV1Request.safeParse(request.data ?? {});
    if (!parsed.success) throw new HttpsError("invalid-argument", "Invalid request.", parsed.error.issues);

    const demo = dbFor("demo");
    const real = dbFor("real");
    const profileRef = demo.doc(`users/${uid}`);
    const nodesCol = demo.collection(`users/${uid}/nodes`);

    // 1. Profile: mirror the real one on first entry.
    let profileCopied = false;
    let demoProfile = (await profileRef.get()).data();
    if (!isOnboarded(ProfileDoc.safeParse(demoProfile ?? {}).data)) {
      const realProfile = (await real.doc(`users/${uid}`).get()).data();
      if (realProfile && isOnboarded(ProfileDoc.safeParse(realProfile).data)) {
        const copy: Record<string, unknown> = { onboarded: true, copiedFromReal: true, updatedAt: new Date() };
        for (const f of COPY_FIELDS) if (realProfile[f] !== undefined) copy[f] = realProfile[f];
        await profileRef.set(copy, { merge: true });
        demoProfile = { ...demoProfile, ...copy };
        profileCopied = true;
      }
    }
    const profile = ProfileDoc.safeParse(demoProfile ?? {}).data;
    if (!isOnboarded(profile)) {
      return { profileCopied, nodesCreated: 0, needsOnboarding: true };
    }

    // 2. Map: instantiate the template once (or again after a reset).
    if (parsed.data.reset) {
      const existing = await nodesCol.listDocuments();
      for (let i = 0; i < existing.length; i += 450) {
        const batch = demo.batch();
        for (const ref of existing.slice(i, i + 450)) batch.delete(ref);
        await batch.commit();
      }
    } else if (!(await nodesCol.limit(1).get()).empty) {
      return { profileCopied, nodesCreated: 0, needsOnboarding: false };
    }

    const template = (await demo.doc("demoTemplate/you").get()).data() as { nodes?: Array<Record<string, unknown>> } | undefined;
    if (!template?.nodes?.length) {
      logger.error("demoTemplate/you is missing: seed the demo database first (scripts/demo-seed.mjs).");
      throw new HttpsError("failed-precondition", "The demo world isn't ready yet.");
    }

    const { lastName } = profileNameParts(profile);
    let created = 0;
    for (let i = 0; i < template.nodes.length; i += 450) {
      const batch = demo.batch();
      for (const raw of template.nodes.slice(i, i + 450)) {
        const { id, ...rest } = raw as { id: string } & Record<string, unknown>;
        const personalized = personalize(rest, lastName);
        const node = parseMapNode(personalized);
        if (!node.success) {
          logger.warn(`template node ${id} is invalid; skipped`, node.error.issues);
          continue;
        }
        // Template ids become doc ids, so placeId references keep working.
        batch.set(nodesCol.doc(id), { ...node.data, source: "seed", createdAt: new Date(), updatedAt: new Date() });
        created++;
      }
      await batch.commit();
    }
    return { profileCopied, nodesCreated: created, needsOnboarding: false };
  },
);

/** Family members take your last name; without one they're first-name only. */
function personalize(node: Record<string, unknown>, lastName: string | undefined): Record<string, unknown> {
  if (node.lastName !== LAST_NAME_TOKEN) return node;
  const out = { ...node };
  if (lastName) {
    out.lastName = lastName;
    out.name = `${String(out.firstName)} ${lastName}`;
  } else {
    delete out.lastName;
    out.name = String(out.firstName);
  }
  return out;
}
