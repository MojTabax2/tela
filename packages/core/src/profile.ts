import { z } from "zod";
import { NodeTrait, TEXT_MAX, TRAIT_CATEGORIES, TRAIT_SENTIMENTS } from "./traits.ts";

/**
 * The profile gate (docs/02-product-scope.md M1): nobody enters the map until
 * a first name, date of birth, one email and one interesting fact are filled in.
 * The Firestore rules mirror these checks (rules/firestore.template.rules).
 */
export const NAME_MAX = 80;
export const NAME_PART_MAX = 60;
export const FACT_MIN = 3;
export const FACT_MAX = 200;
export const MIN_AGE = 13;

/** ISO calendar date, e.g. 1994-06-12. */
export const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
/** Deliberately loose: one @, a dot in the domain, no spaces. Verification is what proves it. */
export const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** "Grace" + "Lamport" → "Grace Lamport". */
export function displayName(firstName: string, lastName?: string | null): string {
  return [firstName.trim(), (lastName ?? "").trim()].filter(Boolean).join(" ");
}

/** Best-effort split of a full name, for documents written before first/last existed. */
export function splitName(name: string): { firstName: string; lastName?: string } {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const [first = "", ...rest] = parts;
  return rest.length ? { firstName: first, lastName: rest.join(" ") } : { firstName: first };
}

/** A real calendar date, at least MIN_AGE years ago and at most 120. */
export function isValidDob(dob: string, today: Date = new Date()): boolean {
  if (!ISO_DATE.test(dob)) return false;
  const date = new Date(`${dob}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== dob) return false;
  const years = (today.getTime() - date.getTime()) / (365.2425 * 24 * 3600 * 1000);
  return years >= MIN_AGE && years <= 120;
}

export const Social = z.object({
  platform: z.string().trim().min(1).max(30),
  handle: z.string().trim().min(1).max(80),
});
export type Social = z.infer<typeof Social>;

/** Your one interesting fact. Structured privately by the AI layer when possible. */
export const ProfileFact = z.object({
  text: z
    .string()
    .trim()
    .min(FACT_MIN, "Share one interesting fact about yourself")
    .max(FACT_MAX, `Keep it under ${FACT_MAX} characters`),
  sentiment: z.enum(TRAIT_SENTIMENTS).optional(),
  object: z.string().max(60).optional(),
  category: z.enum(TRAIT_CATEGORIES).optional(),
  /** Shown to confirmed connections. */
  visible: z.boolean().default(true),
});
export type ProfileFact = z.infer<typeof ProfileFact>;

const firstNameField = z.string().trim().min(1, "Enter your first name").max(NAME_PART_MAX);
const lastNameField = z.string().trim().max(NAME_PART_MAX).optional();

/** What onboarding must collect before the map opens (last name optional but encouraged). */
export const OnboardingInput = z.object({
  firstName: firstNameField,
  lastName: lastNameField,
  dob: z.string().refine((v) => isValidDob(v), `Enter your real date of birth (you must be ${MIN_AGE} or older)`),
  email: z.string().trim().toLowerCase().regex(EMAIL_PATTERN, "Enter a valid email"),
  fact: ProfileFact,
});
export type OnboardingInput = z.infer<typeof OnboardingInput>;

/** The optional rest of your profile. More filled in = easier to find, better introductions. */
export const ProfileDetails = z.object({
  firstName: firstNameField,
  lastName: lastNameField,
  /** Extra emails beyond the primary one (old school or work addresses help matching). */
  emails: z.array(z.string().trim().toLowerCase().regex(EMAIL_PATTERN, "Enter a valid email")).max(3).default([]),
  phones: z.array(z.string().trim().min(5).max(30)).max(3).default([]),
  socials: z.array(Social).max(8).default([]),
  city: z.string().trim().max(80).optional(),
  work: z
    .object({ company: z.string().trim().max(80).optional(), title: z.string().trim().max(80).optional() })
    .optional(),
  school: z.string().trim().max(100).optional(),
  bio: z.string().trim().max(280).optional(),
  interests: z.array(z.string().trim().min(1).max(40)).max(12).default([]),
  /** Your own traits ("Runs a supper club", "Allergic to cats"): same one-liners as on a star. */
  traits: z.array(NodeTrait).max(30).default([]),
});
export type ProfileDetails = z.infer<typeof ProfileDetails>;

/** News you post about yourself lives on your profile for this many days, then you choose to keep it as a trait. */
export const POST_TTL_DAYS = 14;

/**
 * One piece of your own news ("Just got engaged to Mat"). Your confirmed connections see it in their
 * News Pull while it's live. After POST_TTL_DAYS it leaves your profile and you're asked whether to keep
 * it as a trait (`keep` is the private AI's suggested trait wording, e.g. "Engaged to Mat").
 */
export const ProfilePost = z.object({
  id: z.string().min(1).max(40),
  text: z.string().trim().min(1).max(TEXT_MAX),
  date: z.string().regex(ISO_DATE),
  major: z.boolean().default(false),
  keep: z.string().max(TEXT_MAX).optional(),
  category: z.enum(TRAIT_CATEGORIES).optional(),
});
export type ProfilePost = z.infer<typeof ProfilePost>;

/** Days since the post's date (0 on the day). */
export function postAgeDays(post: Pick<ProfilePost, "date">, today: Date = new Date()): number {
  const t0 = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.floor((t0 - Date.parse(`${post.date}T00:00:00Z`)) / 86_400_000);
}

export const isPostLive = (post: Pick<ProfilePost, "date">, today: Date = new Date()) => postAgeDays(post, today) < POST_TTL_DAYS;

/** Details people who know you can find you by (G4 matching). Missing = findable. Name always counts. */
export const FINDABLE_FIELDS = ["email", "phone", "socials", "dob"] as const;
export type FindableField = (typeof FINDABLE_FIELDS)[number];
export const isFindable = (p: { findable?: Record<string, boolean> | undefined } | null | undefined, f: FindableField) => p?.findable?.[f] !== false;

/** users/{uid} as the client reads it. Unknown fields are dropped. */
export const ProfileDoc = ProfileDetails.partial().extend({
  /** Display name, "first last". Kept for rules, search and older documents. */
  name: z.string().optional(),
  dob: z.string().optional(),
  email: z.string().optional(),
  /** True when the email came verified from the sign-in provider (or a verification link). */
  emailVerified: z.boolean().optional(),
  fact: ProfileFact.optional(),
  onboarded: z.boolean().optional(),
  findable: z.record(z.string(), z.boolean()).optional(),
  posts: z.array(ProfilePost).max(20).optional(),
  /** The place node on your map that mirrors your current workplace (kept in sync from Me). */
  workNodeId: z.string().optional(),
  /** When News Pull last ran for you (ISO timestamp); it runs on open if older than 20 hours. */
  lastNewsPullAt: z.string().optional(),
});
export type ProfileDoc = z.infer<typeof ProfileDoc>;

/** First and last name of a stored profile, falling back to the display name. */
export function profileNameParts(p: ProfileDoc | null | undefined): { firstName: string; lastName?: string } {
  if (p?.firstName) return p.lastName ? { firstName: p.firstName, lastName: p.lastName } : { firstName: p.firstName };
  return splitName(p?.name ?? "");
}

/** True only when the stored profile passes the same checks as onboarding. */
export function isOnboarded(profile: ProfileDoc | null | undefined): boolean {
  if (!profile?.onboarded) return false;
  const { firstName, lastName } = profileNameParts(profile);
  return OnboardingInput.safeParse({ firstName, lastName, dob: profile.dob, email: profile.email, fact: profile.fact }).success;
}
