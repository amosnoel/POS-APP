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

-- Returns table (CREATE if it doesn't exist, then patch any missing columns)
CREATE TABLE IF NOT EXISTS returns (
  "ID"           SERIAL PRIMARY KEY,
  "OrderID"      INTEGER REFERENCES orders("ID") ON DELETE SET NULL,
  "ClientName"   TEXT,
  "RefundAmount" NUMERIC(12,2),
  "Currency"     TEXT,
  "Reason"       TEXT,
  "StoreID"      INTEGER REFERENCES stores("StoreID") ON DELETE SET NULL,
  "AgentID"      INTEGER REFERENCES users("ID") ON DELETE SET NULL,
  "TurnID"       INTEGER REFERENCES sales_turns("TurnID") ON DELETE SET NULL,
  "CreatedAt"    TIMESTAMPTZ DEFAULT NOW()
);
-- Add CreatedAt if the table already existed without it
ALTER TABLE returns ADD COLUMN IF NOT EXISTS "CreatedAt" TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE returns ADD COLUMN IF NOT EXISTS "TurnID"    INTEGER REFERENCES sales_turns("TurnID") ON DELETE SET NULL;
ALTER TABLE returns ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow all" ON returns FOR ALL USING (true) WITH CHECK (true);

-- Process a product return:
--   1. marks the order Returned
--   2. deducts AmountPaid from the turn balance
--   3. re-inserts each returned item into products (back to stock)
--   4. records the return
CREATE OR REPLACE FUNCTION process_return(
  p_order_id      INT,
  p_client_name   TEXT,
  p_refund_amount NUMERIC,
  p_currency      TEXT,
  p_reason        TEXT,
  p_store_id      INT,
  p_agent_id      INT,
  p_turn_id       INT,
  p_items         JSONB   -- array of order_item rows
)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_order         RECORD;
  v_item          JSONB;
  v_total_items   INT;
  v_returned_now  INT;
BEGIN
  SELECT "Currency", "TurnID", "AmountPaid", "Status"
  INTO   v_order
  FROM   orders
  WHERE  "ID" = p_order_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('error', 'Order not found');
  END IF;

  IF v_order."Status" = 'Returned' THEN
    RETURN jsonb_build_object('error', 'Order already returned');
  END IF;

  -- Only mark the whole order Returned when every one of its items is being
  -- returned. A partial return (some items kept) leaves Status untouched so
  -- the order keeps showing in revenue/order lists and can still be
  -- returned again later for its remaining items.
  SELECT COUNT(*) INTO v_total_items FROM order_item WHERE "OrderID" = p_order_id;
  SELECT jsonb_array_length(p_items) INTO v_returned_now;
  IF v_returned_now >= v_total_items THEN
    UPDATE orders SET "Status" = 'Returned' WHERE "ID" = p_order_id;
  END IF;

  -- Deduct the actual refund amount from the turn — not the order's full
  -- AmountPaid, since a return can be partial (fewer items, or a refund
  -- amount the agent adjusted) and the kept portion should stay counted.
  IF p_currency = 'EUR' THEN
    UPDATE sales_turns SET "Balance"     = "Balance"     - p_refund_amount
    WHERE "TurnID" = p_turn_id;
  ELSIF p_currency = 'ALL' THEN
    UPDATE sales_turns SET "ALL_Balance" = "ALL_Balance" - p_refund_amount
    WHERE "TurnID" = p_turn_id;
  END IF;

  -- Put each returned product back in stock
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    INSERT INTO products (
      "Name", "Price", "Currency", "Color", "Storage",
      "SalePrice", "StoreID", "SupplierID", "IMEI", "Condition", "Type"
    ) VALUES (
      v_item->>'ProductName',
      COALESCE(NULLIF(v_item->>'CostPrice',  '')::NUMERIC,
               NULLIF(v_item->>'Price',       '')::NUMERIC, 0),
      COALESCE(NULLIF(v_item->>'CostCurrency',''), p_currency),
      COALESCE(v_item->>'Color',       ''),
      COALESCE(v_item->>'ProductSpec', ''),
      COALESCE(NULLIF(v_item->>'Price', '')::NUMERIC, 0),
      p_store_id,
      CASE WHEN NULLIF(v_item->>'SupplierID','') IS NOT NULL
           THEN NULLIF(v_item->>'SupplierID','')::INT
           ELSE NULL END,
      NULLIF(v_item->>'IMEI', ''),
      COALESCE(NULLIF(v_item->>'Condition',''), 'I ri'),
      COALESCE(NULLIF(v_item->>'Type',      ''), 'Telefon')
    );
  END LOOP;

  -- Record the return (CreatedAt uses DEFAULT NOW())
  INSERT INTO returns (
    "OrderID","ClientName","RefundAmount","Currency",
    "Reason","StoreID","AgentID","TurnID"
  ) VALUES (
    p_order_id, p_client_name, p_refund_amount, p_currency,
    p_reason, p_store_id, p_agent_id, p_turn_id
  );

  RETURN jsonb_build_object('message', 'Return processed successfully');
END;
$$;

-- Accessory models table (mirrors phone_models for accessories)
CREATE TABLE IF NOT EXISTS accessory_models (
  id SERIAL PRIMARY KEY,
  category TEXT NOT NULL,
  name TEXT NOT NULL,
  UNIQUE (category, name)
);

-- Snapshot product name/IMEI on requests so sold products still show
ALTER TABLE requests
  ADD COLUMN IF NOT EXISTS "Product1Name" TEXT,
  ADD COLUMN IF NOT EXISTS "Product1IMEI" TEXT,
  ADD COLUMN IF NOT EXISTS "Product2Name" TEXT,
  ADD COLUMN IF NOT EXISTS "Product2IMEI" TEXT;
