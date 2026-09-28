-- Keep the supply link on order items so a returned product goes back to
-- stock still tied to the supply it came from (process_return reads
-- SupplierID from the order item). Without it, deleting that supply left
-- the returned unit behind in stock.
--
-- Step 1 of 2: run this first in the Supabase SQL editor.
-- Step 2 is create_order_transaction_supplier_link.sql.

ALTER TABLE order_item ADD COLUMN IF NOT EXISTS "SupplierID" INT;

-- Backfill existing order items from the supply their IMEI came in on
-- (newest supply wins if an IMEI was supplied more than once).
UPDATE order_item oi
SET    "SupplierID" = sp."SupplierID"
FROM (
  SELECT DISTINCT ON ("IMEI") "IMEI", "SupplierID"
  FROM   supply_products
  WHERE  "IMEI" IS NOT NULL AND "SupplierID" IS NOT NULL
  ORDER  BY "IMEI", "ID" DESC
) sp
WHERE  oi."IMEI" = sp."IMEI" AND oi."SupplierID" IS NULL;

-- Re-link units that were already returned to stock without a supplier.
UPDATE products p
SET    "SupplierID" = sp."SupplierID"
FROM (
  SELECT DISTINCT ON ("IMEI") "IMEI", "SupplierID"
  FROM   supply_products
  WHERE  "IMEI" IS NOT NULL AND "SupplierID" IS NOT NULL
  ORDER  BY "IMEI", "ID" DESC
) sp
WHERE  p."IMEI" = sp."IMEI" AND p."SupplierID" IS NULL;
