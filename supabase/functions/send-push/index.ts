import webpush from "npm:web-push";
import { createClient } from "npm:@supabase/supabase-js";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

webpush.setVapidDetails(
  "mailto:admin@posapp.local",
  Deno.env.get("VAPID_PUBLIC_KEY")!,
  Deno.env.get("VAPID_PRIVATE_KEY")!,
);

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  const { title, body, tag } = await req.json();

  const { data: subs } = await supabase.from("push_subscriptions").select("endpoint, keys");

  if (!subs?.length) {
    return new Response(JSON.stringify({ ok: true, sent: 0 }), {
      headers: { ...CORS, "Content-Type": "application/json" },
    });
  }

  const dead: string[] = [];

  await Promise.allSettled(
    subs.map(async (row) => {
      try {
        await webpush.sendNotification(
          { endpoint: row.endpoint, keys: row.keys },
          JSON.stringify({ title, body, tag }),
        );
      } catch (e: any) {
        if (e.statusCode === 404 || e.statusCode === 410) dead.push(row.endpoint);
      }
    }),
  );

  if (dead.length) {
    await supabase.from("push_subscriptions").delete().in("endpoint", dead);
  }

  return new Response(JSON.stringify({ ok: true, sent: subs.length - dead.length }), {
    headers: { ...CORS, "Content-Type": "application/json" },
  });
});
