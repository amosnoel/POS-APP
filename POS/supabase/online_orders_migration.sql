-- ============================================================
-- Online orders migration — orders submitted from the public
-- website (3vfejzoshop.com) land here for staff to review and
-- accept/reject, instead of touching live inventory directly.
-- Run this in the Supabase SQL Editor (Project → SQL Editor)
-- ============================================================

CREATE TABLE IF NOT EXISTS online_orders (
  "ID"           SERIAL PRIMARY KEY,
  "CustomerName" TEXT NOT NULL,
  "Phone"        TEXT,
  "Email"        TEXT,
  "Items"        JSONB NOT NULL,               -- [{name, quality, memory, color, accessories:[{name,price}], price, currency, quantity}]
  "Total"        NUMERIC(12, 2),
  "Currency"     VARCHAR(10) DEFAULT 'ALL',
  "StoreName"    TEXT,                         -- store the customer picked on the site (free text; matched to a real store on accept)
  "Status"       VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK ("Status" IN ('pending', 'accepted', 'rejected')),
  "Notes"        TEXT,
  "CreatedAt"    TIMESTAMPTZ DEFAULT NOW(),
  "AcceptedBy"   INT REFERENCES users("ID") ON DELETE SET NULL,
  "AcceptedAt"   TIMESTAMPTZ,
  "OrderID"      INT REFERENCES orders("ID") ON DELETE SET NULL   -- the real POS order created once accepted, if any
);

-- Same "allow all" policy as the rest of this schema — the website only
-- ever inserts using this key from its own server (never in browser JS),
-- so this doesn't add any new public exposure beyond what already exists.
ALTER TABLE online_orders ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "allow_all" ON online_orders;
CREATE POLICY "allow_all" ON online_orders FOR ALL USING (true) WITH CHECK (true);

-- ------------------------------------------------------------------
-- Push the admin the moment a new online order comes in, via the
-- existing send-push Edge Function / OneSignal setup.
-- pg_net's functions live in the "net" schema (its own, regardless of
-- WITH SCHEMA) — Supabase projects normally have it pre-installed there.
-- ------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS pg_net;

CREATE OR REPLACE FUNCTION notify_online_order()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  PERFORM net.http_post(
    url     := 'https://cjovtefsydgyheomdsqr.supabase.co/functions/v1/send-push',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNqb3Z0ZWZzeWRneWhlb21kc3FyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzkwMDM4ODYsImV4cCI6MjA5NDU3OTg4Nn0.goL1TWxV7aQ7Ky5bSH5Ea_oGy1qVB-tD42GURQ_TpWA',
      'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNqb3Z0ZWZzeWRneWhlb21kc3FyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzkwMDM4ODYsImV4cCI6MjA5NDU3OTg4Nn0.goL1TWxV7aQ7Ky5bSH5Ea_oGy1qVB-tD42GURQ_TpWA'
    ),
    body    := jsonb_build_object(
      'title', 'Porosi e re online!',
      'body',  NEW."CustomerName" || ' — ' || COALESCE(NEW."Total"::text, '0') || ' ' || COALESCE(NEW."Currency", ''),
      'url',   '/online-orders'
    )
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_online_order ON online_orders;
CREATE TRIGGER trg_notify_online_order
AFTER INSERT ON online_orders
FOR EACH ROW EXECUTE FUNCTION notify_online_order();
