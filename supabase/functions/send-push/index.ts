import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

function toUrlSafeBase64(key: string): string {
  return key.trim().replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

webpush.setVapidDetails(
  "mailto:admin@posapp.local",
  toUrlSafeBase64(Deno.env.get("VAPID_PUBLIC_KEY")!),
  toUrlSafeBase64(Deno.env.get("VAPID_PRIVATE_KEY")!),
);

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

    console.log("[send-push] payload:", JSON.stringify(payload));

    const { data: subs, error } = await supabase
      .from("push_subscriptions")
      .select("endpoint, sub_keys");

    if (error) throw new Error(`DB error: ${error.message}`);

    console.log("[send-push] subscriptions found:", subs?.length ?? 0);

    if (!subs?.length) {
      return new Response(
        JSON.stringify({ ok: true, sent: 0, note: "no subscriptions" }),
        { headers: { ...CORS, "Content-Type": "application/json" } },
      );
    }

    const dead: string[] = [];
    const results = await Promise.allSettled(
      subs.map(async ({ endpoint, sub_keys }) => {
        const subscription = {
          endpoint,
          keys: sub_keys ?? {},
        };
        try {
          const result = await webpush.sendNotification(
            subscription,
            JSON.stringify(payload),
          );
          console.log("[send-push] sent to", endpoint.slice(-30), "status:", result.statusCode);
          return { endpoint: endpoint.slice(-30), status: result.statusCode };
        } catch (err: any) {
          console.error("[send-push] failed for", endpoint.slice(-30), "status:", err.statusCode, err.body);
          if (err.statusCode === 404 || err.statusCode === 410) {
            dead.push(endpoint);
          }
          return { endpoint: endpoint.slice(-30), status: err.statusCode, error: err.body };
        }
      }),
    );

    if (dead.length) {
      await supabase.from("push_subscriptions").delete().in("endpoint", dead);
    }

    const summary = results.map((r) =>
      r.status === "fulfilled" ? r.value : { error: String(r.reason) }
    );

    return new Response(
      JSON.stringify({ ok: true, sent: subs.length - dead.length, results: summary }),
      { headers: { ...CORS, "Content-Type": "application/json" } },
    );
  } catch (err) {
    console.error("[send-push] top-level error:", String(err));
    return new Response(JSON.stringify({ ok: false, error: String(err) }), {
      status: 500,
      headers: { ...CORS, "Content-Type": "application/json" },
    });
  }
});
