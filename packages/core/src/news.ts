import { z } from "zod";
import { NodeTrait } from "./node.ts";
import { ISO_DATE } from "./profile.ts";

/**
 * News Pull (docs/03-architecture.md §6). News lives on its node; only `major` items
 * are pushed app-wide. Each item may carry a suggested dated trait.
 */
export const NEWS_SOURCES = ["web", "life_event"] as const;
export const NEWS_ACTIONS = ["congratulate", "gift", "reach_out", "none"] as const;
export const SUGGESTION_STATES = ["none", "pending", "accepted", "dismissed"] as const;

export const NewsItem = z.object({
  nodeId: z.string(),
  nodeName: z.string(),
  headline: z.string().max(300),
  summary: z.string().max(800).optional(),
  url: z.string().max(1000).optional(),
  /** When it happened (YYYY-MM-DD). */
  date: z.string().regex(ISO_DATE),
  source: z.enum(NEWS_SOURCES),
  /** Grounding sources (web news). */
  sources: z.array(z.object({ uri: z.string(), title: z.string().optional() })).max(8).default([]),
  /** Google Search suggestions (grounding `searchEntryPoint.renderedContent`), shown with web results as required. */
  searchHtml: z.string().max(40000).optional(),
  importance: z.number().min(1).max(5),
  /** Very big news (engagement, birth, death, moving city, new job, founding/acquisition, big award). */
  major: z.boolean(),
  /** Why it matters to you (private review). */
  why: z.string().max(400).optional(),
  action: z.enum(NEWS_ACTIONS).default("none"),
  suggestedTrait: NodeTrait.optional(),
  suggestion: z.enum(SUGGESTION_STATES).default("none"),
  read: z.boolean().default(false),
});
export type NewsItem = z.infer<typeof NewsItem>;

/** Stable document id for a news item, so pulling twice never duplicates (FNV-1a). */
export function newsId(nodeId: string, key: string): string {
  let h = 2166136261;
  for (const ch of `${nodeId}|${key}`) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return `n${(h >>> 0).toString(36)}`;
}

/* ---------- birthdays ---------- */

export interface UpcomingBirthday<T> {
  item: T;
  /** Days until the next birthday (0 = today). */
  inDays: number;
  /** Age they turn. */
  turns: number;
  /** YYYY-MM-DD of the next birthday. */
  date: string;
}

/** Reminder days before a birthday (docs/02-product-scope.md M9). */
export const REMINDER_DAYS = [10, 7, 5, 3] as const;

/** This device's calendar date as a UTC-midnight Date (birthdays are compared by calendar day). */
/** What to do about someone's very big news: a note to draft, and gift or gesture ideas. */
export interface NewsSteps {
  tone: "good" | "sad";
  /** "Draft a congratulations note" */
  note: string;
  /** "Engagement gift ideas", and the occasion the ideas are for. */
  gift: { label: string; occasion: string };
}

const OCCASIONS: ReadonlyArray<readonly [RegExp, string, string]> = [
  [/\bengag(ed|ement)\b/, "Engagement", "engagement"],
  [/\b(married|wedding|newlyweds?)\b/, "Wedding", "wedding"],
  [/\b(baby|newborn|born|birth of|expecting|pregnan)/, "New-baby", "new baby"],
  [/\bgraduat/, "Graduation", "graduation"],
  [/\bretir/, "Retirement", "retirement"],
  [/\b(moved|moving|relocat\w*|new (home|house|place)|bought a (house|home))\b/, "Housewarming", "housewarming"],
  [/\b(open(ed|ing|s)?|launch(ed|es|ing)?|found(ed|s|ing)|bakery|restaurant|her own|his own|their own)\b/, "Opening-day", "opening or launch"],
  [/\b(promot\w*|new (job|role)|joins|joined|hired|named|appointed|starts? as)\b/, "New-job", "new job"],
  [/\b(award|won|wins|prize|honou?red|medal)\b/, "Celebration", "award"],
];

/** Next steps for very big news (null for anything smaller). */
export function newsSteps(item: { headline: string; summary?: string | undefined; major: boolean }): NewsSteps | null {
  if (!item.major) return null;
  const t = `${item.headline} ${item.summary ?? ""}`.toLowerCase();
  if (/\b(died|dies|passed away|passing of|funeral|in memoriam|lost (his|her|their) (mother|father|mom|dad|wife|husband|partner|son|daughter))\b/.test(t)) {
    return { tone: "sad", note: "Draft a condolence note", gift: { label: "Ways to show you care", occasion: "condolences (a kind gesture, not a gift)" } };
  }
  const hit = OCCASIONS.find(([re]) => re.test(t));
  return { tone: "good", note: "Draft a congratulations note", gift: { label: `${hit?.[1] ?? "Celebration"} gift ideas`, occasion: hit?.[2] ?? "celebration" } };
}

export function localToday(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
}

/**
 * People with a birthday in the next `windowDays`, closest first, among those you're at
 * least `minValue` close to. Dates are compared in UTC calendar days.
 */
export function upcomingBirthdays<T extends { node: { kind: string; value: number; dob?: string | undefined } }>(
  items: readonly T[],
  today: Date = localToday(),
  { minValue = 7, windowDays = 10 }: { minValue?: number; windowDays?: number } = {},
): UpcomingBirthday<T>[] {
  const t0 = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const out: UpcomingBirthday<T>[] = [];
  for (const item of items) {
    const { kind, value, dob } = item.node;
    if (kind !== "person" || !dob || value < minValue || !ISO_DATE.test(dob)) continue;
    const [y, m, d] = dob.split("-").map(Number) as [number, number, number];
    let year = today.getUTCFullYear();
    let next = Date.UTC(year, m - 1, d);
    if (next < t0) next = Date.UTC(++year, m - 1, d);
    const inDays = Math.round((next - t0) / 86_400_000);
    if (inDays <= windowDays) out.push({ item, inDays, turns: year - y, date: new Date(next).toISOString().slice(0, 10) });
  }
  return out.sort((a, b) => a.inDays - b.inDays);
}
