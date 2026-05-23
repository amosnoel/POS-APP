import { createClient } from "npm:@supabase/supabase-js@2";

const VAPID_PUBLIC_KEY = Deno.env.get("VAPID_PUBLIC_KEY")!.trim()
  .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const VAPID_PRIVATE_KEY = Deno.env.get("VAPID_PRIVATE_KEY")!.trim()
  .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const CONTACT = "mailto:admin@posapp.local";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

// ── base64url helpers ─────────────────────────────────────────────────────────

function b64url(data: ArrayBuffer | Uint8Array): string {
  const bytes = data instanceof ArrayBuffer ? new Uint8Array(data) : data;
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64url(s: string): Uint8Array {
  const pad = "=".repeat((4 - (s.length % 4)) % 4);
  return Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + pad), (c) => c.charCodeAt(0));
}

// ── VAPID JWT (manual crypto.subtle — works in Deno) ─────────────────────────

async function vapidJwt(audience: string): Promise<string> {
  const pubBytes = fromB64url(VAPID_PUBLIC_KEY);
  const prvBytes = fromB64url(VAPID_PRIVATE_KEY);

  const key = await crypto.subtle.importKey(
    "jwk",
    {
      kty: "EC", crv: "P-256",
      d: b64url(prvBytes),
      x: b64url(pubBytes.slice(1, 33)),
      y: b64url(pubBytes.slice(33, 65)),
    },
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );

  const enc = new TextEncoder();
  const header = b64url(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const payload = b64url(enc.encode(JSON.stringify({
    aud: audience,
    exp: Math.floor(Date.now() / 1000) + 43200,
    sub: CONTACT,
  })));

  const sigInput = `${header}.${payload}`;
  const sig = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    enc.encode(sigInput),
  );

  return `${sigInput}.${b64url(sig)}`;
}

// ── aes128gcm payload encryption (RFC 8291) ───────────────────────────────────

async function encryptPayload(
  plaintext: string,
  p256dh: string,
  auth: string,
): Promise<Uint8Array> {
  const enc = new TextEncoder();
  const receiverPubRaw = fromB64url(p256dh); // 65 bytes
  const authSecret = fromB64url(auth);        // 16 bytes

  const receiverKey = await crypto.subtle.importKey(
    "raw", receiverPubRaw, { name: "ECDH", namedCurve: "P-256" }, false, [],
  );

  const senderPair = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"],
  );
  const senderPubRaw = new Uint8Array(
    await crypto.subtle.exportKey("raw", senderPair.publicKey),
  ); // 65 bytes

  const ecdhBits = await crypto.subtle.deriveBits(
    { name: "ECDH", public: receiverKey }, senderPair.privateKey, 256,
  );

  const salt = crypto.getRandomValues(new Uint8Array(16));

  // PRK_combine = HKDF(salt=authSecret, IKM=ecdhSecret, info=authInfo, len=32)
  const ecdhKey = await crypto.subtle.importKey("raw", ecdhBits, "HKDF", false, ["deriveBits"]);
  const authInfo = new Uint8Array([
    ...enc.encode("WebPush: info\0"),
    ...receiverPubRaw,
    ...senderPubRaw,
  ]);
  const ikmBits = await crypto.subtle.deriveBits(
    { name: "HKDF", hash: "SHA-256", salt: authSecret, info: authInfo },
    ecdhKey, 256,
  );

  // CEK + nonce = HKDF(salt=salt, IKM=ikm, info=..., len=...)
  const ikmKey = await crypto.subtle.importKey("raw", ikmBits, "HKDF", false, ["deriveBits"]);
  const cekBits = await crypto.subtle.deriveBits(
    { name: "HKDF", hash: "SHA-256", salt, info: enc.encode("Content-Encoding: aes128gcm\0") },
    ikmKey, 128,
  );
  const nonceBits = await crypto.subtle.deriveBits(
    { name: "HKDF", hash: "SHA-256", salt, info: enc.encode("Content-Encoding: nonce\0") },
    ikmKey, 96,
  );

  const cek = await crypto.subtle.importKey("raw", cekBits, "AES-GCM", false, ["encrypt"]);
  const nonce = new Uint8Array(nonceBits);

  // Append 0x02 delimiter (single-record message)
  const plaintextBytes = enc.encode(plaintext);
  const padded = new Uint8Array(plaintextBytes.length + 1);
  padded.set(plaintextBytes);
  padded[plaintextBytes.length] = 0x02;

  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, cek, padded),
  );

  // aes128gcm record: salt(16) | rs(4) | idlen(1) | keyid(65) | ciphertext
  const rs = 4096;
  const out = new Uint8Array(16 + 4 + 1 + senderPubRaw.length + ciphertext.length);
  let o = 0;
  out.set(salt, o); o += 16;
  out[o++] = (rs >>> 24) & 0xff;
  out[o++] = (rs >>> 16) & 0xff;
  out[o++] = (rs >>> 8) & 0xff;
  out[o++] = rs & 0xff;
  out[o++] = senderPubRaw.length;
  out.set(senderPubRaw, o); o += senderPubRaw.length;
  out.set(ciphertext, o);

  return out;
}

// ── send one push ─────────────────────────────────────────────────────────────

async function sendPush(
  endpoint: string,
  sub_keys: { p256dh: string; auth: string } | null,
  payload: object,
): Promise<number> {
  const url = new URL(endpoint);
  const audience = `${url.protocol}//${url.host}`;
  const jwt = await vapidJwt(audience);

  const headers: Record<string, string> = {
    Authorization: `vapid t=${jwt},k=${VAPID_PUBLIC_KEY}`,
    TTL: "86400",
  };

  let body: BodyInit | undefined;

  if (sub_keys?.p256dh && sub_keys?.auth) {
    const encrypted = await encryptPayload(JSON.stringify(payload), sub_keys.p256dh, sub_keys.auth);
    headers["Content-Type"] = "application/octet-stream";
    headers["Content-Encoding"] = "aes128gcm";
    headers["Content-Length"] = String(encrypted.length);
    body = encrypted;
  } else {
    headers["Content-Length"] = "0";
  }

  const res = await fetch(endpoint, { method: "POST", headers, body });
  if (res.status !== 201) {
    const text = await res.text().catch(() => "");
    console.error("[send-push] Apple response:", res.status, text);
  }
  return res.status;
}

// ── handler ───────────────────────────────────────────────────────────────────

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
    console.log("[send-push] subscriptions:", subs?.length ?? 0);

    if (!subs?.length) {
      return new Response(
        JSON.stringify({ ok: true, sent: 0, note: "no subscriptions" }),
        { headers: { ...CORS, "Content-Type": "application/json" } },
      );
    }

    const dead: string[] = [];
    const results = await Promise.allSettled(
      subs.map(async ({ endpoint, sub_keys }) => {
        const status = await sendPush(endpoint, sub_keys, payload);
        console.log("[send-push] →", endpoint.slice(-20), "status:", status);
        if (status === 404 || status === 410) dead.push(endpoint);
        return { endpoint: endpoint.slice(-20), status };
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
    console.error("[send-push] error:", String(err));
    return new Response(JSON.stringify({ ok: false, error: String(err) }), {
      status: 500,
      headers: { ...CORS, "Content-Type": "application/json" },
    });
  }
});
