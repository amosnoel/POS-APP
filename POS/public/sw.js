self.addEventListener("push", (event) => {
  const data = event.data?.json?.() ?? {};
  event.waitUntil(
    self.registration.showNotification(data.title || "Kërkesë e re!", {
      body: data.body || "Një kërkesë pret aprovimin tuaj.",
      icon: "/vite.svg",
      badge: "/vite.svg",
      tag: data.tag || "pos-request",
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(clients.openWindow("/requests"));
});
