-- ============================================================
-- Online order emails: when staff ACCEPT or REJECT a website order in
-- the POS, the database tells the website to email the customer.
--
-- Run this in the Supabase SQL Editor AFTER online_orders_migration.sql.
-- Before running: replace the two placeholders below.
--   <SITE_URL>        e.g. https://3vfejzoshop.com   (no trailing slash)
--   <WEBHOOK_SECRET>  the same value as EMAIL_WEBHOOK_SECRET in the website's
--                     Vercel environment variables (openssl rand -hex 24)
-- ============================================================

-- Track whether the status email went out (the website fills these in)
ALTER TABLE online_orders ADD COLUMN IF NOT EXISTS "StatusEmailAt"    TIMESTAMPTZ;
ALTER TABLE online_orders ADD COLUMN IF NOT EXISTS "StatusEmailError" TEXT;

CREATE EXTENSION IF NOT EXISTS pg_net;

CREATE OR REPLACE FUNCTION notify_online_order_status()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  -- Never let a mail problem block or roll back the staff's accept/reject.
  BEGIN
    PERFORM net.http_post(
      url     := '<SITE_URL>/api/online-order/status-email',
      headers := jsonb_build_object(
        'Content-Type',     'application/json',
        'x-webhook-secret', '<WEBHOOK_SECRET>'
      ),
      body    := jsonb_build_object('id', NEW."ID")
    );
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'notify_online_order_status failed: %', SQLERRM;
  END;
  RETURN NEW;
END;
$$;

-- Fires only when a pending order is decided and the customer left an email.
-- Orders staff create inside the POS are inserted already "accepted", so they never email.
DROP TRIGGER IF EXISTS trg_notify_online_order_status ON online_orders;
CREATE TRIGGER trg_notify_online_order_status
AFTER UPDATE OF "Status" ON online_orders
FOR EACH ROW
WHEN (OLD."Status" = 'pending'
      AND NEW."Status" IN ('accepted', 'rejected')
      AND NEW."Email" IS NOT NULL)
EXECUTE FUNCTION notify_online_order_status();
