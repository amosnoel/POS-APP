-- ============================================================
-- Suppliers table migration
-- Run in Supabase SQL Editor
-- ============================================================

-- Master supplier registry (scoped per business)
CREATE TABLE IF NOT EXISTS suppliers (
  "SupplierID"  SERIAL PRIMARY KEY,
  "Name"        VARCHAR(255) NOT NULL,
  "Phone"       VARCHAR(50),
  "Email"       VARCHAR(255),
  "Notes"       TEXT,
  "BusinessID"  INT REFERENCES businesses("BusinessID") ON DELETE SET NULL,
  "CreatedAt"   TIMESTAMP DEFAULT NOW()
);

ALTER TABLE suppliers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "allow_all" ON suppliers FOR ALL USING (true) WITH CHECK (true);

-- Link existing supply records to the new suppliers table (nullable, backward-compatible)
ALTER TABLE supply ADD COLUMN IF NOT EXISTS "SupplierRefID" INT REFERENCES suppliers("SupplierID") ON DELETE SET NULL;
