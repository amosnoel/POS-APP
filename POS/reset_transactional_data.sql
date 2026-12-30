-- ============================================================
-- RESET SCRIPT — wipes all transactional/business data
-- Run this in the Supabase SQL Editor (Project → SQL Editor)
--
-- KEEPS:  suppliers, phone_models, accessory_models, stores,
--         users, businesses, chains
-- WIPES:  everything else (orders, sales history, inventory,
--         supply records, returns, expenses, bonuses,
--         customers, requests, audit log, client_service,
--         repair "service" records)
--
-- ⚠️  Irreversible. Export/backup first if you might need this
--     data later (Supabase Dashboard → Database → Backups, or
--     Table Editor → export CSV per table).
-- ============================================================

BEGIN;

TRUNCATE TABLE
  order_item,
  orders,
  returns,
  bonuses,
  requests,
  supply_products,
  supplier_advances,
  supply,
  products,
  sales_turns,
  customers,
  audit_log,
  client_service,
  service,
  expenses
RESTART IDENTITY CASCADE;

-- Optional: stores keep their row, but Balance/ALL_Balance are running
-- totals built from the sales history you just wiped, so they'll be
-- stale/wrong until reset. Uncomment to zero them out too:
-- UPDATE stores SET "Balance" = 0, "ALL_Balance" = 0;

COMMIT;
