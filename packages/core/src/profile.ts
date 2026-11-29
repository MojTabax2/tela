import { z } from "zod";
import { TRAIT_CATEGORIES, TRAIT_SENTIMENTS } from "./traits.ts";

/**
 * The profile gate (docs/02-product-scope.md M1): nobody enters the map until
 * name, date of birth, one email and one interesting fact are filled in.
 * The Firestore rules mirror these checks (rules/firestore.template.rules).
 */
export const NAME_MAX = 80;
export const FACT_MIN = 3;
export const FACT_MAX = 200;
export const MIN_AGE = 13;

/** ISO calendar date, e.g. 1994-06-12. */
export const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
/** Deliberately loose: one @, a dot in the domain, no spaces. Verification is what proves it. */
export const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** A real calendar date, at least MIN_AGE years ago and at most 120. */
export function isValidDob(dob: string, today: Date = new Date()): boolean {
  if (!ISO_DATE.test(dob)) return false;
  const date = new Date(`${dob}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== dob) return false;
  const years = (today.getTime() - date.getTime()) / (365.2425 * 24 * 3600 * 1000);
  return years >= MIN_AGE && years <= 120;
}

/** Your one interesting fact. Structured on-device when the model is available. */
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

/** What onboarding must collect before the map opens. */
export const OnboardingInput = z.object({
  name: z.string().trim().min(1, "Enter your name").max(NAME_MAX),
  dob: z.string().refine((v) => isValidDob(v), `Enter your real date of birth (you must be ${MIN_AGE} or older)`),
  email: z.string().trim().toLowerCase().regex(EMAIL_PATTERN, "Enter a valid email"),
  fact: ProfileFact,
});
export type OnboardingInput = z.infer<typeof OnboardingInput>;

/** users/{uid} as the client reads it. Unknown fields are dropped. */
export const ProfileDoc = z.object({
  name: z.string().optional(),
  dob: z.string().optional(),
  email: z.string().optional(),
  /** True when the email came verified from the sign-in provider (or a verification link). */
  emailVerified: z.boolean().optional(),
  fact: ProfileFact.optional(),
  onboarded: z.boolean().optional(),
  findable: z.record(z.string(), z.boolean()).optional(),
});
export type ProfileDoc = z.infer<typeof ProfileDoc>;

/** True only when the stored profile passes the same checks as onboarding. */
export function isOnboarded(profile: ProfileDoc | null | undefined): boolean {
  if (!profile?.onboarded) return false;
  return OnboardingInput.safeParse({
    name: profile.name,
    dob: profile.dob,
    email: profile.email,
    fact: profile.fact,
  }).success;
}
