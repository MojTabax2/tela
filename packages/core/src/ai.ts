/**
 * Data tiers decide where an AI task may run (docs/03-architecture.md §3).
 * - T0 public:  public web / public figures / org names. Cloud is allowed (grounded search is cloud-only).
 * - T1 private: traits, descriptions, names of the user's people. On-device first; the cloud only sees
 *               a pseudonymized prompt.
 * - T2 secret:  relationship values and crushes. Never sent to any model.
 */
export const DATA_TIERS = ["T0", "T1", "T2"] as const;
export type DataTier = (typeof DATA_TIERS)[number];

/** Where a response was produced. Same string values as Firebase AI Logic's InferenceSource. */
export const INFERENCE_SOURCES = ["on_device", "in_cloud"] as const;
export type InferenceSource = (typeof INFERENCE_SOURCES)[number];

export function assertModelAllowed(tier: DataTier): void {
  if (tier === "T2") {
    throw new Error("T2 (secret) data must never be sent to a model");
  }
}
