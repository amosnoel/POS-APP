-- ============================================================
-- Multi-tenant migration: chains + businesses
-- Run this in the Supabase SQL Editor (Project → SQL Editor)
-- ============================================================

-- 1. Chains (umbrella grouping — e.g. "3V Fejzo")
CREATE TABLE IF NOT EXISTS chains (
  "ChainID"     SERIAL PRIMARY KEY,
  "ChainName"   VARCHAR(255) NOT NULL,
  "CreatedAt"   TIMESTAMP DEFAULT NOW()
);

ALTER TABLE chains ENABLE ROW LEVEL SECURITY;
CREATE POLICY "allow_all" ON chains FOR ALL USING (true) WITH CHECK (true);

-- 2. Businesses (one per independent business entity inside a chain or standalone)
CREATE TABLE IF NOT EXISTS businesses (
  "BusinessID"   SERIAL PRIMARY KEY,
  "ChainID"      INT REFERENCES chains("ChainID") ON DELETE SET NULL,
  "BusinessName" VARCHAR(255) NOT NULL,
  "CreatedAt"    TIMESTAMP DEFAULT NOW()
);

ALTER TABLE businesses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "allow_all" ON businesses FOR ALL USING (true) WITH CHECK (true);

-- 3. Add BusinessID to stores (a store belongs to exactly one business)
ALTER TABLE stores ADD COLUMN IF NOT EXISTS "BusinessID" INT REFERENCES businesses("BusinessID") ON DELETE SET NULL;

-- 4. Add BusinessID to users (business-level admins have no specific store)
ALTER TABLE users ADD COLUMN IF NOT EXISTS "BusinessID" INT REFERENCES businesses("BusinessID") ON DELETE SET NULL;

-- 5. Migrate existing data: wrap everything in a default business
DO $$
DECLARE
  v_biz_id INT;
BEGIN
  -- Create the default business only if stores exist without a business
  IF EXISTS (SELECT 1 FROM stores WHERE "BusinessID" IS NULL LIMIT 1) THEN
    INSERT INTO businesses ("BusinessName", "CreatedAt")
    VALUES ('Default Business', NOW())
    RETURNING "BusinessID" INTO v_biz_id;

    UPDATE stores SET "BusinessID" = v_biz_id WHERE "BusinessID" IS NULL;
    -- Assign business-level admins (users with no store) to the default business
    UPDATE users  SET "BusinessID" = v_biz_id
    WHERE "BusinessID" IS NULL AND "Role" IN ('admin', 'Admin');
  END IF;
END;
$$;

-- 6. Update login_user RPC to return BusinessID and ChainID
CREATE OR REPLACE FUNCTION login_user(p_username TEXT, p_password TEXT)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
AS $$
DECLARE
  v_user     RECORD;
  v_turn     RECORD;
  v_turn_id  INT;
  v_biz_id   INT;
  v_chain_id INT;
BEGIN
  SELECT "ID", "Name", "Role", "StoreID", "BusinessID"
  INTO   v_user
  FROM   users
  WHERE  "Name" = p_username AND "Password" = p_password;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('authenticated', false, 'message', 'Invalid credentials');
  END IF;

  -- BusinessID: use the one on the user row, or derive from their store
  v_biz_id := v_user."BusinessID";
  IF v_biz_id IS NULL AND v_user."StoreID" IS NOT NULL THEN
    SELECT "BusinessID" INTO v_biz_id
    FROM stores WHERE "StoreID" = v_user."StoreID";
  END IF;

  -- ChainID: look up through the business
  IF v_biz_id IS NOT NULL THEN
    SELECT "ChainID" INTO v_chain_id
    FROM businesses WHERE "BusinessID" = v_biz_id;
  END IF;

  -- Re-use existing open turn, or open a new one
  SELECT "TurnID"
  INTO   v_turn
  FROM   sales_turns
  WHERE  "UserID" = v_user."ID" AND "ClosedAt" IS NULL
  LIMIT  1;

  IF FOUND THEN
    v_turn_id := v_turn."TurnID";
  ELSE
    INSERT INTO sales_turns ("UserID", "StoreID", "OpenedAt", "Balance", "ALL_Balance", "Status")
    VALUES (v_user."ID", v_user."StoreID", NOW(), 0, 0, 'Open')
    RETURNING "TurnID" INTO v_turn_id;
  END IF;

  RETURN jsonb_build_object(
    'authenticated', true,
    'Role',          v_user."Role",
    'Name',          v_user."Name",
    'ID',            v_user."ID",
    'StoreID',       v_user."StoreID",
    'BusinessID',    v_biz_id,
    'ChainID',       v_chain_id,
    'TurnID',        v_turn_id
  );
END;
$$;
