// Generates one Firestore rules file per world from a single template, so the
// real and demo databases can never drift apart.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const template = readFileSync(resolve(root, "rules/firestore.template.rules"), "utf8");

const worlds = [
  {
    world: "real",
    database: "(default)",
    out: "firestore.rules",
    // No claim yet (first sign-in) counts as real.
    inWorld: "request.auth.token.get('world', 'real') == 'real'",
  },
  {
    world: "demo",
    database: "demo",
    out: "firestore.demo.rules",
    inWorld: "request.auth.token.get('world', '') == 'demo'",
  },
];

for (const w of worlds) {
  const rules = template
    .replaceAll("__WORLD__", w.world)
    .replaceAll("__DATABASE__", w.database)
    .replaceAll("__IN_WORLD__", w.inWorld);
  if (rules.includes("__")) throw new Error(`Unreplaced placeholder in ${w.out}`);
  writeFileSync(resolve(root, w.out), rules);
  console.log(`wrote ${w.out} (${w.world})`);
}
