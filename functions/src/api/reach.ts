import { HttpsError, onCall } from "firebase-functions/https";
import {
  ProfileDoc,
  profileCompleteness,
  reachUnlock,
  ReachV1Request,
  UNLOCKS,
  type ReachV1Response,
} from "@tela/core";
import { CALLABLE_INVOKER, ENFORCE_APP_CHECK } from "../config.ts";
import { computeReach } from "../lib/reachRoutes.ts";
import { dbFor, worldOf } from "../lib/world.ts";

/**
 * Reach (docs/04-connection-algorithm.md): the top introduction chains from the caller
 * to a Tela user or a public entity. Runs on everyone's private ratings server-side and
 * returns only bands for other people's hops (your own first-hop rating is yours).
 */
export const reachV1 = onCall(
  { enforceAppCheck: ENFORCE_APP_CHECK, memory: "512MiB", invoker: CALLABLE_INVOKER },
  async (request): Promise<ReachV1Response> => {
    const uid = request.auth?.uid;
    if (!uid) throw new HttpsError("unauthenticated", "Sign in first.");
    const parsed = ReachV1Request.safeParse(request.data ?? {});
    if (!parsed.success) throw new HttpsError("invalid-argument", "Invalid request.", parsed.error.issues);
    const target = parsed.data.target;
    if (target === uid) throw new HttpsError("invalid-argument", "That's you.");

    const world = worldOf(request);
    const db = dbFor(world);

    // Soft unlock, re-checked server-side (always open in the demo world).
    if (world === "real") {
      const [profileSnap, peopleAgg] = await Promise.all([
        db.doc(`users/${uid}`).get(),
        db.collection(`users/${uid}/nodes`).where("kind", "==", "person").count().get(),
      ]);
      const score = profileCompleteness(ProfileDoc.safeParse(profileSnap.data() ?? {}).data).score;
      if (!reachUnlock(score, peopleAgg.data().count).unlocked) {
        throw new HttpsError(
          "failed-precondition",
          `Reach unlocks when your star is ${UNLOCKS.reach.profile}% lit and ${UNLOCKS.reach.people} people are on your map.`,
        );
      }
    }

    return computeReach(world, uid, target, 3);
  },
);
