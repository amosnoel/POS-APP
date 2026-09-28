-- Step 2 of 2 (run after order_item_supplier_migration.sql).
-- Replaces create_order_transaction so new sales save "SupplierID" on each
-- order item. Only this one function is touched. This is the repo's current
-- version of it with that one column added; if the deployed version has
-- been edited directly in Supabase, compare before running.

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
