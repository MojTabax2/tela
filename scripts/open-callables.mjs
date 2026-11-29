#!/usr/bin/env node
// Makes Tela's callable Cloud Functions reachable from browsers.
//
// Why: the Workspace org that owns the project enforces "domain restricted sharing",
// so Firebase can't grant `allUsers` the Cloud Run invoker role on deploy and every
// callable answers 403 before our code runs. Instead we switch off Cloud Run's
// invoker IAM check on callables only. Each callable still authenticates the caller
// itself (Firebase Auth + App Check), exactly as with a public invoker grant.
//
// Only functions labeled `deployment-callable=true` (set by the Firebase CLI) are
// touched. Event-triggered, scheduled and task-queue functions keep their IAM check,
// because without it anyone could send them forged events.
//
// Runs as the functions `postdeploy` hook (firebase.json). Needs gcloud signed in
// with access to the project. Usage: node scripts/open-callables.mjs [projectId]

import { execFileSync } from "node:child_process";

const project = process.argv[2] || process.env.GCLOUD_PROJECT;
if (!project) {
  console.error("open-callables: no project id (pass it as an argument or set GCLOUD_PROJECT).");
  process.exit(1);
}
if (project.startsWith("demo-")) {
  console.log(`open-callables: ${project} is an emulator project; nothing to do.`);
  process.exit(0);
}

function gcloud(args) {
  try {
    return execFileSync("gcloud", [...args, "--project", project, "--quiet"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      // gcloud is a .cmd/.ps1 shim on Windows, which needs a shell to resolve.
      shell: process.platform === "win32",
    });
  } catch (error) {
    const detail = String(error.stderr || error.message).trim();
    console.error(`open-callables: gcloud ${args.slice(0, 3).join(" ")} failed:\n${detail}`);
    console.error("Sign in with `gcloud auth login`, then run: node scripts/open-callables.mjs " + project);
    process.exit(1);
  }
}

const functions = JSON.parse(
  gcloud([
    "functions",
    "list",
    "--filter=labels.deployment-callable=true",
    "--format=json(name,serviceConfig.service)",
  ]),
);

if (functions.length === 0) {
  console.log("open-callables: no callable functions found.");
  process.exit(0);
}

for (const fn of functions) {
  const service = fn.serviceConfig?.service;
  const match = /locations\/([^/]+)\/services\/([^/]+)$/.exec(service ?? "");
  if (!match) {
    console.error(`open-callables: can't read the Cloud Run service of ${fn.name}`);
    process.exit(1);
  }
  const [, region, name] = match;
  gcloud(["run", "services", "update", name, "--region", region, "--no-invoker-iam-check"]);
  console.log(`open-callables: ${name} (${region}) is reachable; it still checks Auth and App Check itself.`);
}
