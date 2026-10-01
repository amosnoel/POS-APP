-- Scope online orders to a store (and so to a business). Website orders only
-- carry a free-text StoreName, which the app matches to the business's stores;
-- orders recorded inside the POS store the real StoreID directly.
ALTER TABLE online_orders ADD COLUMN IF NOT EXISTS "StoreID" INT REFERENCES stores("StoreID") ON DELETE SET NULL;

-- Backfill POS-recorded orders from the order they're linked to
UPDATE online_orders o
SET "StoreID" = ord."StoreID"
FROM orders ord
WHERE o."OrderID" = ord."ID" AND o."StoreID" IS NULL;
