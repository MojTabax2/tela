import { describe, expect, it } from "vitest";
import { adjChange, adjEntry, adjKey } from "./adj.ts";

const dean = { kind: "person", name: "Dean", type: "coworker", value: 4.5 };

describe("adjKey", () => {
  it("keys by linked user only once the link is faint or confirmed", () => {
    expect(adjKey("n1", { linkedUid: "u9", linkStatus: "confirmed" })).toBe("u:u9");
    expect(adjKey("n1", { linkedUid: "u9", linkStatus: "faint" })).toBe("u:u9");
    expect(adjKey("n1", { linkedUid: "u9", linkStatus: "suggested" })).toBe("n:n1");
  });

  it("falls back to the public entity, then the node", () => {
    expect(adjKey("n1", { publicEntityId: "sergey-brin" })).toBe("e:sergey-brin");
    expect(adjKey("n1", {})).toBe("n:n1");
    expect(adjKey("n1", null)).toBe("n:n1");
    expect(adjKey("n1", { linkedUid: "" , linkStatus: "confirmed" })).toBe("n:n1");
  });
});

describe("adjEntry", () => {
  it("projects value, kind, type and faintness", () => {
    expect(adjEntry(dean)).toEqual({ r: 4.5, kind: "person", type: "coworker", faint: false });
    expect(adjEntry({ ...dean, linkedUid: "u9", linkStatus: "faint" })?.faint).toBe(true);
    expect(adjEntry({ kind: "place", name: "Acme", type: "work", value: 7 })).toEqual({ r: 7, kind: "place", type: "work", faint: false });
  });

  it("returns null for invalid nodes", () => {
    expect(adjEntry({ ...dean, value: 11 })).toBeNull();
    expect(adjEntry({ name: "x" })).toBeNull();
    expect(adjEntry(undefined)).toBeNull();
  });
});

describe("adjChange", () => {
  it("sets on create and removes on delete", () => {
    expect(adjChange("n1", undefined, dean)).toEqual({ set: { key: "n:n1", entry: adjEntry(dean) } });
    expect(adjChange("n1", dean, undefined)).toEqual({ remove: "n:n1" });
  });

  it("moves the entry when the key changes (node linked to a Tela user)", () => {
    const linked = { ...dean, linkedUid: "u9", linkStatus: "confirmed" };
    expect(adjChange("n1", dean, linked)).toEqual({ set: { key: "u:u9", entry: adjEntry(linked) }, remove: "n:n1" });
  });

  it("updates in place when the key is unchanged, and is idempotent", () => {
    const after = { ...dean, value: 6 };
    const once = adjChange("n1", dean, after);
    expect(once).toEqual({ set: { key: "n:n1", entry: { r: 6, kind: "person", type: "coworker", faint: false } } });
    expect(adjChange("n1", dean, after)).toEqual(once);
  });

  it("removes the old entry when a write makes the node invalid", () => {
    expect(adjChange("n1", dean, { ...dean, value: 99 })).toEqual({ remove: "n:n1" });
    expect(adjChange("n1", undefined, { name: "x" })).toEqual({});
  });
});
