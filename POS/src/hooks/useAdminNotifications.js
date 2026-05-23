import { useState, useEffect } from "react";

function detectEnv() {
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
  const isStandalone = window.navigator.standalone === true;
  return { isIOS, isStandalone };
}

export function useAdminNotifications() {
  const isAdmin = localStorage.getItem("role")?.toLowerCase() === "admin";
  const { isIOS, isStandalone } = detectEnv();

  const [subscribed, setSubscribed] = useState(false);

  useEffect(() => {
    if (!isAdmin) return;

    const check = async (OneSignal) => {
      const opted = OneSignal.User?.PushSubscription?.optedIn ?? false;
      setSubscribed(!!opted);
    };

    if (window.OneSignalDeferred) {
      window.OneSignalDeferred.push(async (OneSignal) => {
        await check(OneSignal);
        OneSignal.User?.PushSubscription?.addEventListener("change", () => check(OneSignal));
      });
    }
  }, [isAdmin]);

  async function enableNotifications() {
    const OneSignal = window.OneSignal;
    if (!OneSignal?.User?.PushSubscription) {
      alert("Njoftimet nuk janë gati, provo sërish pas disa sekondash.");
      return;
    }
    try {
      if (Notification.permission !== "granted") {
        await OneSignal.Notifications.requestPermission();
      }
      await OneSignal.User.PushSubscription.optIn();
      const opted = OneSignal.User?.PushSubscription?.optedIn ?? false;
      setSubscribed(!!opted);
      if (opted) {
        alert("Njoftimet u aktivizuan me sukses!");
      } else {
        alert("Leja nuk u dha. Kontrollo cilësimet e njoftimeve.");
      }
    } catch (err) {
      alert(`Gabim: ${err.message}`);
    }
  }

  const showIOSPrompt = isAdmin && isIOS && !isStandalone;
  const showBanner = isAdmin && !showIOSPrompt && !subscribed;
  const permission = subscribed ? "granted" : "default";

  return { permission, enableNotifications, showBanner, showIOSPrompt };
}
