import type { MapNode } from "./node.ts";
import { profileNameParts, type ProfileDoc } from "./profile.ts";

/**
 * "Lighting up": how complete your profile and each person on your map are, and
 * the single most useful thing to add next. Weights favour what makes Tela work
 * (contact details and names drive matching; work, school and city drive Reach).
 */
export interface ChecklistItem {
  key: string;
  label: string;
  /** Why it matters, in one line, shown as the nudge. */
  why: string;
  weight: number;
  done: boolean;
}

export interface Completeness {
  /** 0–100. */
  score: number;
  items: ChecklistItem[];
  /** The highest-weight item still missing. */
  next?: ChecklistItem;
}

function summarize(items: ChecklistItem[]): Completeness {
  const total = items.reduce((s, i) => s + i.weight, 0) || 1;
  const done = items.reduce((s, i) => s + (i.done ? i.weight : 0), 0);
  const next = items.filter((i) => !i.done).sort((a, b) => b.weight - a.weight)[0];
  return { score: Math.round((done / total) * 100), items, ...(next ? { next } : {}) };
}

const has = (v: unknown) => (typeof v === "string" ? v.trim().length > 0 : Array.isArray(v) ? v.length > 0 : v != null);

/** Your profile. The four gate fields are a third of it; the rest is what gets you found. */
export function profileCompleteness(p: ProfileDoc | null | undefined): Completeness {
  const { firstName, lastName } = profileNameParts(p);
  const socials = p?.socials?.length ?? 0;
  return summarize([
    { key: "firstName", label: "First name", why: "So people know it's you", weight: 8, done: has(firstName) },
    { key: "dob", label: "Date of birth", why: "Private; it tells you apart from namesakes", weight: 8, done: has(p?.dob) },
    { key: "email", label: "Email", why: "Private; friends who saved it can find you", weight: 8, done: has(p?.email) },
    { key: "fact", label: "Interesting fact", why: "A conversation starter for introductions", weight: 8, done: has(p?.fact?.text) },
    { key: "phone", label: "Phone number", why: "Friends who saved your number can find you on Tela", weight: 10, done: has(p?.phones) },
    { key: "work", label: "Where you work", why: "Coworkers find you, and Reach can route through your work", weight: 10, done: has(p?.work?.company) },
    { key: "social", label: "A social handle", why: "The strongest signal that a match is really you", weight: 12, done: socials >= 1 },
    { key: "city", label: "City", why: "Helps tell you apart and pick introductions near you", weight: 8, done: has(p?.city) },
    { key: "interests", label: "Three interests", why: "Shared interests make introductions warmer", weight: 8, done: (p?.interests?.length ?? 0) >= 3 },
    { key: "lastName", label: "Last name", why: "Makes you findable by people who know you", weight: 6, done: has(lastName) },
    { key: "school", label: "School", why: "Classmates can find you", weight: 4, done: has(p?.school) },
    { key: "bio", label: "A line about you", why: "What your connections see on your card", weight: 4, done: has(p?.bio) },
    { key: "social2", label: "A second social handle", why: "Two handles make matching nearly certain", weight: 6, done: socials >= 2 },
  ]);
}

/** One person or place on your map. */
export function nodeCompleteness(n: MapNode, attachedCount = 0): Completeness {
  if (n.kind === "place") {
    return summarize([
      { key: "name", label: "Name", why: "", weight: 25, done: true },
      { key: "people", label: "Someone you know there", why: `Add the people you know from ${n.name}`, weight: 30, done: attachedCount > 0 },
      { key: "website", label: "Website", why: "Lets Tela watch it for news", weight: 25, done: has(n.website) },
      { key: "description", label: "Notes", why: `What ${n.name} means to you`, weight: 20, done: has(n.description) },
    ]);
  }
  const first = n.firstName;
  return summarize([
    { key: "firstName", label: "First name", why: "", weight: 10, done: true },
    { key: "value", label: "How close you are", why: "", weight: 10, done: true },
    {
      key: "contact",
      label: "Email or phone",
      why: `Add ${first}'s email or phone. It's how Tela connects you when ${first} joins`,
      weight: 25,
      done: n.contacts.length > 0,
    },
    { key: "lastName", label: "Last name", why: `Add ${first}'s last name so Tela can match them to a profile`, weight: 10, done: has(n.lastName) },
    { key: "birthday", label: "Birthday", why: `Add ${first}'s birthday and Tela reminds you in time`, weight: 10, done: has(n.dob) },
    { key: "trait", label: "A trait", why: `Add something ${first} loves or can't stand; it powers gift ideas`, weight: 10, done: n.traits.length > 0 },
    { key: "description", label: "Notes", why: `Add how you know ${first}`, weight: 10, done: has(n.description) },
    { key: "social", label: "A social handle", why: `Add ${first}'s handle so Tela can be sure it's really them`, weight: 15, done: n.socials.length > 0 },
  ]);
}

/**
 * Soft unlocks: features that open as you fill things in. In the demo world they're
 * always open (its synthetic map is pre-filled), so judges are never blocked.
 */
export const UNLOCKS = {
  reach: { profile: 60, people: 5 },
} as const;

export interface UnlockState {
  unlocked: boolean;
  profile: { have: number; need: number; ok: boolean };
  people: { have: number; need: number; ok: boolean };
}

export function reachUnlock(profileScore: number, peopleCount: number, demoWorld = false): UnlockState {
  const need = UNLOCKS.reach;
  const profile = { have: profileScore, need: need.profile, ok: demoWorld || profileScore >= need.profile };
  const people = { have: peopleCount, need: need.people, ok: demoWorld || peopleCount >= need.people };
  return { unlocked: profile.ok && people.ok, profile, people };
}
