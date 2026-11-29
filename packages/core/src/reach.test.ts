import { describe, expect, it } from "vitest";
import { bandOf, findRoutes, graphFromAdjacency, hopStrength, passThrough, REACH } from "./reach.ts";

/**
 * The demo story (docs/07-demo-world.md §2), ratings exactly as in docs/reach-calibration.mjs.
 * Hop [a, b] = [r(asker→receiver), r(receiver→asker)]; Sergey is a public entity (rates nobody).
 */
const story = graphFromAdjacency({
  you: { linus: { r: 9 }, mom: { r: 10 }, radia: { r: 7 }, shafi: { r: 3 }, ilya: { r: 0.5 } },
  linus: { you: { r: 9 }, grace: { r: 8.5 } },
  grace: { linus: { r: 8 }, dennis: { r: 9 }, shafi: { r: 7 } },
  dennis: { grace: { r: 8.5 }, "e:sergey": { r: 9 } },
  mom: { you: { r: 10 }, margaret: { r: 7 } },
  margaret: { mom: { r: 7 }, alan: { r: 9 } },
  alan: { margaret: { r: 9 }, barbara: { r: 8 } },
  barbara: { alan: { r: 7 }, tim: { r: 6 }, "e:sergey": { r: 8 } },
  radia: { you: { r: 6 }, whitfield: { r: 8 } },
  whitfield: { radia: { r: 7 }, judea: { r: 7 } },
  judea: { whitfield: { r: 7 }, "e:sergey": { r: 6 } },
  shafi: { you: { r: 2 }, grace: { r: 8 } },
  ilya: { tim: { r: 7 } },
  tim: { ilya: { r: 7 }, barbara: { r: 7 } },
});

const pct = (x: number) => Math.round(x * 1000) / 10;

describe("reach model", () => {
  it("hop strength: both sides, one side (κ), faint, neither", () => {
    expect(hopStrength(9, 9)).toBeCloseTo(9, 10);
    expect(hopStrength(8.5, 8)).toBeCloseTo(8.5 ** 0.4 * 8 ** 0.6, 10);
    expect(hopStrength(9, undefined)).toBeCloseTo(9 * REACH.KAPPA, 10);
    expect(hopStrength(undefined, 6)).toBeCloseTo(6 * REACH.KAPPA, 10);
    expect(hopStrength(9, 9, true)).toBeCloseTo(9 * 0.8, 10);
    expect(hopStrength(undefined, undefined)).toBe(0);
  });

  it("pass-through and bands", () => {
    expect(passThrough(5)).toBeCloseTo(0.5, 10);
    expect(pct(passThrough(8))).toBe(93.7);
    expect(bandOf(9)).toBe("strong");
    expect(bandOf(7)).toBe("strong");
    expect(bandOf(6)).toBe("good");
    expect(bandOf(5)).toBe("good");
    expect(bandOf(4)).toBe("fair");
    expect(bandOf(2)).toBe("weak");
  });
});

describe("demo story: you → Sergey Brin (golden, matches reach-calibration.mjs)", () => {
  const all = findRoutes(story, "you", "e:sergey", { top: 10 });
  const byFirst = Object.fromEntries(all.routes.map((r) => [r.path[1], r]));

  it("ranks Linus, Mom, Radia with the calibrated probabilities", () => {
    const top3 = findRoutes(story, "you", "e:sergey");
    expect(top3.routes.map((r) => r.path[1])).toEqual(["linus", "mom", "radia"]);
    expect(top3.routes.map((r) => pct(r.probability))).toEqual([50.0, 32.2, 19.1]);
    expect(pct(top3.overall)).toBe(72.6);
  });

  it("finds the exact planted paths", () => {
    expect(byFirst.linus!.path).toEqual(["you", "linus", "grace", "dennis", "e:sergey"]);
    expect(byFirst.mom!.path).toEqual(["you", "mom", "margaret", "alan", "barbara", "e:sergey"]);
    expect(byFirst.radia!.path).toEqual(["you", "radia", "whitfield", "judea", "e:sergey"]);
  });

  it("a weak first hop sinks an otherwise great route; the LinkedIn trap is near zero", () => {
    expect(pct(byFirst.shafi!.probability)).toBe(4.1);
    expect(byFirst.shafi!.path).toEqual(["you", "shafi", "grace", "dennis", "e:sergey"]);
    expect(pct(byFirst.ilya!.probability)).toBe(0.5);
    expect(byFirst.ilya!.path).toEqual(["you", "ilya", "tim", "barbara", "e:sergey"]);
    expect(byFirst.shafi!.weakest).toBe(0);
  });

  it("reports hops with strengths, bands and the weakest link", () => {
    const r = byFirst.radia!;
    expect(r.hops).toHaveLength(4);
    expect(r.hops[3]).toMatchObject({ from: "judea", to: "e:sergey", band: "good" });
    expect(r.hops[3]!.strength).toBeCloseTo(6 * REACH.KAPPA, 10);
    expect(r.weakest).toBe(3); // Judea → Sergey (one-sided 6 × κ) is the weakest hop
    expect(all.searched).toBeGreaterThanOrEqual(14);
  });
});

