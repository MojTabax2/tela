import { parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js";

/**
 * Input checks shared by every form (and, later, by matching's normalization).
 * Each returns either a normalized value or a short, human error message.
 * Reads stay lenient (schemas in profile.ts / node.ts); these run on input only.
 */
export type Checked<T = string> = { ok: true; value: T } | { ok: false; error: string };

// WHATWG URL exists in browsers and Node; core's tsconfig is platform-neutral, so declare the bit we use.
declare const URL: new (url: string) => { hostname: string; pathname: string; href: string };

const ok = <T>(value: T): Checked<T> => ({ ok: true, value });
const fail = (error: string): Checked<never> => ({ ok: false, error });

/** Letters (any script), spaces, apostrophes, hyphens and dots. No digits or symbols. */
const NAME_RE = /^[\p{L}\p{M}][\p{L}\p{M}'’. -]*$/u;

export function checkName(raw: string, label = "Name"): Checked {
  const v = raw.trim().replace(/\s+/g, " ");
  if (!v) return fail(`${label} is required`);
  if (v.length > 60) return fail(`${label} is too long`);
  if (!NAME_RE.test(v)) return fail(`${label} can only use letters, spaces, hyphens and apostrophes`);
  return ok(v);
}

/** Like checkName, but empty is fine. */
export function checkOptionalName(raw: string, label = "Last name"): Checked {
  return raw.trim() ? checkName(raw, label) : ok("");
}

const EMAIL_RE = /^[A-Za-z0-9._%+'-]+@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)*\.[A-Za-z]{2,}$/;

export function checkEmail(raw: string): Checked {
  const v = raw.trim().toLowerCase();
  if (!v) return fail("Email is required");
  if (v.length > 120 || !EMAIL_RE.test(v)) return fail("That doesn't look like an email (name@example.com)");
  return ok(v);
}

/**
 * Phone numbers are stored in international E.164 form (+14155550142) so the same
 * number always matches. National formats use the browser's country by default.
 */
export function checkPhone(raw: string, defaultCountry: CountryCode = "US"): Checked<{ e164: string; display: string }> {
  const v = raw.trim();
  if (!v) return fail("Phone is required");
  const parsed = parsePhoneNumberFromString(v, defaultCountry);
  if (!parsed || !parsed.isValid()) return fail("That doesn't look like a valid phone number (include the country code if it's not local)");
  return ok({ e164: parsed.number, display: parsed.formatInternational() });
}

/** Display form of a stored E.164 number; falls back to the raw text. */
export function formatPhone(e164: string): string {
  return parsePhoneNumberFromString(e164)?.formatInternational() ?? e164;
}

/** The country to assume for national numbers, from a locale like "en-US". */
export function countryFromLocale(locale: string | undefined): CountryCode {
  const region = locale?.split(/[-_]/)[1]?.toUpperCase();
  return (region && /^[A-Z]{2}$/.test(region) ? region : "US") as CountryCode;
}

/** "Oakland", "Oakland, CA", "São Paulo, Brazil". Letters first, no stray symbols. */
const CITY_RE = /^[\p{L}\p{M}][\p{L}\p{M}0-9'’. ,()-]*$/u;

export function checkCity(raw: string): Checked {
  const v = raw.trim().replace(/\s+/g, " ").replace(/\s*,\s*/g, ", ");
  if (v.length < 2) return fail("Enter a city, like “Oakland, CA”");
  if (v.length > 80 || !CITY_RE.test(v) || /\d{3,}/.test(v)) return fail("Enter a city, like “Oakland, CA”");
  return ok(v);
}

/** example.com or https://example.com/path → https://example.com/path */
export function checkWebsite(raw: string): Checked {
  let v = raw.trim();
  if (!v) return fail("Website is required");
  if (!/^https?:\/\//i.test(v)) v = `https://${v}`;
  try {
    const url = new URL(v);
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(url.hostname)) return fail("That doesn't look like a website (example.com)");
    return ok(url.href.replace(/\/$/, ""));
  } catch {
    return fail("That doesn't look like a website (example.com)");
  }
}

/* ---------- social handles ---------- */

export const SOCIAL_PLATFORMS = ["Instagram", "LinkedIn", "X", "Bluesky", "GitHub", "TikTok", "Other"] as const;
export type SocialPlatform = (typeof SOCIAL_PLATFORMS)[number];

interface PlatformRule {
  /** Hosts whose profile URLs we accept; the handle is pulled from the path. */
  hosts: string[];
  pathPrefix?: RegExp;
  handle: RegExp;
  hint: string;
}

const PLATFORM: Record<Exclude<SocialPlatform, "Other">, PlatformRule> = {
  Instagram: { hosts: ["instagram.com"], handle: /^[A-Za-z0-9._]{1,30}$/, hint: "letters, numbers, dots and underscores, up to 30" },
  X: { hosts: ["x.com", "twitter.com"], handle: /^[A-Za-z0-9_]{1,15}$/, hint: "letters, numbers and underscores, up to 15" },
  LinkedIn: { hosts: ["linkedin.com"], pathPrefix: /^in\//, handle: /^[A-Za-z0-9-]{3,100}$/, hint: "the part after linkedin.com/in/" },
  GitHub: { hosts: ["github.com"], handle: /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/, hint: "letters, numbers and hyphens, up to 39" },
  Bluesky: { hosts: ["bsky.app"], pathPrefix: /^profile\//, handle: /^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/, hint: "like name.bsky.social" },
  TikTok: { hosts: ["tiktok.com"], handle: /^[A-Za-z0-9._]{2,24}$/, hint: "letters, numbers, dots and underscores, 2 to 24" },
};

/** Accepts "@handle", "handle" or a pasted profile URL; returns the bare handle. */
export function checkSocial(platform: string, raw: string): Checked {
  let v = raw.trim();
  if (!v) return fail("Add a handle");
  const rule = PLATFORM[platform as keyof typeof PLATFORM];
  if (!rule) return v.length <= 80 && !/\s/.test(v) ? ok(v.replace(/^@/, "")) : fail("Handles can't contain spaces");

  if (/^(https?:\/\/)?(www\.|m\.)?[a-z0-9.-]+\.[a-z]{2,}\//i.test(v)) {
    try {
      const url = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`);
      const host = url.hostname.replace(/^(www|m)\./, "");
      if (!rule.hosts.includes(host)) return fail(`That link isn't a ${platform} profile`);
      let path = url.pathname.replace(/^\/+|\/+$/g, "");
      if (rule.pathPrefix) path = path.replace(rule.pathPrefix, "");
      v = path.split("/")[0] ?? "";
    } catch {
      return fail(`That link isn't a ${platform} profile`);
    }
  }
  v = v.replace(/^@/, "");
  if (platform === "Bluesky" && v && !v.includes(".")) v = `${v}.bsky.social`;
  if (!rule.handle.test(v)) return fail(`${platform} handles use ${rule.hint}`);
  return ok(platform === "Bluesky" ? v.toLowerCase() : v);
}

/** A person's birthday: a real date, not in the future, at most 120 years ago. */
export function checkBirthday(raw: string, today: Date = new Date()): Checked {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return fail("Enter a full date");
  const d = new Date(`${raw}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== raw) return fail("That date doesn't exist");
  if (d.getTime() > today.getTime()) return fail("Birthdays can't be in the future");
  if (today.getUTCFullYear() - d.getUTCFullYear() > 120) return fail("That's more than 120 years ago");
  return ok(raw);
}
