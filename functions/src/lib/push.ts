import { FieldValue, type Firestore } from "firebase-admin/firestore";
import { getMessaging } from "firebase-admin/messaging";
import { logger } from "firebase-functions";

const ORIGIN = "https://tela-be8bc.web.app";

/**
 * Web push to every device someone turned notifications on for (users/{uid}.fcmTokens).
 * Tokens the push service says are gone are removed. Never throws: a push is best effort.
 */
export async function sendPush(db: Firestore, uid: string, msg: { title: string; body?: string; path?: string }): Promise<void> {
  try {
    const ref = db.doc(`users/${uid}`);
    const tokens = ((await ref.get()).get("fcmTokens") as string[] | undefined) ?? [];
    if (!tokens.length) return;
    const res = await getMessaging().sendEachForMulticast({
      tokens,
      notification: { title: msg.title, ...(msg.body ? { body: msg.body } : {}) },
      webpush: { fcmOptions: { link: `${ORIGIN}${msg.path ?? "/"}` } },
    });
    const dead = res.responses
      .map((r, i) => (!r.success && /registration-token-not-registered|invalid-registration-token|invalid-argument/.test(r.error?.code ?? "") ? tokens[i] : null))
      .filter((t): t is string => !!t);
    if (dead.length) await ref.update({ fcmTokens: FieldValue.arrayRemove(...dead) });
  } catch (error) {
    logger.warn("push failed", { error: String(error) });
  }
}
