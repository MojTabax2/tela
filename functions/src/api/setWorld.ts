import { getAuth } from "firebase-admin/auth";
import { HttpsError, onCall } from "firebase-functions/https";
import {
  SetWorldV1Request,
  WORLD_CLAIM,
  hasWorldClaim,
  worldFromClaims,
  type SetWorldV1Response,
  type World,
} from "@tela/core";
import { CALLABLE_INVOKER, DEMO_DEFAULT_ON, DEMO_WORLD, ENFORCE_APP_CHECK } from "../config.ts";

/**
 * Binds the caller's session to a world by setting the `world` custom claim.
 * - With { world }: the Demo mode toggle.
 * - Without it: first sign-in. Applies the default (demo while DEMO_DEFAULT_ON, else real).
 * The client must refresh its ID token when `changed` is true.
 */
export const setWorldV1 = onCall(
  { enforceAppCheck: ENFORCE_APP_CHECK, invoker: CALLABLE_INVOKER },
  async (request): Promise<SetWorldV1Response> => {
    const uid = request.auth?.uid;
    if (!uid) throw new HttpsError("unauthenticated", "Sign in first.");

    const parsed = SetWorldV1Request.safeParse(request.data ?? {});
    if (!parsed.success) {
      throw new HttpsError("invalid-argument", "Invalid request.", parsed.error.issues);
    }

    const demoAvailable = DEMO_WORLD.value();
    const token = request.auth?.token;

    let target: World;
    if (parsed.data.world) {
      target = parsed.data.world;
    } else if (hasWorldClaim(token)) {
      target = worldFromClaims(token);
    } else {
      target = demoAvailable && DEMO_DEFAULT_ON.value() ? "demo" : "real";
    }

    // After teardown, demo sessions fall back to real instead of failing.
    if (target === "demo" && !demoAvailable) {
      if (parsed.data.world === "demo") {
        throw new HttpsError("failed-precondition", "Demo mode isn't available.");
      }
      target = "real";
    }

    const auth = getAuth();
    const user = await auth.getUser(uid);
    const claims = user.customClaims ?? {};
    const changed = claims[WORLD_CLAIM] !== target;
    if (changed) {
      await auth.setCustomUserClaims(uid, { ...claims, [WORLD_CLAIM]: target });
    }

    return { world: target, changed, demoAvailable };
  },
);
