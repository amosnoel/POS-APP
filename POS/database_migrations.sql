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
CREATE POLICY "Allow all" ON audit_log FOR ALL USING (true);
