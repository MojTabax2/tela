import { describe, expect, it } from "vitest";
import { MapNode, isOnboarded, isValidDob, OnboardingInput, sectorOf } from "./index.ts";

const today = new Date("2026-11-28T12:00:00Z");

describe("profile gate", () => {
  it("accepts real dates of birth for people 13 and older", () => {
    expect(isValidDob("1994-06-12", today)).toBe(true);
    expect(isValidDob("2013-11-27", today)).toBe(true);
    expect(isValidDob("2014-01-01", today)).toBe(false); // under 13
    expect(isValidDob("1994-02-30", today)).toBe(false); // not a date
    expect(isValidDob("94-06-12", today)).toBe(false);
    expect(isValidDob("1890-01-01", today)).toBe(false);
  });

  it("requires all four fields, with a fact of 3–200 characters", () => {
    const ok = { name: "Sam Rivera", dob: "1994-06-12", email: "Sam@Example.com ", fact: { text: "Sailed solo to Hawaii" } };
    const parsed = OnboardingInput.parse(ok);
    expect(parsed.email).toBe("sam@example.com");
    expect(parsed.fact.visible).toBe(true);
    expect(OnboardingInput.safeParse({ ...ok, name: " " }).success).toBe(false);
    expect(OnboardingInput.safeParse({ ...ok, email: "sam@example" }).success).toBe(false);
    expect(OnboardingInput.safeParse({ ...ok, fact: { text: "hi" } }).success).toBe(false);
  });

  it("isOnboarded needs the flag and valid fields", () => {
    const profile = { name: "Sam", dob: "1994-06-12", email: "sam@example.com", fact: { text: "Sailed solo", visible: true } };
    expect(isOnboarded({ ...profile, onboarded: true })).toBe(true);
    expect(isOnboarded({ ...profile, onboarded: false })).toBe(false);
    expect(isOnboarded({ name: "Sam", onboarded: true })).toBe(false);
    expect(isOnboarded(null)).toBe(false);
  });
});

describe("map nodes", () => {
  it("parses a person with defaults and maps types to sectors", () => {
    const n = MapNode.parse({ kind: "person", name: "Linus", type: "close_friend", value: 9 });
    expect(n.traits).toEqual([]);
    expect(n.linkStatus).toBe("none");
    expect(sectorOf(n)).toBe("friends");
    expect(sectorOf({ kind: "person", type: "partner" })).toBe("family");
    expect(sectorOf({ kind: "place", type: "conference" })).toBe("community");
    expect(sectorOf({ kind: "place", type: "work" })).toBe("work");
  });

  it("rejects out-of-range values and place-only types on people", () => {
    expect(MapNode.safeParse({ kind: "person", name: "X", type: "friend", value: 11 }).success).toBe(false);
    expect(MapNode.safeParse({ kind: "person", name: "X", type: "school", value: 5 }).success).toBe(false);
    expect(MapNode.safeParse({ kind: "place", name: "Acme", type: "work", value: 5, website: "acme.example" }).success).toBe(true);
  });
});
