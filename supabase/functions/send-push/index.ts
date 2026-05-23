import { createClient } from "npm:@supabase/supabase-js@2";

const VAPID_PUBLIC_KEY = Deno.env.get("VAPID_PUBLIC_KEY")!;
const VAPID_PRIVATE_KEY = Deno.env.get("VAPID_PRIVATE_KEY")!;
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
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function fromB64url(s: string): Uint8Array {
  const pad = "=".repeat((4 - (s.length % 4)) % 4);
  const b64 = (s + pad).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

// ── VAPID JWT ─────────────────────────────────────────────────────────────────

async function vapidJwt(audience: string): Promise<string> {
  const pubBytes = fromB64url(VAPID_PUBLIC_KEY);
  const prvBytes = fromB64url(VAPID_PRIVATE_KEY);

  const jwk = {
    kty: "EC",
    crv: "P-256",
    d: b64url(prvBytes),
    x: b64url(pubBytes.slice(1, 33)),
    y: b64url(pubBytes.slice(33, 65)),
  };

  const key = await crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );

  const header = b64url(new TextEncoder().encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const payload = b64url(
    new TextEncoder().encode(
      JSON.stringify({ aud: audience, exp: Math.floor(Date.now() / 1000) + 43200, sub: CONTACT }),
    ),
  );

  const sigInput = `${header}.${payload}`;
  const sig = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    new TextEncoder().encode(sigInput),
  );

  return `${sigInput}.${b64url(sig)}`;
}

// ── RFC 8291 payload encryption ───────────────────────────────────────────────

async function encryptPayload(
  plaintext: string,
  p256dh: string,
  auth: string,
): Promise<{ ciphertext: Uint8Array; salt: Uint8Array; serverPublicKey: Uint8Array }> {
  const enc = new TextEncoder();

  // Receiver public key (from subscription)
  const receiverPubBytes = fromB64url(p256dh);
  const receiverKey = await crypto.subtle.importKey(
    "raw",
    receiverPubBytes,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    [],
  );

  // Auth secret
  const authBytes = fromB64url(auth);

  // Ephemeral sender key pair
  const senderKeyPair = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveBits"],
  );
  const senderPublicRaw = new Uint8Array(
    await crypto.subtle.exportKey("raw", senderKeyPair.publicKey),
  );

  // ECDH shared secret
  const sharedBits = await crypto.subtle.deriveBits(
    { name: "ECDH", public: receiverKey },
    senderKeyPair.privateKey,
    256,
  );

  // Salt (16 random bytes)
  const salt = crypto.getRandomValues(new Uint8Array(16));

  // HKDF auth
  const prk = await crypto.subtle.importKey("raw", new Uint8Array(sharedBits), "HKDF", false, ["deriveBits"]);

  // PRK_key = HKDF-Extract(auth, ecdh_secret) — label: "Content-Encoding: auth\0"
  const authInfo = enc.encode("Content-Encoding: auth\0");
  const prkKeyBits = await crypto.subtle.deriveBits(
    { name: "HKDF", hash: "SHA-256", salt: authBytes, info: authInfo },
    prk,
    256,
  );
  const prkKey = await crypto.subtle.importKey("raw", prkKeyBits, "HKDF", false, ["deriveBits"]);

  // keyInfo = "Content-Encoding: aesgcm\0" + context
  function context(label: string) {
    const l = enc.encode(label);
    const r = receiverPubBytes;
    const s = senderPublicRaw;
    const buf = new Uint8Array(l.length + 1 + 2 + r.length + 2 + s.length);
    let o = 0;
    buf.set(l, o); o += l.length;
    buf[o++] = 0;
    buf[o++] = 0; buf[o++] = r.length; buf.set(r, o); o += r.length;
    buf[o++] = 0; buf[o++] = s.length; buf.set(s, o);
    return buf;
  }

  const keyInfo = new Uint8Array([...enc.encode("Content-Encoding: aesgcm\0"), ...context("P-256")]);
  const nonceInfo = new Uint8Array([...enc.encode("Content-Encoding: nonce\0"), ...context("P-256")]);

  const keyBits = await crypto.subtle.deriveBits(
    { name: "HKDF", hash: "SHA-256", salt, info: keyInfo },
    prkKey,
    128,
  );
  const nonceBits = await crypto.subtle.deriveBits(
    { name: "HKDF", hash: "SHA-256", salt, info: nonceInfo },
    prkKey,
    96,
  );

  const aesKey = await crypto.subtle.importKey("raw", keyBits, "AES-GCM", false, ["encrypt"]);
  const nonce = new Uint8Array(nonceBits);

  // Pad plaintext: 2-byte big-endian pad length + pad bytes + plaintext
  const plaintextBytes = enc.encode(plaintext);
  const padded = new Uint8Array(2 + plaintextBytes.length);
  padded[0] = 0; padded[1] = 0;
  padded.set(plaintextBytes, 2);

  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, aesKey, padded),
  );

  return { ciphertext, salt, serverPublicKey: senderPublicRaw };
}

// ── send one push ─────────────────────────────────────────────────────────────

async function sendPush(
  endpoint: string,
  sub_keys: { p256dh: string; auth: string } | null,
  payload: { title: string; body: string; tag?: string },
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
    const { ciphertext, salt, serverPublicKey } = await encryptPayload(
      JSON.stringify(payload),
      sub_keys.p256dh,
      sub_keys.auth,
    );
    headers["Content-Type"] = "application/octet-stream";
    headers["Content-Encoding"] = "aesgcm";
    headers["Encryption"] = `salt=${b64url(salt)}`;
    headers["Crypto-Key"] = `dh=${b64url(serverPublicKey)};p256ecdsa=${VAPID_PUBLIC_KEY}`;
    headers["Content-Length"] = String(ciphertext.length);
    body = ciphertext;
  } else {
    headers["Content-Length"] = "0";
  }

  const res = await fetch(endpoint, { method: "POST", headers, body });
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

    const { data: subs, error } = await supabase
      .from("push_subscriptions")
      .select("endpoint, sub_keys");

    if (error) throw new Error(`DB error: ${error.message}`);
    if (!subs?.length) {
      return new Response(JSON.stringify({ ok: true, sent: 0, note: "no subscriptions" }), {
        headers: { ...CORS, "Content-Type": "application/json" },
      });
    }

    const dead: string[] = [];
    const results = await Promise.allSettled(
      subs.map(async ({ endpoint, sub_keys }) => {
        const status = await sendPush(endpoint, sub_keys, payload);
        if (status === 404 || status === 410) dead.push(endpoint);
        return { endpoint, status };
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
    console.error("[send-push] error:", err);
    return new Response(JSON.stringify({ ok: false, error: String(err) }), {
      status: 500,
      headers: { ...CORS, "Content-Type": "application/json" } },
    );
  }
});
