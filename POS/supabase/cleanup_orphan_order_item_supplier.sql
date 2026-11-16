-- Order items that still point at a supply that was deleted make
-- process_return fail ("products_SupplierID_fkey" foreign key violation) when
-- the order is returned. Unlink them. Safe to run more than once.
UPDATE order_item oi
SET    "SupplierID" = NULL
WHERE  "SupplierID" IS NOT NULL
  AND  NOT EXISTS (SELECT 1 FROM supply s WHERE s."ID" = oi."SupplierID");
