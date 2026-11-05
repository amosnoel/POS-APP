-- ============================================================
-- POS APP - Supabase RPC Functions
-- Run this AFTER schema.sql in the Supabase SQL editor.
-- These stored procedures handle multi-table atomic operations
-- that require transactions.
-- ============================================================


-- ------------------------------------------------------------------
-- 1. login_user
--    Authenticate and return user info + create/resume sales turn.
-- ------------------------------------------------------------------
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
  WHERE  "Username" = p_username AND "Password" = p_password;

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


-- ------------------------------------------------------------------
-- 2. close_turn_for_user
--    Close the open turn and roll its balance into the store.
-- ------------------------------------------------------------------
CREATE OR REPLACE FUNCTION close_turn_for_user(p_user_id INT)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
AS $$
DECLARE
  v_turn RECORD;
BEGIN
  SELECT "TurnID", "Balance", "ALL_Balance", "StoreID"
  INTO   v_turn
  FROM   sales_turns
  WHERE  "UserID" = p_user_id AND "Status" = 'Open'
  LIMIT  1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('error', 'No open turn found');
  END IF;

  UPDATE sales_turns
  SET    "Status" = 'Closed', "ClosedAt" = NOW()
  WHERE  "TurnID" = v_turn."TurnID";

  UPDATE stores
  SET    "Balance"     = "Balance"     + v_turn."Balance",
         "ALL_Balance" = "ALL_Balance" + v_turn."ALL_Balance"
  WHERE  "StoreID" = v_turn."StoreID";

  RETURN jsonb_build_object('message', 'Turn closed successfully');
END;
$$;


-- ------------------------------------------------------------------
-- 3. pay_supply_amount
--    Deduct from store balance and record payment on supply.
-- ------------------------------------------------------------------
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


-- ------------------------------------------------------------------
-- 4. create_order_transaction
--    Atomic: insert order + items + remove products + update balance.
-- ------------------------------------------------------------------
CREATE OR REPLACE FUNCTION create_order_transaction(
  p_client_name       TEXT,
  p_total_value       NUMERIC,
  p_currency          TEXT,
  p_agent_id          INT,
  p_store_id          INT,
  p_turn_id           INT,
  p_amount_paid       NUMERIC,
  p_status            TEXT,
  p_order_type        TEXT,
  p_order_items       JSONB,  -- [{ProductID, Price, ProductName, Color, Storage}]
  p_exchanged_products JSONB, -- [{ProductName, Quantity, Price, Color, Storage, SalePrice, Currency}]
  p_notes             TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
AS $$
DECLARE
  v_order_id             INT;
  v_supply_id            INT;
  v_total_exchange_value NUMERIC := 0;
  v_eff_currency         TEXT    := p_currency;
  v_item                 JSONB;
  v_exchange             JSONB;
  v_qty                  INT;
  i                      INT;
BEGIN
  -- Currency can be overridden by the exchange product currency
  IF p_order_type = 'exchange'
     AND p_exchanged_products IS NOT NULL
     AND jsonb_array_length(p_exchanged_products) > 0 THEN
    v_eff_currency := COALESCE(p_exchanged_products->0->>'Currency', p_currency);
  END IF;

  -- Insert main order
  INSERT INTO orders (
    "ClientName", "TotalValue", "Currency", "AgentID",
    "StoreID", "TurnID", "AmountPaid", "Status", "OrderDate", "Notes"
  ) VALUES (
    p_client_name, p_total_value, v_eff_currency, p_agent_id,
    p_store_id, p_turn_id, p_amount_paid, p_status, NOW(), NULLIF(TRIM(p_notes), '')
  ) RETURNING "ID" INTO v_order_id;

  -- Insert order items and remove from live inventory
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_order_items) LOOP
    INSERT INTO order_item ("OrderID", "Price", "ProductName", "Color", "ProductSpec", "IMEI", "Condition", "WarrantyMonths", "CostPrice", "CostCurrency", "SupplierID")
    VALUES (
      v_order_id,
      (v_item->>'Price')::NUMERIC,
      v_item->>'ProductName',
      v_item->>'Color',
      v_item->>'Storage',
      NULLIF(v_item->>'IMEI', ''),
      COALESCE(NULLIF(v_item->>'Condition', ''), 'I ri'),
      NULLIF(v_item->>'WarrantyMonths', ''),
      NULLIF(v_item->>'CostPrice', '')::NUMERIC,
      COALESCE(NULLIF(v_item->>'CostCurrency', ''), 'EUR'),
      NULLIF(v_item->>'SupplierID', '')::INT
    );
    DELETE FROM products WHERE "ID" = (v_item->>'ProductID')::INT;
  END LOOP;

  -- Handle exchange order
  IF p_order_type = 'exchange'
     AND p_exchanged_products IS NOT NULL
     AND jsonb_array_length(p_exchanged_products) > 0 THEN

    SELECT SUM(((e->>'Price')::NUMERIC) * COALESCE((e->>'Quantity')::INT, 1))
    INTO   v_total_exchange_value
    FROM   jsonb_array_elements(p_exchanged_products) e;

    INSERT INTO supply (
      "SupplierName", "SupplyValue", "SupplyCurrency", "StoreID",
      "Date", "AmountDue", "AmountPaid", "SupplyStat", "TurnID", "Type"
    ) VALUES (
      p_client_name, v_total_exchange_value, v_eff_currency, p_store_id,
      NOW(), 0, v_total_exchange_value, 'Paid', p_turn_id, 'Exchange'
    ) RETURNING "ID" INTO v_supply_id;

    FOR v_exchange IN SELECT * FROM jsonb_array_elements(p_exchanged_products) LOOP
      v_qty := COALESCE((v_exchange->>'Quantity')::INT, 1);
      FOR i IN 1..v_qty LOOP
        INSERT INTO supply_products ("Name", "Price", "Currency", "Color", "Storage", "StoreID", "SupplierID", "IMEI")
        VALUES (
          v_exchange->>'ProductName',
          (v_exchange->>'Price')::NUMERIC,
          COALESCE(v_exchange->>'Currency', v_eff_currency),
          COALESCE(v_exchange->>'Color', ''),
          COALESCE(v_exchange->>'Storage', '256GB'),
          p_store_id,
          v_supply_id,
          NULLIF(v_exchange->>'IMEI', '')
        );

        INSERT INTO products ("Name", "Price", "Currency", "Color", "Storage", "SalePrice", "StoreID", "SupplierID", "IMEI")
        VALUES (
          v_exchange->>'ProductName',
          (v_exchange->>'Price')::NUMERIC,
          COALESCE(v_exchange->>'Currency', v_eff_currency),
          COALESCE(v_exchange->>'Color', ''),
          COALESCE(v_exchange->>'Storage', '256GB'),
          COALESCE((v_exchange->>'SalePrice')::NUMERIC, 0),
          p_store_id,
          v_supply_id,
          NULLIF(v_exchange->>'IMEI', '')
        );
      END LOOP;
    END LOOP;

    -- Balance: subtract exchanged value, add what client paid
    IF v_eff_currency = 'EUR' THEN
      UPDATE sales_turns
      SET "Balance" = "Balance" - v_total_exchange_value + p_amount_paid
      WHERE "TurnID" = p_turn_id;
    ELSIF v_eff_currency = 'ALL' THEN
      UPDATE sales_turns
      SET "ALL_Balance" = "ALL_Balance" - v_total_exchange_value + p_amount_paid
      WHERE "TurnID" = p_turn_id;
    END IF;

  ELSE
    -- Normal sale: just add amount paid
    IF v_eff_currency = 'EUR' THEN
      UPDATE sales_turns SET "Balance" = "Balance" + p_amount_paid WHERE "TurnID" = p_turn_id;
    ELSIF v_eff_currency = 'ALL' THEN
      UPDATE sales_turns SET "ALL_Balance" = "ALL_Balance" + p_amount_paid WHERE "TurnID" = p_turn_id;
    END IF;
  END IF;

  RETURN jsonb_build_object('message', 'Order created successfully', 'order_id', v_order_id);
