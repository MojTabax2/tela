import { readFileSync } from "node:fs";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc } from "firebase/firestore";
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
      await setDoc(doc(db, "users/alice"), { name: "Alice" });
      await setDoc(doc(db, "users/alice/nodes/n1"), { name: "Bob", traits: ["private"] });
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
    await assertSucceeds(setDoc(doc(db, "users/alice/nodes/n2"), { name: "Carol" }));
  });

  it("hides one user's data from another", async () => {
    const db = as("bob");
    await assertFails(getDoc(doc(db, "users/alice")));
    await assertFails(getDoc(doc(db, "users/alice/nodes/n1")));
    await assertFails(setDoc(doc(db, "users/alice/nodes/n9"), { name: "x" }));
  });

  it(`rejects sessions from the ${other} world`, async () => {
    const db = as("alice", { world: other });
    await assertFails(getDoc(doc(db, "users/alice")));
    await assertFails(setDoc(doc(db, "users/alice/nodes/n2"), { name: "x" }));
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
  });

  it("makes public entities readable but not writable", async () => {
    await assertSucceeds(getDoc(doc(as("alice"), "entities/sergey-brin")));
    await assertFails(setDoc(doc(as("alice"), "entities/sergey-brin"), { name: "x" }));
  });

  it("keeps server-only collections closed", async () => {
    await assertFails(getDoc(doc(as("alice"), "adj/alice")));
    await assertFails(setDoc(doc(as("alice"), "adj/alice"), { out: {} }));
  });
});
