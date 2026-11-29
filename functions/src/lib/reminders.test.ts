import { describe, expect, it } from "vitest";
import { zoneToday } from "./reminders.ts";

describe("zoneToday", () => {
  it("uses the Pacific calendar date, not UTC", () => {
    // 07:30 UTC on Nov 30 is still 23:30 on Nov 29 in Los Angeles.
    expect(zoneToday(new Date("2026-11-30T07:30:00Z")).toISOString()).toBe("2026-11-29T00:00:00.000Z");
    expect(zoneToday(new Date("2026-11-30T16:00:00Z")).toISOString()).toBe("2026-11-30T00:00:00.000Z");
  });
});