describe("search properties", () => {
  it("respects maxHops (Sergey is 4 hops away)", () => {
    expect(findRoutes(story, "you", "e:sergey", { maxHops: 3 }).routes).toEqual([]);
    const four = findRoutes(story, "you", "e:sergey", { maxHops: 4, top: 10 });
    expect(four.routes.every((r) => r.hops.length <= 4)).toBe(true);
    expect(four.routes.map((r) => r.path[1])).not.toContain("mom"); // Mom's route needs 5
  });

  it("returns nothing for an unreachable target and for source = target", () => {
    expect(findRoutes(story, "you", "nobody").routes).toEqual([]);
    expect(findRoutes(story, "you", "you").routes).toEqual([]);
  });

  it("never revisits a node or routes back through the source", () => {
    const g = graphFromAdjacency({
      a: { b: { r: 9 }, c: { r: 9 } },
      b: { a: { r: 9 }, c: { r: 9 } },
      c: { a: { r: 9 }, b: { r: 9 }, t: { r: 9 } },
    });
    for (const r of findRoutes(g, "a", "t", { top: 10 }).routes) {
      expect(new Set(r.path).size).toBe(r.path.length);
      expect(r.path.indexOf("a")).toBe(0);
    }
  });

  it("does not route through people who aren't on Tela (no out-ratings)", () => {
    const g = graphFromAdjacency({
      you: { ghost: { r: 10 } },
      x: { ghost: { r: 10 }, t: { r: 9 } },
    });
    // ghost is only a node on others' maps; it can't pass an ask along.
    expect(findRoutes(g, "you", "t").routes).toEqual([]);
  });

  it("ranks a faint link below the same link once confirmed", () => {
    const g = (faint: boolean) =>
      graphFromAdjacency({ you: { m: { r: 8, faint } }, m: { you: { r: 8 }, t: { r: 8 } } });
    expect(findRoutes(g(true), "you", "t").routes[0]!.probability).toBeLessThan(findRoutes(g(false), "you", "t").routes[0]!.probability);
  });

  it("searches 1,000 people × 25 ties in well under 200 ms", () => {
    let seed = 42;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const N = 1000;
    const adj: Record<string, Record<string, { r: number }>> = {};
    for (let i = 0; i < N; i++) {
      const edges: Record<string, { r: number }> = {};
      for (let k = 0; k < 25; k++) {
        const j = Math.floor(rnd() * N);
        if (j !== i) edges[`u${j}`] = { r: Math.round((0.5 + rnd() * 9.5) * 2) / 2 };
      }
      adj[`u${i}`] = edges;
    }
    adj.u999 = { ...adj.u999, "e:target": { r: 9 } };
    const g = graphFromAdjacency(adj);
    const t0 = Date.now();
    const res = findRoutes(g, "u0", "e:target");
    const ms = Date.now() - t0;
    expect(res.routes.length).toBeGreaterThan(0);
    expect(ms).toBeLessThan(200);
  });
});
