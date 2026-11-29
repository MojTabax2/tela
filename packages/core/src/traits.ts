import { z } from "zod";

/**
 * A trait is a private one-liner about a person ("Dean hates spiders").
 * The structured form is extracted on-device and kept next to the text.
 */
export const TRAIT_SENTIMENTS = ["likes", "dislikes", "fact"] as const;
export const TRAIT_CATEGORIES = [
  "food",
  "gifts",
  "hobbies",
  "work",
  "family",
  "health",
  "travel",
  "other",
] as const;

/** Traits and news posts are one-liners: at most this many characters. */
export const TEXT_MAX = 100;

const YMD = /^\d{4}-\d{2}-\d{2}$/;

/**
 * A one-liner about someone: a private trait on a node, or one of your own profile traits.
 * Dated facts carry asOf/until ("Lives in Austin, TX as of 11/20/2026"). Text over
 * TEXT_MAX (written before the limit existed) is trimmed on read rather than rejected.
 */
export const NodeTrait = z.object({
  text: z
    .string()
    .trim()
    .min(1)
    .transform((s) => s.slice(0, TEXT_MAX)),
  sentiment: z.enum(TRAIT_SENTIMENTS).optional(),
  object: z.string().max(60).optional(),
  category: z.enum(TRAIT_CATEGORIES).optional(),
  asOf: z.string().regex(YMD).optional(),
  until: z.string().regex(YMD).optional(),
  /** "manual", a news URL, "life_event", or "news" (kept from your own news). */
  source: z.string().max(500).optional(),
});
export type NodeTrait = z.infer<typeof NodeTrait>;

export const StructuredTrait = z.object({
  sentiment: z.enum(TRAIT_SENTIMENTS),
  /** The thing itself, 1–4 words, no person names ("blue flowers"). */
  object: z.string().min(1).max(60),
  category: z.enum(TRAIT_CATEGORIES),
});
export type StructuredTrait = z.infer<typeof StructuredTrait>;

/**
 * JSON Schema for a zod schema, in the shape both Gemini (responseJsonSchema)
 * and Chrome's Prompt API (responseConstraint) accept.
 */
export function toModelJsonSchema(schema: z.ZodType): Record<string, unknown> {
  const json = z.toJSONSchema(schema, { target: "draft-7" }) as Record<string, unknown>;
  delete json.$schema;
  return json;
}
