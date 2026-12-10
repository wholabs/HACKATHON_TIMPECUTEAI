const firebaseConfigPromise = (async () => {
  const response = await fetch("/api/v1/push-subscriptions/config", {
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error("Konfigurasi Firebase Web FCM belum tersedia.");
  }

  const { config } = await response.json();
  importScripts(
    "https://www.gstatic.com/firebasejs/13.5.0/firebase-app-compat.js",
    "https://www.gstatic.com/firebasejs/13.5.0/firebase-messaging-compat.js",
  );
  firebase.initializeApp(config);
  const messaging = firebase.messaging();
  messaging.onBackgroundMessage((payload) => {
    const title = payload.data?.title || "Peringatan KENTONG";
    const url = payload.data?.url || "/notifications";
    return self.registration.showNotification(title, {
      body: payload.data?.body || "",
      data: { url },
      icon: "/icon.png",
    });
  });
  return messaging;
})();

self.addEventListener("install", (event) => {
  event.waitUntil(firebaseConfigPromise.then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const path = event.notification.data?.url;
  const target =
    typeof path === "string" && path.startsWith("/") && !path.startsWith("//")
      ? new URL(path, self.location.origin)
      : new URL("/notifications", self.location.origin);

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clients) => {
        const existing = clients.find(
          (client) => new URL(client.url).origin === self.location.origin,
        );
        if (existing) {
          return existing.navigate(target.href).then(() => existing.focus());
        }
        return self.clients.openWindow(target.href);
      }),
  );
});
