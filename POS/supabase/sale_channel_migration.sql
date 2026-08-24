-- ============================================================
-- Order sale channel (Store vs Online) migration
-- Run in Supabase SQL Editor
-- ============================================================

ALTER TABLE orders ADD COLUMN IF NOT EXISTS "SaleChannel" VARCHAR(10) NOT NULL DEFAULT 'store';
ALTER TABLE orders ADD CONSTRAINT orders_salechannel_check CHECK ("SaleChannel" IN ('store', 'online'));

-- Then re-run rpc_functions.sql (create_order_transaction) to pick up the new p_sale_channel param.
