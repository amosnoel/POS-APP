-- ============================================================
-- Supplier advances (paradhënie): money given to a supplier before
-- any goods arrive. Run in Supabase SQL Editor (safe to re-run).
--
-- Giving an advance takes the cash out of the paying store at once.
-- Using it on a supply only lowers that supply's debt: no cash moves again.
-- What is left of an advance is never stored, it is always
--   Amount - SUM(supplier_advance_uses.Amount)
-- so deleting a supply (its uses cascade) gives the credit back by itself.
-- ============================================================

CREATE TABLE IF NOT EXISTS supplier_advances (
  "AdvanceID"     SERIAL PRIMARY KEY,
  "SupplierRefID" INT REFERENCES suppliers("SupplierID") ON DELETE SET NULL,
  "SupplierName"  VARCHAR(255),
  "StoreID"       INT REFERENCES stores("StoreID") ON DELETE SET NULL,  -- store whose cash paid it
  "UserID"        INT REFERENCES users("ID") ON DELETE SET NULL,
  "Amount"        NUMERIC(12, 2) NOT NULL CHECK ("Amount" > 0),
  "Currency"      VARCHAR(10) NOT NULL CHECK ("Currency" IN ('EUR', 'ALL')),
  "Note"          TEXT,
  "CreatedAt"     TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS supplier_advance_uses (
  "UseID"     SERIAL PRIMARY KEY,
  "AdvanceID" INT NOT NULL REFERENCES supplier_advances("AdvanceID"),
  "SupplyID"  INT NOT NULL REFERENCES supply("ID") ON DELETE CASCADE,
  "UserID"    INT REFERENCES users("ID") ON DELETE SET NULL,
  "Amount"    NUMERIC(12, 2) NOT NULL CHECK ("Amount" > 0),
  "UsedAt"    TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS supplier_advances_supplier_idx    ON supplier_advances ("SupplierRefID");
CREATE INDEX IF NOT EXISTS supplier_advance_uses_advance_idx ON supplier_advance_uses ("AdvanceID");
CREATE INDEX IF NOT EXISTS supplier_advance_uses_supply_idx  ON supplier_advance_uses ("SupplyID");

ALTER TABLE supplier_advances     ENABLE ROW LEVEL SECURITY;
ALTER TABLE supplier_advance_uses ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "allow_all" ON supplier_advances;
DROP POLICY IF EXISTS "allow_all" ON supplier_advance_uses;
CREATE POLICY "allow_all" ON supplier_advances     FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "allow_all" ON supplier_advance_uses FOR ALL USING (true) WITH CHECK (true);

-- Give a supplier money up front. Like supply payments, there is no balance
-- check: the store balance may go negative.
CREATE OR REPLACE FUNCTION give_supplier_advance(
  p_supplier_id INT,      -- suppliers.SupplierID
  p_store_id    INT,
  p_amount      NUMERIC,
  p_currency    TEXT,
  p_user_id     INT  DEFAULT NULL,
  p_note        TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
AS $$
DECLARE
  v_name   TEXT;
  v_amount NUMERIC := ROUND(p_amount, 2);
  v_id     INT;
BEGIN
  IF v_amount IS NULL OR v_amount <= 0 THEN
    RETURN jsonb_build_object('error', 'Amount must be greater than zero');
  END IF;
  IF p_currency IS NULL OR p_currency NOT IN ('EUR', 'ALL') THEN
    RETURN jsonb_build_object('error', 'Unsupported currency');
  END IF;

  SELECT "Name" INTO v_name FROM suppliers WHERE "SupplierID" = p_supplier_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('error', 'Supplier not found');
  END IF;

  UPDATE stores
  SET    "Balance"     = "Balance"     - CASE WHEN p_currency = 'EUR' THEN v_amount ELSE 0 END,
         "ALL_Balance" = "ALL_Balance" - CASE WHEN p_currency = 'ALL' THEN v_amount ELSE 0 END
  WHERE  "StoreID" = p_store_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('error', 'Store not found');
  END IF;

  INSERT INTO supplier_advances ("SupplierRefID","SupplierName","StoreID","UserID","Amount","Currency","Note")
  VALUES (p_supplier_id, v_name, p_store_id, p_user_id, v_amount, p_currency, NULLIF(TRIM(p_note), ''))
  RETURNING "AdvanceID" INTO v_id;

  RETURN jsonb_build_object('advance_id', v_id);
END;
$$;

-- Pay a supply's debt from its supplier's open advances in the same
-- currency, oldest first. Returns how much was used (0 if none is open).
CREATE OR REPLACE FUNCTION apply_supplier_advance(
  p_supply_id INT,
  p_user_id   INT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
AS $$
DECLARE
  v_supply  RECORD;
  v_adv     RECORD;
  v_left    NUMERIC;
  v_take    NUMERIC;
  v_applied NUMERIC := 0;
BEGIN
  SELECT "AmountDue", "SupplyCurrency", "SupplierRefID"
  INTO   v_supply
  FROM   supply
  WHERE  "ID" = p_supply_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('error', 'Supply not found');
  END IF;

  FOR v_adv IN
    SELECT "AdvanceID", "Amount"
    FROM   supplier_advances
    WHERE  "SupplierRefID" = v_supply."SupplierRefID"
      AND  "Currency"      = v_supply."SupplyCurrency"
    ORDER BY "CreatedAt", "AdvanceID"
    FOR UPDATE                    -- two supplies saved at once can't spend it twice
  LOOP
    EXIT WHEN v_applied >= v_supply."AmountDue";

    SELECT v_adv."Amount" - COALESCE(SUM("Amount"), 0)
    INTO   v_left
    FROM   supplier_advance_uses
    WHERE  "AdvanceID" = v_adv."AdvanceID";

    v_take := LEAST(v_left, v_supply."AmountDue" - v_applied);
    IF v_take > 0 THEN
      INSERT INTO supplier_advance_uses ("AdvanceID","SupplyID","UserID","Amount")
      VALUES (v_adv."AdvanceID", p_supply_id, p_user_id, v_take);
      v_applied := v_applied + v_take;
    END IF;
  END LOOP;

  IF v_applied > 0 THEN
    UPDATE supply
    SET    "AmountPaid" = "AmountPaid" + v_applied,
           "AmountDue"  = "AmountDue"  - v_applied,
           "SupplyStat" = CASE WHEN "AmountDue" - v_applied <= 0 THEN 'Paid' ELSE "SupplyStat" END
    WHERE  "ID" = p_supply_id;
  END IF;

  RETURN jsonb_build_object('applied', v_applied);
END;
$$;

-- Lower what a supply took from advances to at most p_keep, newest use first.
-- Used when goods go back to the supplier: that money becomes credit again.
CREATE OR REPLACE FUNCTION release_supplier_advance(
  p_supply_id INT,
  p_keep      NUMERIC
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
AS $$
DECLARE
  v_use      RECORD;
  v_excess   NUMERIC;
  v_take     NUMERIC;
  v_released NUMERIC := 0;
BEGIN
  PERFORM 1 FROM supply WHERE "ID" = p_supply_id FOR UPDATE;

  SELECT COALESCE(SUM("Amount"), 0) - GREATEST(ROUND(p_keep, 2), 0)
  INTO   v_excess
  FROM   supplier_advance_uses
  WHERE  "SupplyID" = p_supply_id;

  FOR v_use IN
    SELECT "UseID", "Amount"
    FROM   supplier_advance_uses
    WHERE  "SupplyID" = p_supply_id
    ORDER BY "UseID" DESC
  LOOP
    EXIT WHEN v_released >= v_excess;
    v_take := LEAST(v_use."Amount", v_excess - v_released);
    IF v_take = v_use."Amount" THEN
      DELETE FROM supplier_advance_uses WHERE "UseID" = v_use."UseID";
    ELSE
      UPDATE supplier_advance_uses SET "Amount" = "Amount" - v_take WHERE "UseID" = v_use."UseID";
    END IF;
    v_released := v_released + v_take;
  END LOOP;

  RETURN jsonb_build_object('released', v_released);
END;
$$;

-- Cancel what is left of an advance (typed by mistake, or the supplier gave
-- the money back): the unused part returns to the store that paid it.
CREATE OR REPLACE FUNCTION cancel_supplier_advance(p_advance_id INT)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
AS $$
DECLARE
  v_adv  RECORD;
  v_used NUMERIC;
  v_left NUMERIC;
BEGIN
  SELECT * INTO v_adv FROM supplier_advances WHERE "AdvanceID" = p_advance_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('error', 'Advance not found');
  END IF;

  SELECT COALESCE(SUM("Amount"), 0) INTO v_used
  FROM   supplier_advance_uses WHERE "AdvanceID" = p_advance_id;
  v_left := v_adv."Amount" - v_used;
  IF v_left <= 0 THEN
    RETURN jsonb_build_object('error', 'Advance is already fully used');
  END IF;

  IF v_used = 0 THEN
    DELETE FROM supplier_advances WHERE "AdvanceID" = p_advance_id;
  ELSE
    UPDATE supplier_advances SET "Amount" = v_used WHERE "AdvanceID" = p_advance_id;
  END IF;

  UPDATE stores
  SET    "Balance"     = "Balance"     + CASE WHEN v_adv."Currency" = 'EUR' THEN v_left ELSE 0 END,
         "ALL_Balance" = "ALL_Balance" + CASE WHEN v_adv."Currency" = 'ALL' THEN v_left ELSE 0 END
  WHERE  "StoreID" = v_adv."StoreID";

  RETURN jsonb_build_object('returned', v_left);
END;
$$;

-- Let the API see the new tables and functions right away
NOTIFY pgrst, 'reload schema';
