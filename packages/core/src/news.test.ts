import { describe, expect, it } from "vitest";
import { NewsItem, newsId, upcomingBirthdays } from "./index.ts";

describe("news", () => {
  it("ids are stable and distinct", () => {
    expect(newsId("t-frances", "le-frances-bakery")).toBe(newsId("t-frances", "le-frances-bakery"));
    expect(newsId("t-frances", "a")).not.toBe(newsId("t-frances", "b"));
  });

  it("parses a news item with defaults", () => {
    const n = NewsItem.parse({ nodeId: "t-frances", nodeName: "Frances", headline: "Opened a bakery", date: "2026-11-25", source: "life_event", importance: 4, major: false });
    expect(n.sources).toEqual([]);
    expect(n.suggestion).toBe("none");
    expect(n.read).toBe(false);
  });
});

describe("upcoming birthdays", () => {
  const today = new Date("2026-11-29T15:00:00Z");
  const p = (id: string, value: number, dob?: string) => ({ id, node: { kind: "person", value, ...(dob ? { dob } : {}) } });

  it("finds close people with a birthday in the next 10 days, closest first, across New Year", () => {
    const list = upcomingBirthdays([p("kath", 7.5, "1991-12-06"), p("far", 9, "1990-12-20"), p("loose", 4, "1990-12-01"), p("nodob", 9), p("today", 8, "2000-11-29")], today);
    expect(list.map((b) => [b.item.id, b.inDays, b.turns])).toEqual([
      ["today", 0, 26],
      ["kath", 7, 35],
    ]);
    const ny = upcomingBirthdays([p("jan", 8, "1985-01-03")], new Date("2026-12-28T00:00:00Z"));
    expect(ny[0]?.inDays).toBe(6);
    expect(ny[0]?.date).toBe("2027-01-03");
  });
});

describe("newsSteps", () => {
  it("suggests occasion-specific steps for very big news only", async () => {
    const { newsSteps } = await import("./news.ts");
    expect(newsSteps({ headline: "Just got engaged to Mat!", major: true })?.gift.label).toBe("Engagement gift ideas");
    expect(newsSteps({ headline: "Frances opened her own bakery in Oakland", major: true })?.gift.label).toBe("Opening-day gift ideas");
    expect(newsSteps({ headline: "Promoted to VP of Engineering", major: true })?.gift.label).toBe("New-job gift ideas");
    expect(newsSteps({ headline: "Welcomed a baby girl", major: true })?.gift.label).toBe("New-baby gift ideas");
    expect(newsSteps({ headline: "Her father passed away", major: true })?.tone).toBe("sad");
    expect(newsSteps({ headline: "Ran a 10k", major: false })).toBeNull();
    expect(newsSteps({ headline: "Big week", major: true })?.note).toBe("Draft a congratulations note");
  });
});
