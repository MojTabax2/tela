import { describe, expect, it } from "vitest";
import {
  DATABASE_ID,
  SetWorldV1Request,
  applyValueDelta,
  assertModelAllowed,
  hasWorldClaim,
  isValidValue,
  normalizeValue,
  valuePrior,
  worldFromClaims,
} from "./index.ts";

describe("worlds", () => {
  it("maps worlds to database ids", () => {
    expect(DATABASE_ID.real).toBe("(default)");
    expect(DATABASE_ID.demo).toBe("demo");
  });

  it("defaults to real when the claim is missing or invalid", () => {
    expect(worldFromClaims(undefined)).toBe("real");
    expect(worldFromClaims({})).toBe("real");
    expect(worldFromClaims({ world: "staging" })).toBe("real");
    expect(worldFromClaims({ world: "demo" })).toBe("demo");
  });

  it("knows whether a session has been initialized", () => {
    expect(hasWorldClaim({})).toBe(false);
    expect(hasWorldClaim({ world: "real" })).toBe(true);
  });

  it("validates setWorld requests", () => {
    expect(SetWorldV1Request.parse({ world: "demo" })).toEqual({ world: "demo" });
    expect(SetWorldV1Request.parse({})).toEqual({});
    expect(() => SetWorldV1Request.parse({ world: "prod" })).toThrow();
  });
});

describe("values", () => {
  it("snaps to the 0.5 grid and clamps", () => {
    expect(normalizeValue(7.26)).toBe(7.5);
    expect(normalizeValue(7.24)).toBe(7);
    expect(normalizeValue(12)).toBe(10);
    expect(normalizeValue(0)).toBe(0.5);
    expect(normalizeValue(0.4, 1)).toBe(1);
  });

  it("validates values", () => {
    expect(isValidValue(0.5)).toBe(true);
    expect(isValidValue(9.5)).toBe(true);
    expect(isValidValue(9.25)).toBe(false);
    expect(isValidValue(11)).toBe(false);
  });

  it("uses connection-type priors", () => {
    expect(valuePrior("partner")).toBe(9.5);
    expect(valuePrior("family", "parent")).toBe(9);
    expect(valuePrior("family")).toBe(8);
    expect(valuePrior("linkedin")).toBe(0.5);
  });

  it("bounds AI deltas to ±3 and keeps manual values ≥ 1", () => {
    expect(applyValueDelta(6, 2)).toBe(8);
    expect(applyValueDelta(6, 9)).toBe(9);
    expect(applyValueDelta(2.5, -3)).toBe(1);
  });
});

describe("AI tiers", () => {
  it("never allows T2 data near a model", () => {
    expect(() => assertModelAllowed("T2")).toThrow();
    expect(() => assertModelAllowed("T1")).not.toThrow();
  });
});
