/**
 * Holidays worth a note to your people (US defaults). Fixed dates, US weekday rules, and a
 * short table for lunar or lunisolar ones. `who` says whom to keep in mind.
 */
export interface Holiday {
  id: string;
  name: string;
  /** YYYY-MM-DD (first day, for multi-day holidays). */
  date: string;
  who: "everyone" | "partner" | "parents";
}

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

/** The nth weekday (0 = Sunday) of a month, e.g. Mother's Day = 2nd Sunday of May. */
function nthWeekday(y: number, month: number, weekday: number, n: number): string {
  const first = new Date(Date.UTC(y, month - 1, 1)).getUTCDay();
  return ymd(y, month, 1 + ((weekday - first + 7) % 7) + (n - 1) * 7);
}

/** Lunar and lunisolar dates (first day). */
const TABLE: Record<string, Record<number, string>> = {
  hanukkah: { 2025: "2025-12-14", 2026: "2026-12-04", 2027: "2027-12-24", 2028: "2028-12-12" },
  "lunar-new-year": { 2026: "2026-02-17", 2027: "2027-02-06", 2028: "2028-01-26" },
};

export function holidaysOf(year: number): Holiday[] {
  const list: Holiday[] = [
    { id: "new-year", name: "New Year's Day", date: ymd(year, 1, 1), who: "everyone" },
    { id: "valentines", name: "Valentine's Day", date: ymd(year, 2, 14), who: "partner" },
    { id: "mothers-day", name: "Mother's Day", date: nthWeekday(year, 5, 0, 2), who: "parents" },
    { id: "fathers-day", name: "Father's Day", date: nthWeekday(year, 6, 0, 3), who: "parents" },
    { id: "thanksgiving", name: "Thanksgiving", date: nthWeekday(year, 11, 4, 4), who: "everyone" },
    { id: "christmas", name: "Christmas", date: ymd(year, 12, 25), who: "everyone" },
  ];
  if (TABLE.hanukkah?.[year]) list.push({ id: "hanukkah", name: "Hanukkah", date: TABLE.hanukkah[year]!, who: "everyone" });
  if (TABLE["lunar-new-year"]?.[year]) list.push({ id: "lunar-new-year", name: "Lunar New Year", date: TABLE["lunar-new-year"][year]!, who: "everyone" });
  return list;
}

/** Holidays in the next `days` (today included), soonest first, with days to go. */
export function upcomingHolidays(today: Date, days = 30): Array<Holiday & { inDays: number }> {
  const t0 = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const y = today.getUTCFullYear();
  return [...holidaysOf(y), ...holidaysOf(y + 1)]
    .map((h) => ({ ...h, inDays: Math.round((Date.parse(`${h.date}T00:00:00Z`) - t0) / 86_400_000) }))
    .filter((h) => h.inDays >= 0 && h.inDays <= days)
    .sort((a, b) => a.inDays - b.inDays);
}

/** Close enough to keep in mind for holidays (closeness on your map). */
export const KEEP_IN_MIND_MIN = 6;

/** Whom to keep in mind for a holiday, closest first. */
export function keepInMind<T extends { node: { kind: string; value: number; type?: string; subtype?: string | undefined } }>(
  h: Pick<Holiday, "who">,
  items: readonly T[],
  max = 8,
): T[] {
  return items
    .filter((s) => {
      const n = s.node;
      if (n.kind !== "person") return false;
      if (h.who === "partner") return n.type === "partner";
      if (h.who === "parents") return n.type === "family" && (n.subtype === "parent" || n.subtype === "grandparent");
      return n.value >= KEEP_IN_MIND_MIN;
    })
    .sort((a, b) => b.node.value - a.node.value)
    .slice(0, max);
}
