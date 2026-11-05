-- ============================================================
-- Block duplicate IMEIs in live stock (products table)
-- Run in Supabase SQL Editor
--
-- A trigger is used instead of a UNIQUE index because the table already
-- holds a few duplicate IMEIs (see the query at the bottom); a unique index
-- cannot be created until those are cleaned up. The trigger rejects any
-- NEW duplicate (insert, or an update that changes the IMEI) while leaving
-- existing rows editable.
-- ============================================================

CREATE INDEX IF NOT EXISTS products_imei_norm_idx
  ON products (upper(btrim("IMEI")))
  WHERE "IMEI" IS NOT NULL;

CREATE OR REPLACE FUNCTION prevent_duplicate_product_imei()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_imei TEXT := NULLIF(btrim(NEW."IMEI"), '');
BEGIN
  IF v_imei IS NULL THEN
    RETURN NEW;
  END IF;

  -- Updates that don't touch the IMEI (price, store transfer, ...) always pass
  IF TG_OP = 'UPDATE' AND NEW."IMEI" IS NOT DISTINCT FROM OLD."IMEI" THEN
    RETURN NEW;
  END IF;

  -- Serialize concurrent inserts of the same IMEI
  PERFORM pg_advisory_xact_lock(hashtext('products_imei:' || upper(v_imei)));

  IF EXISTS (
    SELECT 1 FROM products
    WHERE upper(btrim("IMEI")) = upper(v_imei)
      AND "ID" IS DISTINCT FROM NEW."ID"
  ) THEN
    RAISE EXCEPTION 'IMEI % ekziston tashmë në stok', v_imei
      USING ERRCODE = '23505';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS products_prevent_duplicate_imei ON products;
CREATE TRIGGER products_prevent_duplicate_imei
  BEFORE INSERT OR UPDATE OF "IMEI" ON products
  FOR EACH ROW EXECUTE FUNCTION prevent_duplicate_product_imei();

-- Existing duplicates (informational — clean these up when convenient):
-- SELECT upper(btrim("IMEI")) AS imei, count(*), array_agg("ID")
-- FROM products
-- WHERE NULLIF(btrim("IMEI"), '') IS NOT NULL
-- GROUP BY 1 HAVING count(*) > 1;
