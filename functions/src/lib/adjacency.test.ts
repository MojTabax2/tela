import { describe, expect, it } from "vitest";
import { forCaller, type Adjacency } from "./adjacency.ts";

describe("forCaller", () => {
  const adj: Adjacency = {
    "demo-linus": { "demo-grace": { r: 8 }, judgeB: { r: 6 }, "e:sergey-brin": { r: 9 } },
    "demo-jean": { judgeA: { r: 5 } },
    judgeB: { "demo-linus": { r: 9 }, "demo-hedy": { r: 10 } },
  };

  it("keeps only the synthetic network, public figures and you in the demo world", () => {
    const view = forCaller("demo", adj, "judgeA");
    expect(Object.keys(view).sort()).toEqual(["demo-jean", "demo-linus"]);
    expect(Object.keys(view["demo-linus"]!).sort()).toEqual(["demo-grace", "e:sergey-brin"]);
    expect(view["demo-jean"]).toEqual({ judgeA: { r: 5 } });
  });

  it("leaves the real world alone", () => {
    expect(forCaller("real", adj, "judgeA")).toBe(adj);
  });
});
