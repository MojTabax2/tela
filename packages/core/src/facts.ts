import { checkPhone, checkSocial } from "./validate.ts";

/**
 * Identity facts for matching (docs/03-architecture.md §4). Each fact is a normalized
 * "kind:value" string; Functions turn them into HMACs (blind index), so raw values are never
 * stored for lookup. Both sides (a profile and a node on someone's map) normalize the same way.
 */
export type FactKind = "name" | "dob" | "email" | "phone" | "social";

export interface Fact {
  kind: FactKind;
  /** "email:ada@example.com", "phone:+14155550103", "social:instagram:ada.draws", "name:ada rivera", "dob:1994-05-12". */
  key: string;
}

/** Lowercase; Gmail ignores dots and +tags, so we do too. */
export function normEmail(raw: string): string | null {
  const v = raw.trim().toLowerCase();
  const at = v.lastIndexOf("@");
  if (at < 1 || at === v.length - 1) return null;
  let local = v.slice(0, at);
  let domain = v.slice(at + 1);
  if (domain === "googlemail.com") domain = "gmail.com";
  local = local.split("+")[0] ?? local;
  if (domain === "gmail.com") local = local.replaceAll(".", "");
  return local ? `${local}@${domain}` : null;
}

/** E.164, read with the user's region for local numbers. */
export function normPhone(raw: string, region: Parameters<typeof checkPhone>[1] = "US"): string | null {
  const c = checkPhone(raw, region);
  return c.ok ? c.value.e164 : null;
}

/** "platform:handle", lowercase, without @ or profile URLs. */
export function normSocial(platform: string, handle: string): string | null {
  const c = checkSocial(platform, handle);
  const h = (c.ok ? c.value : handle.trim().replace(/^@/, "")).toLowerCase();
  return h ? `${platform.trim().toLowerCase()}:${h}` : null;
}

/** No accents, lowercase, tokens sorted ("Rivera, Ada" and "ada rivera" match). Needs a first and last name. */
export function normName(first: string, last?: string): string | null {
  const tokens = `${first} ${last ?? ""}`
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\s'-]/gu, " ")
    .split(/\s+/)
    .filter(Boolean)
    .sort();
  return tokens.length >= 2 ? tokens.join(" ") : null;
}

export interface FactSource {
  firstName?: string | undefined;
  lastName?: string | undefined;
  dob?: string | undefined;
  emails?: readonly string[];
  phones?: readonly string[];
  socials?: ReadonlyArray<{ platform: string; handle: string }>;
}

/** Every fact we can derive, de-duplicated. */
export function factsOf(src: FactSource, region: Parameters<typeof checkPhone>[1] = "US"): Fact[] {
  const out = new Map<string, Fact>();
  const add = (kind: FactKind, v: string | null) => {
    if (v) out.set(`${kind}:${v}`, { kind, key: `${kind}:${v}` });
  };
  if (src.firstName) add("name", normName(src.firstName, src.lastName));
  if (src.dob && /^\d{4}-\d{2}-\d{2}$/.test(src.dob)) add("dob", src.dob);
  for (const e of src.emails ?? []) add("email", normEmail(e));
  for (const p of src.phones ?? []) add("phone", normPhone(p, region));
  for (const s of src.socials ?? []) add("social", normSocial(s.platform, s.handle));
  return [...out.values()];
}

/** Matching needs this many shared facts (or one fewer plus 2 mutual connections). */
export const MATCH_MIN_FACTS = 4;

/**
 * Do these two people look like the same person? Counts shared facts; a different date of
 * birth on both sides vetoes. `mutual` = confirmed connections they have in common.
 */
export function matchVerdict(
  a: readonly Fact[],
  b: readonly Fact[],
  mutual = 0,
): { match: boolean; shared: number; veto: boolean } {
  const bk = new Set(b.map((f) => f.key));
  const shared = a.filter((f) => bk.has(f.key)).length;
  const aDob = a.find((f) => f.kind === "dob");
  const bDob = b.find((f) => f.kind === "dob");
  const veto = !!aDob && !!bDob && aDob.key !== bDob.key;
  const match = !veto && (shared >= MATCH_MIN_FACTS || (shared >= MATCH_MIN_FACTS - 1 && mutual >= 2));
  return { match, shared, veto };
}
