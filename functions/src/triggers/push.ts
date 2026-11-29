import { onDocumentCreated } from "firebase-functions/v2/firestore";
import { CONNECTION_LABELS, DATABASE_ID, type ConnectionType, type World } from "@tela/core";
import { DEMO_WORLD } from "../config.ts";
import { sendPush } from "../lib/push.ts";
import { dbFor } from "../lib/world.ts";

/** Notifications (birthday reminders, very big news, a mutual crush) and connection requests reach your phone or desktop. */
const notifPath = "users/{uid}/notifications/{id}";
const reqPath = "connectionRequests/{id}";

function onNotification(world: World) {
  return onDocumentCreated({ document: notifPath, database: DATABASE_ID[world] }, async (event) => {
    if (world === "demo" && !DEMO_WORLD.value()) return;
    const d = event.data?.data();
    if (!d || event.params.uid.startsWith("demo-")) return;
    const nodeId = typeof d.nodeId === "string" ? d.nodeId : undefined;
    await sendPush(dbFor(world), event.params.uid, {
      title: String(d.title ?? "Tela"),
      ...(typeof d.body === "string" ? { body: d.body } : {}),
      path: nodeId ? `/?node=${encodeURIComponent(nodeId)}` : "/",
    });
  });
}

function onRequest(world: World) {
  return onDocumentCreated({ document: reqPath, database: DATABASE_ID[world] }, async (event) => {
    if (world === "demo" && !DEMO_WORLD.value()) return;
    const d = event.data?.data();
    if (!d || d.status !== "pending" || typeof d.to !== "string" || d.to.startsWith("demo-")) return;
    const as = CONNECTION_LABELS[d.connectionType as ConnectionType]?.toLowerCase() ?? "a connection";
    await sendPush(dbFor(world), d.to, { title: `${String(d.fromName ?? "Someone")} has you on their map`, body: `As ${as}. Open your Inbox to connect.`, path: "/inbox" });
  });
}

export const pushOnNotificationReal = onNotification("real");
export const pushOnNotificationDemo = onNotification("demo");
export const pushOnRequestReal = onRequest("real");
export const pushOnRequestDemo = onRequest("demo");
