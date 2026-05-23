import { useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabase";

export function useAdminNotifications() {
  const channelRef = useRef(null);
  const [permission, setPermission] = useState(
    "Notification" in window ? Notification.permission : "denied"
  );

  const isAdmin = localStorage.getItem("role")?.toLowerCase() === "admin";
  const supported = "Notification" in window;

  function subscribeToRealtime() {
    if (channelRef.current) return;
    channelRef.current = supabase
      .channel("admin-request-notifications")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "requests" },
        (payload) => {
          const req = payload.new;
          if (req.Status !== "Pending") return;
          new Notification("Kërkesë e re!", {
            body: `Kërkesë #${req.RequestID} pret aprovimin tuaj.`,
            icon: "/vite.svg",
            tag: `request-${req.RequestID}`,
          });
        }
      )
      .subscribe();
  }

  // If permission was already granted (e.g. Chrome after first visit), subscribe immediately
  useEffect(() => {
    if (!isAdmin || !supported) return;
    if (Notification.permission === "granted") {
      subscribeToRealtime();
    }
    return () => {
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
    };
  }, []);

  // Called from a button click — required by Safari
  async function enableNotifications() {
    if (!supported) return;
    const result = await Notification.requestPermission();
    setPermission(result);
    if (result === "granted") subscribeToRealtime();
  }

  const showBanner = isAdmin && supported && permission !== "granted";

  return { permission, enableNotifications, showBanner };
}
