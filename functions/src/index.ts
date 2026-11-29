import { initializeApp } from "firebase-admin/app";
import { setGlobalOptions } from "firebase-functions/options";

initializeApp();

setGlobalOptions({
  region: "us-central1",
  // Hackathon-scale cap. Raise when real traffic arrives.
  maxInstances: 10,
});

// Callables are versioned (V1). Breaking changes ship as V2 next to V1.
export { setWorldV1 } from "./api/setWorld.ts";
export { enterDemoV1 } from "./api/enterDemo.ts";
export { reachV1 } from "./api/reach.ts";
export { reachIdeasV1 } from "./api/reachIdeas.ts";

// Projections (server-only data derived from user writes). One trigger per world database.
export { adjOnNodeWriteDemo, adjOnNodeWriteReal } from "./triggers/adj.ts";

// Scheduled jobs.
export { dailyReminders } from "./scheduled/reminders.ts";

// G4: connections.
export { connectV1 } from "./api/connect.ts";
export { respondV1 } from "./api/respond.ts";
export { expandV1 } from "./api/expand.ts";
export { profileOnWriteDemo, profileOnWriteReal } from "./triggers/profile.ts";
export { profileV1 } from "./api/profile.ts";
export { findV1 } from "./api/find.ts";
export { qrConnectV1, qrV1 } from "./api/qr.ts";
export { crushV1 } from "./api/crush.ts";
export { pushOnNotificationDemo, pushOnNotificationReal, pushOnRequestDemo, pushOnRequestReal } from "./triggers/push.ts";
