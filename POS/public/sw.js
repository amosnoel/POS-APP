self.addEventListener("push", (event) => {
  const data = event.data?.json() ?? {};
  event.waitUntil(
    self.registration.showNotification(data.title || "Njoftim i ri", {
      body: data.body || "",
      icon: "/vite.svg",
      badge: "/vite.svg",
      tag: data.tag || "pos-notification",
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(clients.openWindow("/requests"));
});
