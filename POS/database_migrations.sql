-- Run this in Supabase SQL Editor

-- Customers table
CREATE TABLE IF NOT EXISTS customers (
  "ID" SERIAL PRIMARY KEY,
  "Name" TEXT NOT NULL,
  "Phone" TEXT,
  "Email" TEXT,
  "CreatedAt" TIMESTAMPTZ DEFAULT NOW()
);

-- Audit log table
CREATE TABLE IF NOT EXISTS audit_log (
  "ID" SERIAL PRIMARY KEY,
  "UserID" INTEGER REFERENCES users("ID"),
  "Action" TEXT NOT NULL,
  "Entity" TEXT,
  "EntityID" TEXT,
  "Details" JSONB,
  "CreatedAt" TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS but allow all authenticated for now
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow all" ON customers FOR ALL USING (true);

ALTER TABLE audit_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow all" ON audit_log FOR ALL USING (true) WITH CHECK (true);

-- Bonuses table
CREATE TABLE IF NOT EXISTS bonuses (
  "ID" SERIAL PRIMARY KEY,
  "OrderID" INTEGER,
  "AgentID" INTEGER REFERENCES users("ID"),
  "StoreID" INTEGER,
  "ProductName" TEXT,
  "SalePrice" NUMERIC,
  "Currency" TEXT,
  "BonusAmount" NUMERIC DEFAULT 1,
  "BonusCurrency" TEXT DEFAULT 'EUR',
  "Status" TEXT DEFAULT 'Unpaid',
  "PaidAt" TIMESTAMPTZ,
  "CreatedAt" TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE bonuses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow all" ON bonuses FOR ALL USING (true);

-- Store-level shared turns
-- Gets the earliest open turn for a store, or opens a new one.
-- Also closes any duplicate open turns for the same store (dedup).
CREATE OR REPLACE FUNCTION get_or_open_store_turn(p_store_id INTEGER, p_user_id INTEGER)
RETURNS JSON LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_turn_id INTEGER;
  v_turn    RECORD;
BEGIN
  SELECT "TurnID" INTO v_turn_id
  FROM sales_turns
  WHERE "StoreID" = p_store_id AND "ClosedAt" IS NULL
  ORDER BY "OpenedAt" ASC
  LIMIT 1;

  IF FOUND THEN
    -- Close any duplicate open turns created after the first one
    UPDATE sales_turns
    SET "ClosedAt" = NOW()
    WHERE "StoreID" = p_store_id
      AND "ClosedAt" IS NULL
      AND "TurnID" != v_turn_id;

    SELECT * INTO v_turn FROM sales_turns WHERE "TurnID" = v_turn_id;
    RETURN row_to_json(v_turn);
  END IF;

  INSERT INTO sales_turns ("UserID","StoreID","Balance","ALL_Balance","OpenedAt")
  VALUES (p_user_id, p_store_id, 0, 0, NOW())
  RETURNING * INTO v_turn;

  RETURN row_to_json(v_turn);
END;
$$;

-- Close the open turn for a store by StoreID
CREATE OR REPLACE FUNCTION close_store_turn(p_store_id INTEGER)
RETURNS JSON LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_turn RECORD;
BEGIN
  UPDATE sales_turns
  SET "ClosedAt" = NOW()
  WHERE "StoreID" = p_store_id AND "ClosedAt" IS NULL
  RETURNING * INTO v_turn;

  IF NOT FOUND THEN
    RETURN json_build_object('error', 'No open turn for this store');
  END IF;

  RETURN row_to_json(v_turn);
END;
$$;
