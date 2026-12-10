"use client";

import { getApps, initializeApp } from "@firebase/app";
import {
  deleteToken,
  getMessaging,
  getToken,
  isSupported,
  onMessage,
  type MessagePayload,
} from "@firebase/messaging";

type FirebaseWebConfig = {
  apiKey: string;
  authDomain: string;
  projectId: string;
  messagingSenderId: string;
  appId: string;
};

type PushConfigResponse = {
  config: FirebaseWebConfig;
  vapidKey: string;
};

let configPromise: Promise<PushConfigResponse> | undefined;

async function getWebPushConfig() {
  if (!configPromise) {
    configPromise = fetch("/api/v1/push-subscriptions/config", {
      credentials: "same-origin",
      cache: "no-store",
    })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error("Konfigurasi Firebase Web FCM belum tersedia.");
        }
        return (await response.json()) as PushConfigResponse;
      })
      .catch((error: unknown) => {
        configPromise = undefined;
        throw error;
      });
  }
  return configPromise;
}

async function getMessagingClient() {
  if (!(await isSupported())) {
    throw new Error("Browser ini belum mendukung Firebase Cloud Messaging.");
  }
  const { config } = await getWebPushConfig();
  const app =
    getApps().find((candidate) => candidate.name === "kentong-web") ??
    initializeApp(config, "kentong-web");
  return getMessaging(app);
}

export async function enableWebPushNotifications() {
  if (!window.isSecureContext || !("serviceWorker" in navigator)) {
    throw new Error("Notifikasi web memerlukan HTTPS dan service worker.");
  }

  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new Error("Izin notifikasi browser belum diberikan.");
  }

  const [{ vapidKey }, messaging] = await Promise.all([
    getWebPushConfig(),
    getMessagingClient(),
  ]);
  const registration = await navigator.serviceWorker.register(
    "/firebase-messaging-sw.js",
  );
  const token = await getToken(messaging, {
    vapidKey,
    serviceWorkerRegistration: registration,
  });
  if (!token) {
    throw new Error("Firebase tidak mengembalikan token perangkat.");
  }

  const response = await fetch("/api/v1/push-subscriptions", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, platform: "WEB" }),
  });
  if (!response.ok) {
    throw new Error("Token perangkat tidak dapat didaftarkan ke KENTONG.");
  }
}

export async function disableWebPushNotifications() {
  const [{ vapidKey }, messaging] = await Promise.all([
    getWebPushConfig(),
    getMessagingClient(),
  ]);
  const registration = await navigator.serviceWorker.getRegistration(
    "/firebase-messaging-sw.js",
  );
  if (!registration) return;
  const token = await getToken(messaging, {
    vapidKey,
    serviceWorkerRegistration: registration,
  });
  if (!token) return;
  const response = await fetch("/api/v1/push-subscriptions", {
    method: "DELETE",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token }),
  });
  if (!response.ok) {
    throw new Error("Token perangkat tidak dapat dihapus dari KENTONG.");
  }
  await deleteToken(messaging);
}

export async function listenForForegroundMessages(
  callback: (payload: MessagePayload) => void,
) {
  return onMessage(await getMessagingClient(), callback);
}
