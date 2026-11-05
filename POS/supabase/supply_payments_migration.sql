-- ============================================================
-- Supplier payment history
-- Run in Supabase SQL Editor
-- ============================================================

CREATE TABLE IF NOT EXISTS supply_payments (
  "PaymentID"    SERIAL PRIMARY KEY,
  "SupplyID"     INT REFERENCES supply("ID") ON DELETE CASCADE,
  "SupplierRefID" INT REFERENCES suppliers("SupplierID") ON DELETE SET NULL,
  "SupplierName" VARCHAR(255),
  "StoreID"      INT REFERENCES stores("StoreID") ON DELETE SET NULL,
  "UserID"       INT REFERENCES users("ID") ON DELETE SET NULL,
  "Amount"       NUMERIC NOT NULL,
  "Currency"     VARCHAR(10),
  "PaidAt"       TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE supply_payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "allow_all" ON supply_payments FOR ALL USING (true) WITH CHECK (true);

-- Replace the old 3-arg function so the new one is not ambiguous
DROP FUNCTION IF EXISTS pay_supply_amount(INT, INT, NUMERIC);

CREATE OR REPLACE FUNCTION pay_supply_amount(
  p_supplier_id INT,      -- supply.ID
  p_store_id    INT,
  p_amount      NUMERIC,
  p_user_id     INT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
AS $$
DECLARE
  v_supply RECORD;
  v_store  RECORD;
  v_new_due NUMERIC;
BEGIN
  SELECT "AmountPaid", "AmountDue", "SupplyCurrency", "SupplierRefID", "SupplierName"
  INTO   v_supply
  FROM   supply
  WHERE  "ID" = p_supplier_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('error', 'Supplier not found');
  END IF;

  v_new_due := v_supply."AmountDue" - p_amount;
  IF v_new_due < 0 THEN
    RETURN jsonb_build_object('error', 'Amount paid exceeds amount due');
  END IF;

  SELECT "Balance", "ALL_Balance"
  INTO   v_store
  FROM   stores
  WHERE  "StoreID" = p_store_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('error', 'Store not found');
  END IF;

  IF v_supply."SupplyCurrency" = 'ALL' THEN
    IF v_store."ALL_Balance" < p_amount THEN
      RETURN jsonb_build_object('error', 'Insufficient ALL_Balance');
    END IF;
    UPDATE stores SET "ALL_Balance" = "ALL_Balance" - p_amount WHERE "StoreID" = p_store_id;

  ELSIF v_supply."SupplyCurrency" = 'EUR' THEN
    IF v_store."Balance" < p_amount THEN
      RETURN jsonb_build_object('error', 'Insufficient Balance');
    END IF;
    UPDATE stores SET "Balance" = "Balance" - p_amount WHERE "StoreID" = p_store_id;

  ELSE
    RETURN jsonb_build_object('error', 'Unsupported currency: ' || v_supply."SupplyCurrency");
  END IF;

  UPDATE supply
  SET    "AmountPaid" = "AmountPaid" + p_amount,
         "AmountDue"  = v_new_due,
         "SupplyStat" = CASE WHEN v_new_due = 0 THEN 'Paid' ELSE "SupplyStat" END
  WHERE  "ID" = p_supplier_id;

  INSERT INTO supply_payments ("SupplyID","SupplierRefID","SupplierName","StoreID","UserID","Amount","Currency")
  VALUES (p_supplier_id, v_supply."SupplierRefID", v_supply."SupplierName", p_store_id, p_user_id, p_amount, v_supply."SupplyCurrency");

  RETURN jsonb_build_object('message', 'Payment and store balance updated successfully');
END;
$$;
