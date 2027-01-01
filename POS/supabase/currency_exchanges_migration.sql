-- ============================================================
-- Currency exchanges (këmbim valute): a store gives one currency
-- and receives the other, e.g. 895,000 ALL for 10,000 EUR.
-- Run in Supabase SQL Editor (safe to re-run).
--
-- The table is read-only for the app. Rows are added and cancelled
-- through the functions below, which also move the store's balances.
-- ============================================================

CREATE TABLE IF NOT EXISTS currency_exchanges (
  "ID"          SERIAL PRIMARY KEY,
  "StoreID"     INT NOT NULL REFERENCES stores("StoreID"),
  "UserID"      INT REFERENCES users("ID") ON DELETE SET NULL,
  "Direction"   VARCHAR(10) NOT NULL CHECK ("Direction" IN ('ALL_TO_EUR', 'EUR_TO_ALL')),
  "AmountEUR"   NUMERIC(12, 2) NOT NULL CHECK ("AmountEUR" > 0),
  "AmountALL"   NUMERIC(14, 2) NOT NULL CHECK ("AmountALL" > 0),
  "Note"        TEXT,
  "ExchangedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "CreatedAt"   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- Catches swapped or mistyped amounts.
  CONSTRAINT currency_exchanges_rate_check CHECK ("AmountALL" / "AmountEUR" BETWEEN 50 AND 200)
);

CREATE INDEX IF NOT EXISTS currency_exchanges_store_idx ON currency_exchanges ("StoreID", "ExchangedAt");

ALTER TABLE currency_exchanges ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "read_only" ON currency_exchanges;
CREATE POLICY "read_only" ON currency_exchanges FOR SELECT USING (true);
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON currency_exchanges FROM anon, authenticated;

CREATE OR REPLACE FUNCTION add_currency_exchange(
  p_store_id     INT,
  p_direction    TEXT,
  p_amount_eur   NUMERIC,
  p_amount_all   NUMERIC,
  p_exchanged_at TIMESTAMPTZ DEFAULT NULL,
  p_user_id      INT  DEFAULT NULL,
  p_note         TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_eur  NUMERIC := ROUND(p_amount_eur, 2);
  v_all  NUMERIC := ROUND(p_amount_all, 2);
  v_sign INT;
  v_id   INT;
BEGIN
  IF p_direction IS NULL OR p_direction NOT IN ('ALL_TO_EUR', 'EUR_TO_ALL') THEN
    RETURN jsonb_build_object('error', 'Drejtimi i këmbimit nuk është i vlefshëm.');
  END IF;
  IF v_eur IS NULL OR v_all IS NULL OR v_eur <= 0 OR v_all <= 0 THEN
    RETURN jsonb_build_object('error', 'Shumat duhet të jenë më të mëdha se zero.');
  END IF;
  IF v_all / v_eur NOT BETWEEN 50 AND 200 THEN
    RETURN jsonb_build_object('error', 'Kursi duhet të jetë nga 50 deri në 200 L për euro. Kontrolloni shumat.');
  END IF;
  IF p_exchanged_at > NOW() + INTERVAL '1 day' THEN
    RETURN jsonb_build_object('error', 'Data nuk mund të jetë në të ardhmen.');
  END IF;

  v_sign := CASE WHEN p_direction = 'ALL_TO_EUR' THEN 1 ELSE -1 END;
  UPDATE stores
  SET    "Balance"     = "Balance"     + v_sign * v_eur,
         "ALL_Balance" = "ALL_Balance" - v_sign * v_all
  WHERE  "StoreID" = p_store_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('error', 'Dyqani nuk u gjet.');
  END IF;

  INSERT INTO currency_exchanges ("StoreID", "UserID", "Direction", "AmountEUR", "AmountALL", "Note", "ExchangedAt")
  VALUES (p_store_id, p_user_id, p_direction, v_eur, v_all, NULLIF(TRIM(p_note), ''), COALESCE(p_exchanged_at, NOW()))
  RETURNING "ID" INTO v_id;

  RETURN jsonb_build_object('id', v_id);
END;
$$;

-- Removes an exchange entered by mistake and puts both balances back.
CREATE OR REPLACE FUNCTION cancel_currency_exchange(p_id INT)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_row  currency_exchanges%ROWTYPE;
  v_sign INT;
BEGIN
  DELETE FROM currency_exchanges WHERE "ID" = p_id RETURNING * INTO v_row;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('error', 'Këmbimi nuk u gjet.');
  END IF;

  v_sign := CASE WHEN v_row."Direction" = 'ALL_TO_EUR' THEN 1 ELSE -1 END;
  UPDATE stores
  SET    "Balance"     = "Balance"     - v_sign * v_row."AmountEUR",
         "ALL_Balance" = "ALL_Balance" + v_sign * v_row."AmountALL"
  WHERE  "StoreID" = v_row."StoreID";

  RETURN to_jsonb(v_row);
END;
$$;

NOTIFY pgrst, 'reload schema';
