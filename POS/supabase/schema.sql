-- ============================================================
-- POS APP - Supabase / PostgreSQL Schema
-- Run this in the Supabase SQL editor (Project → SQL Editor)
-- Column names use double-quoted PascalCase to match the
-- existing frontend code with zero field-name changes.
-- ============================================================

-- stores
CREATE TABLE IF NOT EXISTS stores (
  "StoreID"     SERIAL PRIMARY KEY,
  "StoreName"   VARCHAR(255) NOT NULL,
  "Location"    VARCHAR(255),
  "Balance"     NUMERIC(12, 2) DEFAULT 0,
  "ALL_Balance" NUMERIC(12, 2) DEFAULT 0
);

-- users
CREATE TABLE IF NOT EXISTS users (
  "ID"       SERIAL PRIMARY KEY,
  "Name"     VARCHAR(255) NOT NULL,
  "Phone"    VARCHAR(50),
  "Email"    VARCHAR(255),
  "Role"     VARCHAR(50),
  "Password" VARCHAR(255),
  "StoreID"  INT REFERENCES stores("StoreID") ON DELETE SET NULL
);

-- sales_turns (must exist before supply so we can reference TurnID)
CREATE TABLE IF NOT EXISTS sales_turns (
  "TurnID"      SERIAL PRIMARY KEY,
  "UserID"      INT REFERENCES users("ID") ON DELETE SET NULL,
  "StoreID"     INT REFERENCES stores("StoreID") ON DELETE SET NULL,
  "OpenedAt"    TIMESTAMP DEFAULT NOW(),
  "ClosedAt"    TIMESTAMP,
  "Balance"     NUMERIC(12, 2) DEFAULT 0,
  "ALL_Balance" NUMERIC(12, 2) DEFAULT 0,
  "Status"      VARCHAR(50) DEFAULT 'Open'
);

-- supply
CREATE TABLE IF NOT EXISTS supply (
  "ID"              SERIAL PRIMARY KEY,
  "SupplierName"    VARCHAR(255),
  "SupplyValue"     NUMERIC(12, 2),
  "SupplyCurrency"  VARCHAR(10),
  "StoreID"         INT REFERENCES stores("StoreID") ON DELETE SET NULL,
  "Date"            TIMESTAMP DEFAULT NOW(),
  "AmountDue"       NUMERIC(12, 2) DEFAULT 0,
  "AmountPaid"      NUMERIC(12, 2) DEFAULT 0,
  "SupplyStat"      VARCHAR(50) DEFAULT 'unpaid',
  "TurnID"          INT REFERENCES sales_turns("TurnID") ON DELETE SET NULL,
  "Type"            VARCHAR(50)
);

-- supply_products (snapshot of products at time of supply)
CREATE TABLE IF NOT EXISTS supply_products (
  "ID"         SERIAL PRIMARY KEY,
  "Name"       VARCHAR(255),
  "Price"      NUMERIC(12, 2),
  "Currency"   VARCHAR(10),
  "Color"      VARCHAR(100),
  "Storage"    VARCHAR(100),
  "StoreID"    INT REFERENCES stores("StoreID") ON DELETE SET NULL,
  "SupplierID" INT REFERENCES supply("ID") ON DELETE SET NULL
);

-- products (live inventory)
CREATE TABLE IF NOT EXISTS products (
  "ID"         SERIAL PRIMARY KEY,
  "Name"       VARCHAR(255),
  "Price"      NUMERIC(12, 2),
  "Currency"   VARCHAR(10),
  "Color"      VARCHAR(100),
  "Storage"    VARCHAR(100),
  "SalePrice"  NUMERIC(12, 2),
  "StoreID"    INT REFERENCES stores("StoreID") ON DELETE SET NULL,
  "SupplierID" INT REFERENCES supply("ID") ON DELETE SET NULL
);

-- orders
CREATE TABLE IF NOT EXISTS orders (
  "ID"          SERIAL PRIMARY KEY,
  "ClientName"  VARCHAR(255),
  "TotalValue"  NUMERIC(12, 2),
  "Currency"    VARCHAR(10),
  "AgentID"     INT REFERENCES users("ID") ON DELETE SET NULL,
  "StoreID"     INT REFERENCES stores("StoreID") ON DELETE SET NULL,
  "TurnID"      INT REFERENCES sales_turns("TurnID") ON DELETE SET NULL,
  "AmountPaid"  NUMERIC(12, 2),
  "Status"      VARCHAR(50),
  "OrderDate"   TIMESTAMP DEFAULT NOW(),
  "SaleChannel" VARCHAR(10) NOT NULL DEFAULT 'store' CHECK ("SaleChannel" IN ('store', 'online'))
);

-- order_item (line items on an order)
CREATE TABLE IF NOT EXISTS order_item (
  "ID"          SERIAL PRIMARY KEY,
  "OrderID"     INT REFERENCES orders("ID") ON DELETE CASCADE,
  "Price"       NUMERIC(12, 2),
  "ProductName" VARCHAR(255),
  "Color"       VARCHAR(100),
  "ProductSpec" VARCHAR(255)
);

-- Requests (stock-swap requests)
CREATE TABLE IF NOT EXISTS requests (
  "RequestID"    SERIAL PRIMARY KEY,
  "AdminID"      INT REFERENCES users("ID") ON DELETE SET NULL,
  "UserID"       INT REFERENCES users("ID") ON DELETE SET NULL,
  "Product1ID"   INT,
  "Product2ID"   INT,
  "Status"       VARCHAR(50) DEFAULT 'Pending',
  "RequestDate"  TIMESTAMP DEFAULT NOW(),
  "ApprovalDate" TIMESTAMP
);

-- phone_models
CREATE TABLE IF NOT EXISTS phone_models (
  "id"         SERIAL PRIMARY KEY,
  "brand"      VARCHAR(100),
  "model_name" VARCHAR(100),
  UNIQUE ("brand", "model_name")
);

-- ============================================================
-- Row Level Security – allow all for anon key (internal tool)
-- ============================================================
ALTER TABLE stores         ENABLE ROW LEVEL SECURITY;
ALTER TABLE users          ENABLE ROW LEVEL SECURITY;
ALTER TABLE sales_turns    ENABLE ROW LEVEL SECURITY;
ALTER TABLE supply         ENABLE ROW LEVEL SECURITY;
ALTER TABLE supply_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE products       ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders         ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_item     ENABLE ROW LEVEL SECURITY;
ALTER TABLE requests       ENABLE ROW LEVEL SECURITY;
ALTER TABLE phone_models   ENABLE ROW LEVEL SECURITY;

-- Open policies (adjust to more restrictive if needed)
CREATE POLICY "allow_all" ON stores          FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "allow_all" ON users           FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "allow_all" ON sales_turns     FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "allow_all" ON supply          FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "allow_all" ON supply_products FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "allow_all" ON products        FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "allow_all" ON orders          FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "allow_all" ON order_item      FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "allow_all" ON requests        FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "allow_all" ON phone_models    FOR ALL USING (true) WITH CHECK (true);
