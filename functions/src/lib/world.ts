import { getFirestore, type Firestore } from "firebase-admin/firestore";
import type { CallableRequest } from "firebase-functions/https";
import { DATABASE_ID, worldFromClaims, type World } from "@tela/core";

/** The world a request belongs to, read only from the verified ID token. */
export function worldOf(request: Pick<CallableRequest, "auth">): World {
  return worldFromClaims(request.auth?.token);
}

/**
 * The ONLY way server code gets a Firestore handle. Every read and write goes
 * through the database of the caller's world, so the real and demo worlds can't mix.
 */
export function dbFor(world: World): Firestore {
  return world === "real" ? getFirestore() : getFirestore(DATABASE_ID[world]);
}
