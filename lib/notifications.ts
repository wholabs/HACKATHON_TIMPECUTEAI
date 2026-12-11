import { randomUUID } from "node:crypto";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getMessaging } from "firebase-admin/messaging";
import { getPrisma } from "@/lib/prisma";

function getFirebaseMessaging() {
  const projectId = process.env.FCM_PROJECT_ID;
  const clientEmail = process.env.FCM_CLIENT_EMAIL;
  const privateKey = process.env.FCM_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (!projectId || !clientEmail || !privateKey) {
    throw new Error(
      "FCM_PROJECT_ID, FCM_CLIENT_EMAIL, dan FCM_PRIVATE_KEY harus dikonfigurasi.",
    );
  }

  const existing = getApps().find(
    (candidate) => candidate.name === "kentong-fcm",
  );
  const app =
    existing ??
    initializeApp(
      {
        credential: cert({ projectId, clientEmail, privateKey }),
        projectId,
      },
      "kentong-fcm",
    );
  return getMessaging(app);
}


export function getFirebaseWebConfig() {
  const config = {
    apiKey: process.env.FCM_WEB_API_KEY,
    authDomain: process.env.FCM_WEB_AUTH_DOMAIN,
    projectId: process.env.FCM_PROJECT_ID,
    messagingSenderId: process.env.FCM_MESSAGING_SENDER_ID,
    appId: process.env.FCM_WEB_APP_ID,
  };
  const vapidKey = process.env.FCM_WEB_VAPID_KEY;
  if (Object.values(config).some((value) => !value) || !vapidKey) {
    return null;
  }
  return { config, vapidKey };
}

function errorCodeFrom(error: unknown) {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string"
  ) {
    return error.code;
  }
  return "FCM_SEND_FAILED";
}

const invalidTokenErrors = new Set([
  "messaging/invalid-registration-token",
  "messaging/registration-token-not-registered",
]);

export async function dispatchPendingNotifications(limit = 10) {
  const messaging = getFirebaseMessaging();
  const prisma = getPrisma();
  const owner = randomUUID();
  const leaseExpiresAt = new Date(Date.now() + 5 * 60 * 1000);
  const acquired = await prisma.$executeRaw`
    INSERT INTO "NotificationSyncLock" ("id", "owner", "expiresAt")
    VALUES (1, ${owner}, ${leaseExpiresAt})
    ON CONFLICT ("id") DO UPDATE
      SET "owner" = EXCLUDED."owner", "expiresAt" = EXCLUDED."expiresAt"
      WHERE "NotificationSyncLock"."expiresAt" <= CURRENT_TIMESTAMP
  `;
  if (acquired === 0) return { status: "already-running" as const };

  try {
    const pending = await prisma.notification.findMany({
      where: {
        status: "PENDING",
        OR: [{ nextAttemptAt: null }, { nextAttemptAt: { lte: new Date() } }],
      },
      include: { user: { include: { pushSubscriptions: true } } },
      orderBy: { createdAt: "asc" },
      take: Math.min(10, Math.max(1, limit)),
    });
    let sent = 0;
    let failed = 0;
    let retried = 0;

    for (const notification of pending) {
      if (notification.user.pushSubscriptions.length === 0) {
        await prisma.notification.updateMany({
          where: { id: notification.id, status: "PENDING" },
          data: { status: "SENT", sentAt: new Date(), nextAttemptAt: null },
        });
        sent += 1;
        continue;
      }

      const results = await Promise.allSettled(
        notification.user.pushSubscriptions.map((subscription) =>
          messaging.send({
            token: subscription.token,
            data: {
              title: notification.title,
              body: notification.body.slice(0, 300),
              url: notification.alertId
                ? `/alerts/${notification.alertId}`
                : "/notifications",
            },
            ...(subscription.platform === "WEB"
              ? {}
              : {
                  notification: {
                    title: notification.title,
                    body: notification.body.slice(0, 300),
                  },
                }),
          }),
        ),
      );
      let delivered = false;
      let deliveryError: string | null = null;
      for (let index = 0; index < results.length; index += 1) {
        const result = results[index];
        if (result.status === "fulfilled") {
          delivered = true;
          continue;
        }

        const errorCode = errorCodeFrom(result.reason);
        if (invalidTokenErrors.has(errorCode)) {
          await prisma.pushSubscription.deleteMany({
            where: {
              id: notification.user.pushSubscriptions[index].id,
            },
          });
        }
        deliveryError = errorCode;
      }

      const attempts = notification.deliveryAttempts + 1;
      const permanentlyFailed = !delivered && attempts >= 5;
      const retryDelayMs = Math.min(60 * 60 * 1000, 60 * 1000 * 2 ** attempts);
      await prisma.notification.updateMany({
        where: { id: notification.id, status: "PENDING" },
        data: {
          status: delivered ? "SENT" : permanentlyFailed ? "FAILED" : "PENDING",
          deliveryAttempts: attempts,
          deliveryError: delivered ? null : deliveryError,
          nextAttemptAt:
            delivered || permanentlyFailed
              ? null
              : new Date(Date.now() + retryDelayMs),
          sentAt: delivered ? new Date() : null,
        },
      });
      if (delivered) sent += 1;
      else if (permanentlyFailed) failed += 1;
      else retried += 1;
    }

    return {
      status: "complete" as const,
      processed: pending.length,
      sent,
      failed,
      retried,
    };
  } finally {
    await prisma.$executeRaw`
      UPDATE "NotificationSyncLock"
      SET "owner" = NULL, "expiresAt" = CURRENT_TIMESTAMP
      WHERE "id" = 1 AND "owner" = ${owner}
    `;
  }
}
