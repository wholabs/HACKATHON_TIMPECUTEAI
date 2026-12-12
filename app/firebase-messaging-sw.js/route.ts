import { connection } from "next/server";
import { getFirebaseWebConfig } from "@/lib/notifications";

export async function GET() {
  await connection();
  const firebase = getFirebaseWebConfig();
  if (!firebase) {
    return new Response("Konfigurasi Firebase Web FCM belum lengkap.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  const config = JSON.stringify(firebase.config).replace(/</g, "\\u003c");
  const source = `
importScripts("https://www.gstatic.com/firebasejs/11.6.0/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/11.6.0/firebase-messaging-compat.js");
firebase.initializeApp(${config});
const messaging = firebase.messaging();
messaging.onBackgroundMessage((payload) => {
  const title = payload.data?.title || payload.notification?.title || "KENTONG";
  const body = payload.data?.body || payload.notification?.body || "";
  const url = payload.data?.url || "/notifikasi";
  self.registration.showNotification(title, { body, data: { url } });
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/", self.location.origin);
  if (target.origin !== self.location.origin) return;
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
    for (const client of clients) {
      if ("focus" in client) {
        client.navigate(target.href);
        return client.focus();
      }
    }
    return self.clients.openWindow(target.href);
  }));
});
`;

  return new Response(source, {
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "application/javascript; charset=utf-8",
      "Service-Worker-Allowed": "/",
    },
  });
}
