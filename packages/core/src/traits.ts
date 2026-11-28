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
