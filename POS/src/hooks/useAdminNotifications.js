import { useState, useEffect } from "react";
import { supabase } from "../lib/supabase";

function detectEnv() {
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
  const isStandalone = window.navigator.standalone === true;
  const supported =
    "Notification" in window &&
    "serviceWorker" in navigator &&
    "PushManager" in window;
  return { isIOS, isStandalone, supported };
}

const VAPID_PUBLIC_KEY =
  "BIgflGjPtVo5ysbM83VtGI2vSQrvKwGz9RamyiF8FAkPA5QkpWfrNsC9xwjt0EP_eDl9PuUZYaXQVDTM8Mp3D4c";

function urlBase64ToUint8Array(b64) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const base64 = (b64 + pad).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

async function registerPush() {
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) return null;

  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission;

  const reg = await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;

  const existing = await reg.pushManager.getSubscription();
  if (existing) await existing.unsubscribe();

  const sub = await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
  });

  const subJson = sub.toJSON();
  const endpoint = subJson.endpoint;
  const keys = subJson.keys;

  if (!endpoint || !keys) {
    throw new Error(`Subscription e pavlefshme: endpoint=${endpoint}, keys=${JSON.stringify(keys)}`);
  }

  const { error } = await supabase
    .from("push_subscriptions")
    .upsert({ endpoint, keys }, { onConflict: "endpoint" });

  if (error) {
    throw new Error(`Ruajtja dështoi: ${error.message} (code: ${error.code})`);
  }

  return permission;
}

export function useAdminNotifications() {
  const isAdmin = localStorage.getItem("role")?.toLowerCase() === "admin";
  const { isIOS, isStandalone, supported } = detectEnv();

  const [permission, setPermission] = useState(
    "Notification" in window ? Notification.permission : "denied",
  );

  useEffect(() => {
    if (!isAdmin || !supported) return;
    if (Notification.permission === "granted") {
      registerPush().catch(() => {});
    }
  }, []);

  async function enableNotifications() {
    if (!("Notification" in window)) {
      alert("Njoftimet nuk mbështeten në këtë shfletues.");
      return;
    }
    if (!("PushManager" in window)) {
      alert("Push nuk mbështetet. Sigurohu që aplikacioni është hapur nga ikona e Home Screen (jo nga Safari).");
      return;
    }
    if (Notification.permission === "denied") {
      alert("Njoftimet janë bllokuar. Shko te: Cilësimet iPhone → [POS App] → Njoftimet → Lejo.");
      return;
    }
    try {
      const result = await registerPush();
      if (result === "granted") {
        setPermission("granted");
        alert("Njoftimet u aktivizuan me sukses!");
      } else {
        alert(`Rezultati: ${result}`);
      }
    } catch (err) {
      alert(`Gabim: ${err.message}`);
      console.error("Push registration failed:", err);
    }
  }

  // iOS Safari browser: push not supported, show "add to home screen" prompt
  const showIOSPrompt = isAdmin && isIOS && !isStandalone && !supported;
  // All other browsers where push is supported but not yet allowed
  const showBanner = isAdmin && supported && permission !== "granted";

  return { permission, enableNotifications, showBanner, showIOSPrompt };
}
