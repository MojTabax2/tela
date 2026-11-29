import { readFileSync } from "node:fs";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, where } from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

// Both generated rules files come from one template (scripts/build-rules.mjs).
// Each is loaded in turn into the emulator's default database, which tests the
// rule logic for both worlds.
const repoRoot = new URL("../../../", import.meta.url);
const readRules = (file: string) => readFileSync(new URL(file, repoRoot), "utf8");

const cases = [
  { world: "real", file: "firestore.rules", other: "demo", noClaimAllowed: true },
  { world: "demo", file: "firestore.demo.rules", other: "real", noClaimAllowed: false },
] as const;

/** A profile that passes the gate (name, DOB, email, interesting fact). */
const profile = (name: string, extra: Record<string, unknown> = {}) => ({
  name,
  dob: "1990-01-01",
  email: `${name.toLowerCase()}@example.com`,
  fact: { text: "Climbed Kilimanjaro twice", visible: true },
  onboarded: true,
  ...extra,
});

/** A node that passes validNode(). */
const person = (name: string, extra: Record<string, unknown> = {}) => ({
  kind: "person",
  name,
  type: "friend",
  value: 6,
  traits: [],
  ...extra,
});

describe.each(cases)("$file ($world world)", ({ world, file, other, noClaimAllowed }) => {
  let env: RulesTestEnvironment;

  const as = (uid: string, claims: Record<string, unknown> = { world }) =>
    env.authenticatedContext(uid, claims).firestore();

  beforeAll(async () => {
    env = await initializeTestEnvironment({
      projectId: "demo-tela",
      firestore: { rules: readRules(file) },
    });
  });

  beforeEach(async () => {
    await env.clearFirestore();
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, "users/alice"), profile("Alice"));
      await setDoc(doc(db, "users/alice/nodes/n1"), person("Bob", { traits: [{ text: "private" }] }));
      await setDoc(doc(db, "edges/alice_bob"), { parties: ["alice", "bob"], status: "faint" });
      await setDoc(doc(db, "connectionRequests/r1"), { from: "alice", to: "bob", status: "pending" });
      await setDoc(doc(db, "entities/sergey-brin"), { name: "Sergey Brin" });
      await setDoc(doc(db, "adj/alice"), { out: {} });
    });
  });

  afterAll(async () => {
    await env.cleanup();
  });

  it("lets owners read and write their own subtree", async () => {
    const db = as("alice");
    await assertSucceeds(getDoc(doc(db, "users/alice")));
    await assertSucceeds(getDoc(doc(db, "users/alice/nodes/n1")));
    await assertSucceeds(setDoc(doc(db, "users/alice/nodes/n2"), person("Carol")));
    await assertSucceeds(setDoc(doc(db, "users/alice/news/x1"), { headline: "Hello" }));
    await assertSucceeds(getDoc(doc(db, "users/alice/news/x1")));
  });

  it("hides one user's data from another", async () => {
    const db = as("bob");
    await assertFails(getDoc(doc(db, "users/alice")));
    await assertFails(getDoc(doc(db, "users/alice/nodes/n1")));
    await assertFails(setDoc(doc(db, "users/alice/nodes/n9"), person("x")));
    await assertFails(getDoc(doc(db, "users/alice/news/x1")));
    await assertFails(setDoc(doc(db, "users/alice/news/x1"), { headline: "x" }));
  });

  it(`rejects sessions from the ${other} world`, async () => {
    const db = as("alice", { world: other });
    await assertFails(getDoc(doc(db, "users/alice")));
    await assertFails(setDoc(doc(db, "users/alice/nodes/n2"), person("x")));
  });

  it(`${noClaimAllowed ? "accepts" : "rejects"} sessions without a world claim`, async () => {
    const db = as("alice", {});
    const read = getDoc(doc(db, "users/alice"));
    await (noClaimAllowed ? assertSucceeds(read) : assertFails(read));
  });

  it("rejects signed-out access", async () => {
    const db = env.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(db, "users/alice")));
    await assertFails(getDoc(doc(db, "entities/sergey-brin")));
  });

  describe("profile gate", () => {
    it("saves a partial profile while onboarding", async () => {
      const db = as("carol");
      await assertSucceeds(setDoc(doc(db, "users/carol"), { name: "Carol" }));
      await assertSucceeds(setDoc(doc(db, "users/carol"), { name: "Carol", onboarded: false }, { merge: true }));
    });

    it("rejects onboarded=true unless all four fields are valid", async () => {
      const db = as("carol");
      const ref = doc(db, "users/carol");
      await assertFails(setDoc(ref, { name: "Carol", onboarded: true }));
      await assertFails(setDoc(ref, profile("Carol", { name: "" })));
      await assertFails(setDoc(ref, profile("Carol", { dob: "June 1, 1990" })));
      await assertFails(setDoc(ref, profile("Carol", { email: "carol@example" })));
      await assertFails(setDoc(ref, profile("Carol", { email: "carol @example.com" })));
      await assertFails(setDoc(ref, profile("Carol", { fact: { text: "hi" } })));
      await assertFails(setDoc(ref, profile("Carol", { fact: "Climbed Kilimanjaro" })));
      await assertFails(setDoc(ref, profile("Carol", { name: "x".repeat(81) })));
      await assertSucceeds(setDoc(ref, profile("Carol")));
    });

    it("keeps validating after onboarding", async () => {
      const db = as("alice");
      await assertSucceeds(setDoc(doc(db, "users/alice"), { name: "Alice L." }, { merge: true }));
      await assertFails(setDoc(doc(db, "users/alice"), { dob: "someday" }, { merge: true }));
    });

    it("only accepts emailVerified=true when the sign-in token backs it", async () => {
      const verified = { emailVerified: true };
      await assertFails(setDoc(doc(as("carol"), "users/carol"), profile("Carol", verified)));
      await assertFails(
        setDoc(
          doc(as("carol", { world, email: "someone@else.com", email_verified: true }), "users/carol"),
          profile("Carol", verified),
        ),
      );
      await assertFails(
        setDoc(
          doc(as("carol", { world, email: "carol@example.com", email_verified: false }), "users/carol"),
          profile("Carol", verified),
        ),
      );
      await assertSucceeds(
        setDoc(
          doc(as("carol", { world, email: "Carol@Example.com", email_verified: true }), "users/carol"),
          profile("Carol", verified),
        ),
      );
    });

    it("lets owners delete their profile", async () => {
      await assertSucceeds(deleteDoc(doc(as("alice"), "users/alice")));
    });
  });

  describe("map nodes", () => {
    it("are refused before onboarding and allowed after", async () => {
      const db = as("carol");
      const node = doc(db, "users/carol/nodes/c1");
      await assertFails(setDoc(node, person("Dean")));
      await assertSucceeds(setDoc(doc(db, "users/carol"), { name: "Carol" }));
      await assertFails(setDoc(node, person("Dean")));
      await assertSucceeds(setDoc(doc(db, "users/carol"), profile("Carol")));
      await assertSucceeds(setDoc(node, person("Dean")));
      await assertSucceeds(getDoc(node));
    });

    it("can't be written through the generic owner rule", async () => {
      // Not onboarded: a deeper path under nodes is refused too.
      await assertFails(setDoc(doc(as("carol"), "users/carol/nodes/c1/history/h1"), { x: 1 }));
    });

    it("must be valid", async () => {
      const db = as("alice");
      const ref = doc(db, "users/alice/nodes/n3");
      await assertFails(setDoc(ref, person("Dean", { value: 11 })));
      await assertFails(setDoc(ref, person("Dean", { value: 0 })));
      await assertFails(setDoc(ref, person("Dean", { value: "9" })));
      await assertFails(setDoc(ref, person("Dean", { kind: "x" })));
      await assertFails(setDoc(ref, person("")));
      await assertFails(setDoc(ref, person("x".repeat(121))));
      await assertFails(setDoc(ref, person("Dean", { traits: "hates spiders" })));
      await assertFails(setDoc(ref, person("Dean", { gravity: 11 })));
      await assertFails(setDoc(ref, person("Dean", { gravity: "high" })));
      await assertSucceeds(setDoc(ref, person("Dean", { gravity: 7.5 })));
      await assertFails(setDoc(ref, person("Dean", { traits: Array.from({ length: 51 }, (_, i) => ({ text: `t${i}` })) })));
      await assertSucceeds(setDoc(ref, person("Dean", { value: 0.5 })));
      await assertSucceeds(setDoc(ref, { kind: "place", name: "Acme", type: "work", value: 7 }));
    });

    it("keeps the closeness cap server-only", async () => {
      const ref = doc(as("alice"), "users/alice/nodes/capped");
      // Clients can't set a cap, or lift or raise one Functions set.
      await assertFails(setDoc(ref, person("Dean", { cap: 9 })));
      await env.withSecurityRulesDisabled(async (ctx) => {
        await setDoc(doc(ctx.firestore(), "users/alice/nodes/capped"), person("Dean", { value: 7, cap: 7 }));
      });
      await assertFails(setDoc(ref, person("Dean", { value: 8, cap: 7 })));
      await assertFails(setDoc(ref, person("Dean", { value: 6 })));
      await assertFails(setDoc(ref, person("Dean", { value: 6, cap: 10 })));
      await assertSucceeds(setDoc(ref, person("Dean", { value: 6, cap: 7 })));
      // Crush state too: only Functions write it.
      await assertFails(setDoc(doc(as("alice"), "users/alice/nodes/crushy"), person("Dean", { crush: "secret" })));
      await assertFails(setDoc(ref, person("Dean", { value: 6, cap: 7, crush: "mutual" })));
    });

    it("keeps the partner bond (the filled heart) server-only", async () => {
      await assertFails(setDoc(doc(as("alice"), "users/alice/nodes/love"), person("Dean", { type: "partner", bond: "partner" })));
      await env.withSecurityRulesDisabled(async (ctx) => {
        await setDoc(doc(ctx.firestore(), "users/alice/nodes/love"), person("Dean", { type: "partner", bond: "partner" }));
      });
      const ref = doc(as("alice"), "users/alice/nodes/love");
      // Editing the star keeps the bond as is; dropping or changing it is refused.
      await assertSucceeds(setDoc(ref, person("Dean", { type: "partner", value: 9, bond: "partner" })));
      await assertFails(setDoc(ref, person("Dean", { type: "partner", value: 9 })));
    });

    it("can be deleted by an onboarded owner", async () => {
      await assertSucceeds(deleteDoc(doc(as("alice"), "users/alice/nodes/n1")));
      await assertFails(deleteDoc(doc(as("bob"), "users/alice/nodes/n1")));
    });
  });

  it("lets only the two parties read an edge, and nobody write one", async () => {
    await assertSucceeds(getDoc(doc(as("alice"), "edges/alice_bob")));
    await assertSucceeds(getDoc(doc(as("bob"), "edges/alice_bob")));
    await assertFails(getDoc(doc(as("carol"), "edges/alice_bob")));
    await assertFails(setDoc(doc(as("alice"), "edges/alice_bob"), { status: "confirmed" }));
  });

  it("lets only sender and recipient read a request", async () => {
    await assertSucceeds(getDoc(doc(as("alice"), "connectionRequests/r1")));
    await assertSucceeds(getDoc(doc(as("bob"), "connectionRequests/r1")));
    await assertFails(getDoc(doc(as("carol"), "connectionRequests/r1")));
    await assertFails(setDoc(doc(as("bob"), "connectionRequests/r1"), { status: "accepted" }));
    // The Inbox query: only your own requests.
    await assertSucceeds(getDocs(query(collection(as("bob"), "connectionRequests"), where("to", "==", "bob"), where("status", "==", "pending"))));
    await assertFails(getDocs(query(collection(as("carol"), "connectionRequests"), where("to", "==", "bob"))));
  });

  it("makes public entities readable but not writable", async () => {
    await assertSucceeds(getDoc(doc(as("alice"), "entities/sergey-brin")));
    await assertFails(setDoc(doc(as("alice"), "entities/sergey-brin"), { name: "x" }));
  });

  it("lets anyone in the world read public life events, but nobody write them", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "lifeEvents/pub"), { uid: "bob", headline: "Opened a bakery", public: true });
      await setDoc(doc(ctx.firestore(), "lifeEvents/priv"), { uid: "bob", headline: "Private", public: false });
      await setDoc(doc(ctx.firestore(), "lifeEvents/bob_p1"), { uid: "bob", headline: "Just got engaged", public: false, audience: ["alice"] });
    });
    // Your own news reaches your confirmed connections only, and only through a query they can prove.
    await assertSucceeds(getDoc(doc(as("alice"), "lifeEvents/bob_p1")));
    await assertFails(getDoc(doc(as("carol"), "lifeEvents/bob_p1")));
    await assertSucceeds(getDocs(query(collection(as("alice"), "lifeEvents"), where("audience", "array-contains", "alice"))));
    await assertFails(getDocs(query(collection(as("carol"), "lifeEvents"), where("uid", "==", "bob"))));
    await assertSucceeds(getDoc(doc(as("alice"), "lifeEvents/pub")));
    await assertFails(getDoc(doc(as("alice"), "lifeEvents/priv")));
    await assertFails(setDoc(doc(as("alice"), "lifeEvents/new"), { uid: "alice", headline: "x", public: true }));
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), "lifeEvents/pub")));
  });

  it("keeps server-only collections closed", async () => {
    await assertFails(getDoc(doc(as("alice"), "adj/alice")));
    await assertFails(setDoc(doc(as("alice"), "adj/alice"), { out: {} }));
    for (const path of ["idx/h1", "shadowIdx/h1", "_server/pepper", "qr/t1", "crushes/alice"]) await assertFails(getDoc(doc(as("alice"), path)));
  });
});
