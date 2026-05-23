import { createClient } from "npm:@supabase/supabase-js@2";

// VAPID_PUBLIC_KEY: base64url, 65-byte uncompressed P-256 point
// VAPID_PRIVATE_KEY: standard base64, PKCS#8 DER of P-256 private key
const VAPID_PUBLIC_KEY = Deno.env.get("VAPID_PUBLIC_KEY")!.trim();
const VAPID_PRIVATE_KEY_B64 = Deno.env.get("VAPID_PRIVATE_KEY")!.trim();
const CONTACT = "mailto:admin@posapp.local";

console.log("[send-push] boot, pubkey prefix:", VAPID_PUBLIC_KEY.slice(0, 10));

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

// ── helpers ───────────────────────────────────────────────────────────────────

function b64url(data: ArrayBuffer | Uint8Array): string {
  const bytes = data instanceof ArrayBuffer ? new Uint8Array(data) : data;
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64url(s: string): Uint8Array {
  const pad = "=".repeat((4 - (s.length % 4)) % 4);
  return Uint8Array.from(
    atob(s.replace(/-/g, "+").replace(/_/g, "/") + pad),
    (c) => c.charCodeAt(0),
  );
}

function fromB64(s: string): Uint8Array {
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}

// ── DER → IEEE P1363 signature conversion ────────────────────────────────────

function derToP1363(der: Uint8Array): Uint8Array {
  let pos = 1;
  if (der[pos] & 0x80) pos += der[pos] & 0x7f;
  pos += 1; // skip length byte(s)
  pos += 1; // skip 0x02 (r tag)
  const rLen = der[pos++];
  const r = der.slice(pos, pos + rLen); pos += rLen;
  pos += 1; // skip 0x02 (s tag)
  const sLen = der[pos++];
  const s = der.slice(pos, pos + sLen);

  const out = new Uint8Array(64);
  out.set(r.slice(-32), 32 - Math.min(r.length, 32));
  out.set(s.slice(-32), 64 - Math.min(s.length, 32));
  return out;
}

// ── VAPID JWT — PKCS#8 import, no JWK construction ───────────────────────────

let _signingKey: CryptoKey | null = null;

async function getSigningKey(): Promise<CryptoKey> {
  if (_signingKey) return _signingKey;
  const pkcs8 = fromB64(VAPID_PRIVATE_KEY_B64);
  _signingKey = await crypto.subtle.importKey(
    "pkcs8",
    pkcs8,
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  return _signingKey;
}

async function vapidJwt(audience: string): Promise<string> {
  const key = await getSigningKey();
  const enc = new TextEncoder();

  const header = b64url(enc.encode(JSON.stringify({ alg: "ES256", typ: "JWT" })));
  const payload = b64url(enc.encode(JSON.stringify({
    aud: audience,
    exp: Math.floor(Date.now() / 1000) + 43200,
    sub: CONTACT,
  })));

  const sigInput = `${header}.${payload}`;
  const sigBuf = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    enc.encode(sigInput),
  );
  const sig = new Uint8Array(sigBuf);
  console.log("[send-push] sig length:", sig.length, "first bytes:", sig[0], sig[1]);

  // JWT requires IEEE P1363 (r||s, 64 bytes). If Deno returns DER, convert.
  const finalSig = sig.length === 64 ? sig : derToP1363(sig);
  const jwt = `${sigInput}.${b64url(finalSig)}`;
  console.log("[send-push] JWT:", jwt);
  return jwt;
}

// ── aes128gcm payload encryption (RFC 8291) ───────────────────────────────────

async function encryptPayload(
  plaintext: string,
  p256dh: string,
  auth: string,
): Promise<Uint8Array> {
  const enc = new TextEncoder();
  const receiverPubRaw = fromB64url(p256dh);
  const authSecret = fromB64url(auth);

  const receiverKey = await crypto.subtle.importKey(
    "raw", receiverPubRaw, { name: "ECDH", namedCurve: "P-256" }, false, [],
  );

  const senderPair = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"],
  );
  const senderPubRaw = new Uint8Array(
    await crypto.subtle.exportKey("raw", senderPair.publicKey),
  );

  const ecdhBits = await crypto.subtle.deriveBits(
    { name: "ECDH", public: receiverKey }, senderPair.privateKey, 256,
  );

  const salt = crypto.getRandomValues(new Uint8Array(16));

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

  const plaintextBytes = enc.encode(plaintext);
  const padded = new Uint8Array(plaintextBytes.length + 1);
  padded.set(plaintextBytes);
  padded[plaintextBytes.length] = 0x02;

  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, cek, padded),
  );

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
    console.log("[send-push] Apple response:", res.status, text);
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
