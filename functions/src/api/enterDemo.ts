import { HttpsError, onCall } from "firebase-functions/https";
import { logger } from "firebase-functions";
import { FieldValue, type Firestore } from "firebase-admin/firestore";
import {
  EnterDemoV1Request,
  isOnboarded,
  parseMapNode,
  ProfileDoc,
  profileNameParts,
  type ConnectionRequest,
  type EnterDemoV1Response,
  type PersonNode,
} from "@tela/core";
import { CALLABLE_INVOKER, DEMO_WORLD, ENFORCE_APP_CHECK } from "../config.ts";
import { publicCard, requestId } from "../lib/people.ts";
import { writeBirthdayReminders, zoneToday } from "../lib/reminders.ts";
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
      // The map, and the news and reminders about it, so the demo story replays from the start.
      const existing = [
        ...(await nodesCol.listDocuments()),
        ...(await profileRef.collection("news").listDocuments()),
        ...(await profileRef.collection("notifications").listDocuments()),
      ];
      for (let i = 0; i < existing.length; i += 450) {
        const batch = demo.batch();
        for (const ref of existing.slice(i, i + 450)) batch.delete(ref);
        await batch.commit();
      }
      await profileRef.update({ lastNewsPullAt: FieldValue.delete() });
      await clearConnections(demo, uid);
    } else if (!(await nodesCol.limit(1).get()).empty) {
      return { profileCopied, nodesCreated: 0, needsOnboarding: false };
    }

    const template = (await demo.doc("demoTemplate/you").get()).data() as
      | { nodes?: Array<Record<string, unknown>>; pendingRequests?: Array<{ uid: string; type: string }> }
      | undefined;
    if (!template?.nodes?.length) {
      logger.error("demoTemplate/you is missing: seed the demo database first (scripts/demo-seed.mjs).");
      throw new HttpsError("failed-precondition", "The demo world isn't ready yet.");
    }

    const { lastName } = profileNameParts(profile);
    let created = 0;
    const people: Array<{ id: string; node: PersonNode }> = [];
    for (let i = 0; i < template.nodes.length; i += 450) {
      const batch = demo.batch();
      for (const raw of template.nodes.slice(i, i + 450)) {
        const { id, dobInDays, ...rest } = raw as { id: string; dobInDays?: number } & Record<string, unknown>;
        const personalized = personalize(evergreenBirthday(rest, dobInDays), lastName);
        const node = parseMapNode(personalized);
        if (!node.success) {
          logger.warn(`template node ${id} is invalid; skipped`, node.error.issues);
          continue;
        }
        // Template ids become doc ids, so placeId references keep working.
        batch.set(nodesCol.doc(id), { ...node.data, source: "seed", createdAt: new Date(), updatedAt: new Date() });
        if (node.data.kind === "person") people.push({ id, node: node.data });
        created++;
      }
      await batch.commit();
    }
    // Inbox: people who already had you on their map before you joined ("Jean Postel and 3 others").
    const pending = template.pendingRequests ?? [];
    if (pending.length) {
      const snaps = await demo.getAll(...pending.map((p) => demo.doc(`users/${p.uid}`)));
      const batch = demo.batch();
      pending.forEach((p, i) => {
        const card = publicCard(p.uid, snaps[i]?.data());
        const req: ConnectionRequest = {
          from: p.uid,
          to: uid,
          fromName: card.name,
          ...(card.role ? { fromRole: card.role } : {}),
          ...(card.city ? { fromCity: card.city } : {}),
          ...(card.fact ? { fromFact: card.fact } : {}),
          connectionType: p.type,
          status: "pending",
          via: "backfill",
          createdAt: new Date(Date.now() - (i + 1) * 3_600_000).toISOString(),
        };
        batch.set(demo.doc(`connectionRequests/${requestId(p.uid, uid)}`), req);
      });
      await batch.commit();
    }

    // Today's reminders now, rather than at tomorrow's 08:00 run (Katherine's birthday is in 7 days).
    await writeBirthdayReminders(demo, uid, people, zoneToday());
    return { profileCopied, nodesCreated: created, needsOnboarding: false };
  },
);

/**
 * Template birthdays marked `dobInDays` land N days after today (birth year kept), so the
 * "birthday in 7 days" reminder is always live for whoever enters Demo mode.
 */
function evergreenBirthday(node: Record<string, unknown>, inDays: number | undefined): Record<string, unknown> {
  if (typeof inDays !== "number") return node;
  const year = typeof node.dob === "string" ? node.dob.slice(0, 4) : "1990";
  // Counted from the reminders' calendar day, so "in 7 days" matches the reminder that's written now.
  const d = new Date(zoneToday().getTime() + inDays * 86_400_000);
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  return { ...node, dob: `${year}-${mm === "02" && dd === "29" ? "03" : mm}-${mm === "02" && dd === "29" ? "01" : dd}` };
}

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

/**
 * Reset: your connection requests, links and their echoes in synthetic people's routing
 * entries go, so the Inbox story starts over.
 */
async function clearConnections(db: Firestore, uid: string): Promise<void> {
  const [sent, received, edges] = await Promise.all([
    db.collection("connectionRequests").where("from", "==", uid).get(),
    db.collection("connectionRequests").where("to", "==", uid).get(),
    db.collection("edges").where("parties", "array-contains", uid).get(),
  ]);
  const others = new Set<string>();
  for (const d of [...sent.docs, ...received.docs]) others.add(d.get("from") === uid ? d.get("to") : d.get("from"));
  const batch = db.batch();
  for (const d of [...sent.docs, ...received.docs, ...edges.docs]) batch.delete(d.ref);
  for (const other of others) {
    if (other.startsWith("demo-")) batch.set(db.doc(`adj/${other}`), { out: { [`u:${uid}`]: FieldValue.delete() } }, { merge: true });
  }
  await batch.commit();
}

