import { describe, expect, it } from "vitest";
import {
  isOnboarded,
  isValidDob,
  MapNode,
  nodeCompleteness,
  OnboardingInput,
  parseMapNode,
  profileCompleteness,
  reachUnlock,
  sectorOf,
  splitName,
  gravityWord,
  warmUpCandidates,
} from "./index.ts";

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

  it("requires first name, DOB, email and a 3–200 character fact; last name is optional", () => {
    const ok = { firstName: "Sam", dob: "1994-06-12", email: "Sam@Example.com ", fact: { text: "Sailed solo to Hawaii" } };
    const parsed = OnboardingInput.parse(ok);
    expect(parsed.email).toBe("sam@example.com");
    expect(parsed.fact.visible).toBe(true);
    expect(OnboardingInput.safeParse({ ...ok, lastName: "Rivera" }).success).toBe(true);
    expect(OnboardingInput.safeParse({ ...ok, firstName: " " }).success).toBe(false);
    expect(OnboardingInput.safeParse({ ...ok, email: "sam@example" }).success).toBe(false);
    expect(OnboardingInput.safeParse({ ...ok, fact: { text: "hi" } }).success).toBe(false);
  });

  it("isOnboarded needs the flag and valid fields, and reads older name-only profiles", () => {
    const profile = { firstName: "Sam", dob: "1994-06-12", email: "sam@example.com", fact: { text: "Sailed solo", visible: true } };
    expect(isOnboarded({ ...profile, onboarded: true })).toBe(true);
    expect(isOnboarded({ ...profile, onboarded: false })).toBe(false);
    expect(isOnboarded({ name: "Sam Rivera", dob: "1994-06-12", email: "sam@example.com", fact: { text: "Sailed solo", visible: true }, onboarded: true })).toBe(true);
    expect(isOnboarded({ name: "Sam", onboarded: true })).toBe(false);
    expect(isOnboarded(null)).toBe(false);
  });

  it("splits full names for older documents", () => {
    expect(splitName("Grace Hopper Lamport")).toEqual({ firstName: "Grace", lastName: "Hopper Lamport" });
    expect(splitName("Hedy")).toEqual({ firstName: "Hedy" });
  });
});

describe("map nodes", () => {
  it("parses a person with defaults and maps types to sectors", () => {
    const n = MapNode.parse({ kind: "person", name: "Linus Engelbart", firstName: "Linus", lastName: "Engelbart", type: "close_friend", value: 9 });
    expect(n.traits).toEqual([]);
    expect(n.linkStatus).toBe("none");
    expect(sectorOf(n)).toBe("friends");
    expect(sectorOf({ kind: "person", type: "partner" })).toBe("family");
    expect(sectorOf({ kind: "place", type: "conference" })).toBe("community");
    expect(sectorOf({ kind: "place", type: "work" })).toBe("work");
  });

  it("upgrades older person documents that only have a full name", () => {
    const r = parseMapNode({ kind: "person", name: "Frances Kernighan", type: "friend", value: 8 });
    expect(r.success).toBe(true);
    if (r.success && r.data.kind === "person") {
      expect(r.data.firstName).toBe("Frances");
      expect(r.data.lastName).toBe("Kernighan");
    }
  });

  it("rejects out-of-range values and place-only types on people", () => {
    const base = { kind: "person", name: "X", firstName: "X" };
    expect(MapNode.safeParse({ ...base, type: "friend", value: 11 }).success).toBe(false);
    expect(MapNode.safeParse({ ...base, type: "school", value: 5 }).success).toBe(false);
    expect(MapNode.safeParse({ kind: "place", name: "Acme", type: "work", value: 5, website: "acme.example" }).success).toBe(true);
  });
});

describe("lighting up", () => {
  it("scores a fresh profile at about a third and points at a social handle next", () => {
    const c = profileCompleteness({ firstName: "Sam", dob: "1994-06-12", email: "s@x.io", fact: { text: "Sailed", visible: true } });
    expect(c.score).toBe(32);
    expect(c.next?.key).toBe("social");
    expect(c.items.reduce((s, i) => s + i.weight, 0)).toBe(100);
  });

  it("asks for contact details first on a new person", () => {
    const n = MapNode.parse({ kind: "person", name: "Linus", firstName: "Linus", type: "friend", value: 6 });
    const c = nodeCompleteness(n);
    expect(c.score).toBe(20);
    expect(c.items.reduce((s, i) => s + i.weight, 0)).toBe(100);
    expect(c.next?.key).toBe("contact");
    expect(c.next?.why).toContain("Linus");
  });

  it("picks high-gravity, low-closeness people to warm up, most untapped first", () => {
    const p = (id: string, value: number, gravity?: number) => ({
      id,
      node: MapNode.parse({ kind: "person", name: id, firstName: id, type: "acquaintance", value, ...(gravity != null ? { gravity } : {}) }),
    });
    const picks = warmUpCandidates([p("anish", 1.5, 7.5), p("mom", 10, 6), p("grace", 3, 9.5), p("raj", 2, 4), p("x", 2)]);
    expect(picks.map((x) => x.item.id)).toEqual(["grace", "anish"]);
    expect(gravityWord(7.5)).toBe("very connected");
  });

  it("unlocks Reach at a 60% profile and 5 people, and always in the demo world", () => {
    expect(reachUnlock(32, 2).unlocked).toBe(false);
    expect(reachUnlock(60, 5).unlocked).toBe(true);
    expect(reachUnlock(60, 4).people.ok).toBe(false);
    expect(reachUnlock(10, 0, true).unlocked).toBe(true);
  });
});
