import { logger } from "firebase-functions";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { parseMapNode, type PersonNode, type World } from "@tela/core";
import { DEMO_WORLD } from "../config.ts";
import { REMINDER_ZONE, writeBirthdayReminders, zoneToday } from "../lib/reminders.ts";
import { dbFor } from "../lib/world.ts";

/** One pass over every map in a world: birthday reminders for close people. */
export async function runReminders(world: World, now = new Date()): Promise<{ scanned: number; sent: number }> {
  const db = dbFor(world);
  const today = zoneToday(now);
  // Hackathon scale: one collection-group scan (no index needed). Group by owner.
  const snap = await db.collectionGroup("nodes").get();
  const byUser = new Map<string, Array<{ id: string; node: PersonNode }>>();
  for (const doc of snap.docs) {
    const owner = doc.ref.parent.parent;
    if (!owner || owner.parent.id !== "users") continue;
    const parsed = parseMapNode(doc.data());
    if (!parsed.success || parsed.data.kind !== "person" || !parsed.data.dob) continue;
    byUser.set(owner.id, [...(byUser.get(owner.id) ?? []), { id: doc.id, node: parsed.data }]);
  }
  let sent = 0;
  for (const [uid, people] of byUser) sent += await writeBirthdayReminders(db, uid, people, today);
  return { scanned: snap.size, sent };
}

export const dailyReminders = onSchedule({ schedule: "0 8 * * *", timeZone: REMINDER_ZONE, retryCount: 1 }, async () => {
  const worlds: World[] = DEMO_WORLD.value() ? ["real", "demo"] : ["real"];
  for (const world of worlds) {
    const r = await runReminders(world);
    logger.info("reminders", { world, ...r });
  }
});
