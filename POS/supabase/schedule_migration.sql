-- ============================================================
-- Worker schedule migration: weekly off-day pattern + per-date
-- overrides + worker-submitted change requests.
-- Run this in the Supabase SQL Editor (Project → SQL Editor)
-- ============================================================

-- 1. Weekly recurring pattern — one row per worker.
--    "OffWeekdays" uses JS Date.getDay() convention: 0=Sunday..6=Saturday.
CREATE TABLE IF NOT EXISTS worker_weekly_pattern (
  "UserID"      INT PRIMARY KEY REFERENCES users("ID") ON DELETE CASCADE,
  "OffWeekdays" INT[] NOT NULL DEFAULT '{}',
  "UpdatedAt"   TIMESTAMP DEFAULT NOW()
);

ALTER TABLE worker_weekly_pattern ENABLE ROW LEVEL SECURITY;
CREATE POLICY "allow_all" ON worker_weekly_pattern FOR ALL USING (true) WITH CHECK (true);

-- 2. Per-date overrides — takes precedence over the weekly pattern for
--    that exact date. Created directly by an admin, or automatically
--    when an admin approves a schedule_requests row.
CREATE TABLE IF NOT EXISTS schedule_overrides (
  "ID"        SERIAL PRIMARY KEY,
  "UserID"    INT NOT NULL REFERENCES users("ID") ON DELETE CASCADE,
  "Date"      DATE NOT NULL,
  "Status"    VARCHAR(10) NOT NULL CHECK ("Status" IN ('off', 'work')),
  "Note"      TEXT,
  "SetBy"     INT REFERENCES users("ID") ON DELETE SET NULL,
  "CreatedAt" TIMESTAMP DEFAULT NOW(),
  UNIQUE ("UserID", "Date")
);

ALTER TABLE schedule_overrides ENABLE ROW LEVEL SECURITY;
CREATE POLICY "allow_all" ON schedule_overrides FOR ALL USING (true) WITH CHECK (true);

-- 3. Worker-submitted requests to change a specific date, pending
--    admin approval. Approving one upserts a schedule_overrides row.
CREATE TABLE IF NOT EXISTS schedule_requests (
  "ID"               SERIAL PRIMARY KEY,
  "UserID"           INT NOT NULL REFERENCES users("ID") ON DELETE CASCADE,
  "Date"             DATE NOT NULL,
  "RequestedStatus"  VARCHAR(10) NOT NULL CHECK ("RequestedStatus" IN ('off', 'work')),
  "Reason"           TEXT,
  "Status"           VARCHAR(10) NOT NULL DEFAULT 'pending' CHECK ("Status" IN ('pending', 'approved', 'rejected')),
  "CreatedAt"        TIMESTAMP DEFAULT NOW(),
  "ReviewedBy"       INT REFERENCES users("ID") ON DELETE SET NULL,
  "ReviewedAt"       TIMESTAMP
);

ALTER TABLE schedule_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "allow_all" ON schedule_requests FOR ALL USING (true) WITH CHECK (true);
