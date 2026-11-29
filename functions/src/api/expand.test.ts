import { describe, expect, it } from "vitest";
import { distance } from "./expand.ts";

describe("expand distance", () => {
  // you → linus → grace → dennis; faint links don't count.
  const adj = {
    you: { linus: { r: 9 }, bob: { r: 5, faint: true } },
    linus: { grace: { r: 8.5 } },
    grace: { dennis: { r: 9 } },
    bob: { grace: { r: 6 } },
  };
  it("counts confirmed links only", () => {
    expect(distance(adj, "you", "linus")).toBe(1);
    expect(distance(adj, "you", "grace")).toBe(2);
    expect(distance(adj, "you", "dennis")).toBe(3);
    expect(distance(adj, "you", "dennis", 2)).toBeNull();
    expect(distance(adj, "you", "bob")).toBeNull();
  });
});
