import { describe, expect, it } from "vitest";
import { factsOf, inviteChannels, isPostLive, matchVerdict, normEmail, normName, NodeTrait, postAgeDays } from "./index.ts";

describe("normalization", () => {
  it("treats Gmail dots and +tags as the same address", () => {
    expect(normEmail("Ada.Rivera+tela@GMail.com")).toBe("adarivera@gmail.com");
    expect(normEmail("ada.rivera@northwind.example")).toBe("ada.rivera@northwind.example");
    expect(normEmail("nope")).toBeNull();
  });
  it("sorts name tokens and drops accents; needs two tokens", () => {
    expect(normName("José", "Álvarez")).toBe(normName("alvarez", "jose"));
    expect(normName("Ada")).toBeNull();
  });
  it("derives every fact once", () => {
    const f = factsOf({ firstName: "Ada", lastName: "Rivera", dob: "1994-05-12", emails: ["ada@x.example", "ADA@x.example"], phones: ["(415) 555-0103"], socials: [{ platform: "Instagram", handle: "@Ada.Draws" }] });
    expect(f.map((x) => x.key).sort()).toEqual(["dob:1994-05-12", "email:ada@x.example", "name:ada rivera", "phone:+14155550103", "social:instagram:ada.draws"]);
  });
});

describe("matchVerdict", () => {
  const me = factsOf({ firstName: "Ada", lastName: "Rivera", dob: "1994-05-12", emails: ["ada@x.example"], phones: ["4155550103"] });
  it("matches on 4 shared facts", () => {
    expect(matchVerdict(me, me).match).toBe(true);
  });
  it("needs 2 mutual connections with only 3 facts", () => {
    const three = factsOf({ firstName: "Ada", lastName: "Rivera", emails: ["ada@x.example"], phones: ["4155550103"] });
    expect(matchVerdict(three, me).match).toBe(false);
    expect(matchVerdict(three, me, 2).match).toBe(true);
  });
  it("vetoes on a different birthday", () => {
    const other = factsOf({ firstName: "Ada", lastName: "Rivera", dob: "1990-01-01", emails: ["ada@x.example"], phones: ["4155550103"] });
    expect(matchVerdict(other, me)).toMatchObject({ match: false, veto: true });
  });
});

describe("posts and traits", () => {
  it("a post lives for 14 days", () => {
    const today = new Date(2026, 10, 29);
    expect(postAgeDays({ date: "2026-11-29" }, today)).toBe(0);
    expect(isPostLive({ date: "2026-11-16" }, today)).toBe(true);
    expect(isPostLive({ date: "2026-11-15" }, today)).toBe(false);
  });
  it("trims old traits over 100 characters instead of rejecting them", () => {
    expect(NodeTrait.parse({ text: "x".repeat(150) }).text).toHaveLength(100);
  });
});

describe("inviteChannels", () => {
  it("prefills email, SMS and WhatsApp; socials open a page", () => {
    const ch = inviteChannels({ name: "Anita", from: "Sam", url: "https://tela.example", emails: ["anita@x.example"], phones: ["+14155550101"], socials: [{ platform: "LinkedIn", handle: "anita-furber" }, { platform: "Other", handle: "x" }] });
    expect(ch.map((c) => c.kind)).toEqual(["email", "sms", "whatsapp", "social"]);
    expect(ch[0]!.href).toMatch(/^mailto:anita@x\.example\?subject=Sam%20invited%20you%20to%20Tela&body=Hey%20Anita/);
    expect(ch[2]!.href).toMatch(/^https:\/\/wa\.me\/14155550101\?text=/);
    expect(ch[3]).toMatchObject({ href: "https://www.linkedin.com/in/anita-furber", prefilled: false });
  });
});
