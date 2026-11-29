import { describe, expect, it } from "vitest";
import { holidaysOf, keepInMind, upcomingHolidays } from "./holidays.ts";

describe("holidays", () => {
  it("computes US weekday holidays", () => {
    const h = Object.fromEntries(holidaysOf(2027).map((x) => [x.id, x.date]));
    expect(h["mothers-day"]).toBe("2027-05-09");
    expect(h["fathers-day"]).toBe("2027-06-20");
    expect(h.thanksgiving).toBe("2027-11-25");
  });
  it("lists the next 30 days across the new year", () => {
    const up = upcomingHolidays(new Date(Date.UTC(2026, 10, 29)));
    expect(up.map((h) => `${h.id}:${h.inDays}`)).toEqual(["hanukkah:5", "christmas:26"]);
  });
  it("keeps the right people in mind", () => {
    const people = [
      { node: { kind: "person", value: 9.5, type: "partner" } },
      { node: { kind: "person", value: 9, type: "family", subtype: "parent" } },
      { node: { kind: "person", value: 5, type: "friend" } },
    ];
    expect(keepInMind({ who: "everyone" }, people)).toHaveLength(2);
    expect(keepInMind({ who: "partner" }, people)).toHaveLength(1);
    expect(keepInMind({ who: "parents" }, people)[0]!.node.subtype).toBe("parent");
  });
});
