import { describe, expect, it } from "vitest";
import { checkBirthday, checkCity, checkEmail, checkName, checkPhone, checkSocial, checkWebsite, countryFromLocale } from "./validate.ts";

const value = <T>(r: { ok: boolean; value?: T }) => (r.ok ? r.value : undefined);

describe("input checks", () => {
  it("names: letters in any script, no digits", () => {
    expect(value(checkName("  Grace   Lamport "))).toBe("Grace Lamport");
    expect(checkName("Zoë O’Brien-Søren").ok).toBe(true);
    expect(checkName("李 小龍").ok).toBe(true);
    expect(checkName("R2D2").ok).toBe(false);
    expect(checkName("").ok).toBe(false);
  });

  it("emails need a real-looking domain", () => {
    expect(value(checkEmail(" Sam@Example.COM "))).toBe("sam@example.com");
    expect(checkEmail("sam@example").ok).toBe(false);
    expect(checkEmail("sam example.com").ok).toBe(false);
    expect(checkEmail("sam@exa_mple.com").ok).toBe(false);
  });

  it("phones normalize to E.164, national numbers use the locale's country", () => {
    expect(value(checkPhone("(415) 555-0142", "US"))?.e164).toBe("+14155550142");
    expect(value(checkPhone("+44 20 7946 0958", "US"))?.e164).toBe("+442079460958");
    expect(checkPhone("12345", "US").ok).toBe(false);
    expect(countryFromLocale("en-GB")).toBe("GB");
    expect(countryFromLocale("fr")).toBe("US");
  });

  it("cities: letters first, commas fine", () => {
    expect(value(checkCity("oakland ,CA"))).toBe("oakland, CA");
    expect(checkCity("São Paulo, Brazil").ok).toBe(true);
    expect(checkCity("94110").ok).toBe(false);
    expect(checkCity("x").ok).toBe(false);
  });

  it("socials accept @handles and pasted profile links", () => {
    expect(value(checkSocial("Instagram", "@sam.rivera"))).toBe("sam.rivera");
    expect(value(checkSocial("X", "https://twitter.com/sam_r/status/1"))).toBe("sam_r");
    expect(value(checkSocial("LinkedIn", "linkedin.com/in/sam-rivera-42/"))).toBe("sam-rivera-42");
    expect(value(checkSocial("Bluesky", "sam"))).toBe("sam.bsky.social");
    expect(value(checkSocial("GitHub", "github.com/samr"))).toBe("samr");
    expect(checkSocial("X", "this_handle_is_way_too_long").ok).toBe(false);
    expect(checkSocial("Instagram", "https://x.com/sam").ok).toBe(false);
  });

  it("websites and birthdays", () => {
    expect(value(checkWebsite("northwind.example"))).toBe("https://northwind.example");
    expect(checkWebsite("not a site").ok).toBe(false);
    const today = new Date("2026-11-29T00:00:00Z");
    expect(checkBirthday("2019-02-28", today).ok).toBe(true);
    expect(checkBirthday("2027-01-01", today).ok).toBe(false);
    expect(checkBirthday("2019-02-30", today).ok).toBe(false);
  });
});
