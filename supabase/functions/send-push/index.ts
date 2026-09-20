const ONESIGNAL_APP_ID = "b34d606a-3d69-4d5e-b3d2-69fcef255c89";
const ONESIGNAL_REST_API_KEY = Deno.env.get("ONESIGNAL_REST_API_KEY")!;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  try {
    const payload = await req.json().catch(() => ({
      title: "Kërkesë e re!",
      body: "Një kërkesë pret aprovimin tuaj.",
    }));

    console.log("[send-push] sending via OneSignal:", JSON.stringify(payload));

    const res = await fetch("https://onesignal.com/api/v1/notifications", {
      method: "POST",
      headers: {
        "Authorization": `Basic ${ONESIGNAL_REST_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        app_id: ONESIGNAL_APP_ID,
        included_segments: ["All"],
        headings: { en: payload.title || "Kërkesë e re!" },
        contents: { en: payload.body || "Një kërkesë pret aprovimin tuaj." },
        url: payload.url || "/requests",
      }),
    });

    const data = await res.json();
    console.log("[send-push] OneSignal response:", res.status, JSON.stringify(data));

    return new Response(JSON.stringify({ ok: res.ok, data }), {
      headers: { ...CORS, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("[send-push] error:", String(err));
    return new Response(JSON.stringify({ ok: false, error: String(err) }), {
      status: 500,
      headers: { ...CORS, "Content-Type": "application/json" },
    });
  }
});