END;
$$;


-- ------------------------------------------------------------------
-- 5. pay_order_amount
--    Atomic: update order payment + update turn balance.
-- ------------------------------------------------------------------
CREATE OR REPLACE FUNCTION pay_order_amount(p_order_id INT, p_amount NUMERIC)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
AS $$
DECLARE
  v_order   RECORD;
  v_new_paid NUMERIC;
  v_new_status TEXT;
BEGIN
  SELECT "AmountPaid", "TotalValue", "Currency", "TurnID"
  INTO   v_order
  FROM   orders
  WHERE  "ID" = p_order_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('error', 'Order not found');
  END IF;

  v_new_paid   := v_order."AmountPaid" + p_amount;
  v_new_status := CASE
                    WHEN v_new_paid >= v_order."TotalValue" THEN 'Paid'
                    WHEN v_new_paid > 0 THEN 'Partial'
                    ELSE 'Unpaid'
                  END;

  UPDATE orders
  SET "AmountPaid" = v_new_paid, "Status" = v_new_status
  WHERE "ID" = p_order_id;

  IF v_order."Currency" = 'EUR' THEN
    UPDATE sales_turns SET "Balance" = "Balance" + p_amount WHERE "TurnID" = v_order."TurnID";
  ELSIF v_order."Currency" = 'ALL' THEN
    UPDATE sales_turns SET "ALL_Balance" = "ALL_Balance" + p_amount WHERE "TurnID" = v_order."TurnID";
  END IF;

  RETURN jsonb_build_object('message', 'Payment successful');
END;
$$;


-- ------------------------------------------------------------------
-- 6. update_request_status
--    Atomic: approve/reject request + swap product stores on approval.
-- ------------------------------------------------------------------
CREATE OR REPLACE FUNCTION update_request_status(p_request_id INT, p_status TEXT)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
AS $$
DECLARE
  v_req    RECORD;
  v_s1     INT;
  v_s2     INT;
BEGIN
  IF p_status NOT IN ('Approved', 'Rejected') THEN
    RETURN jsonb_build_object('error', 'Invalid status');
  END IF;

  UPDATE requests
  SET "Status" = p_status, "ApprovalDate" = NOW()
  WHERE "RequestID" = p_request_id
  RETURNING "Product1ID", "Product2ID" INTO v_req;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('error', 'Request not found');
  END IF;

  IF p_status = 'Approved' THEN
    SELECT "StoreID" INTO v_s1 FROM products WHERE "ID" = v_req."Product1ID";
    SELECT "StoreID" INTO v_s2 FROM products WHERE "ID" = v_req."Product2ID";

    IF v_s1 IS NOT NULL AND v_s2 IS NOT NULL THEN
      UPDATE products SET "StoreID" = v_s2 WHERE "ID" = v_req."Product1ID";
      UPDATE products SET "StoreID" = v_s1 WHERE "ID" = v_req."Product2ID";
    END IF;
  END IF;

  RETURN jsonb_build_object('message', 'Request ' || lower(p_status) || ' successfully');
END;
$$;
