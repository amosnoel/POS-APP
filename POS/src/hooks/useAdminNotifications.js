import { useState, useEffect } from "react";

function detectEnv() {
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
  const isStandalone = window.navigator.standalone === true;
  return { isIOS, isStandalone };
}

export function useAdminNotifications() {
  const isAdmin = localStorage.getItem("role")?.toLowerCase() === "admin";
  const { isIOS, isStandalone } = detectEnv();

  const [permission, setPermission] = useState(
    "Notification" in window ? Notification.permission : "denied",
  );

  useEffect(() => {
    if (!isAdmin) return;
    const sync = () => {
      if ("Notification" in window) setPermission(Notification.permission);
    };
    if (window.OneSignalDeferred) {
      window.OneSignalDeferred.push((OneSignal) => {
        sync();
        OneSignal.Notifications.addEventListener("permissionChange", sync);
      });
    }
  }, [isAdmin]);

  async function enableNotifications() {
    if (!window.OneSignalDeferred) {
      alert("Njoftimet nuk janë gati, provo sërish.");
      return;
    }
    window.OneSignalDeferred.push(async (OneSignal) => {
      try {
        await OneSignal.Notifications.requestPermission();
        if ("Notification" in window) setPermission(Notification.permission);
        if (Notification.permission === "granted") {
          alert("Njoftimet u aktivizuan me sukses!");
        }
      } catch (err) {
        alert(`Gabim: ${err.message}`);
      }
    });
  }

  const showIOSPrompt = isAdmin && isIOS && !isStandalone;
  const showBanner = isAdmin && !showIOSPrompt && permission !== "granted";

  return { permission, enableNotifications, showBanner, showIOSPrompt };
}
