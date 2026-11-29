import { defineBoolean } from "firebase-functions/params";

/**
 * Feature flags as deploy-time params. They can be overridden per project in
 * functions/.env.<projectId>, so the code never changes for a toggle.
 */

/** The demo world (named database "demo") exists and Demo mode can be switched on. Off after teardown. */
export const DEMO_WORLD = defineBoolean("DEMO_WORLD", { default: true });

/** New accounts start in Demo mode. Turn this on for the judging window only. */
export const DEMO_DEFAULT_ON = defineBoolean("DEMO_DEFAULT_ON", { default: false });

/** App Check is enforced everywhere except the local emulator. */
export const ENFORCE_APP_CHECK = process.env.FUNCTIONS_EMULATOR !== "true";

/**
 * Callables are deployed "private" so Firebase never tries to grant allUsers the Cloud Run
 * invoker role (the Workspace org's domain-restricted sharing blocks that and fails the deploy).
 * The postdeploy hook (scripts/open-callables.mjs) then switches off Cloud Run's invoker IAM
 * check on callables only; each callable still authenticates the caller itself.
 */
export const CALLABLE_INVOKER = "private";
