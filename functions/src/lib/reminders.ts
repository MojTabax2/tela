import type { Firestore } from "firebase-admin/firestore";
import { REMINDER_DAYS, upcomingBirthdays, type PersonNode } from "@tela/core";

/** Reminders go out at 08:00 in this zone, and "today" is its calendar date (no per-user zones yet). */
export const REMINDER_ZONE = "America/Los_Angeles";
/** Only for people you're at least this close to. */
const MIN_CLOSENESS = 7;

/** Today's calendar date in `timeZone`, as a UTC-midnight Date (what upcomingBirthdays compares). */
export function zoneToday(now = new Date(), timeZone = REMINDER_ZONE): Date {
  const ymd = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  return new Date(`${ymd}T00:00:00Z`);
}

const DAY_LABEL = (d: number) => (d === 1 ? "tomorrow" : `in ${d} days`);
const fmt = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

/**
 * Birthday reminders at 10, 7, 5 and 3 days for close people (closeness ≥ 7), written to
 * users/{uid}/notifications. Ids are deterministic and written with create(), so a re-run
 * never duplicates one or resets its read state. Returns how many were new.
 */
export async function writeBirthdayReminders(
  db: Firestore,
  uid: string,
  people: ReadonlyArray<{ id: string; node: PersonNode }>,
  today: Date,
): Promise<number> {
  let sent = 0;
  for (const b of upcomingBirthdays(people, today, { minValue: MIN_CLOSENESS, windowDays: 10 })) {
    if (!(REMINDER_DAYS as readonly number[]).includes(b.inDays)) continue;
    const first = b.item.node.firstName;
    const id = `bday-${b.item.id}-${b.date.slice(0, 4)}-${b.inDays}`;
    try {
      await db.collection("users").doc(uid).collection("notifications").doc(id).create({
        kind: "reminder",
        title: `${first}'s birthday is ${DAY_LABEL(b.inDays)}`,
        body: `${first} turns ${b.turns} on ${fmt(b.date)}. Open their star for gift ideas.`,
        nodeId: b.item.id,
        read: false,
        createdAt: new Date().toISOString(),
      });
      sent++;
    } catch (error) {
      if ((error as { code?: unknown }).code !== 6) throw error; // 6 = ALREADY_EXISTS: sent on an earlier run
    }
  }
  return sent;
}
