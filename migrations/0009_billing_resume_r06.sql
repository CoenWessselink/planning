-- A retry keeps its logical order. Prior provider attempts remain addressable
-- by webhook and auditable; invoices and paid orders are never overwritten.
ALTER TABLE cws_billing_orders ADD COLUMN attempt_no INTEGER NOT NULL DEFAULT 1;
ALTER TABLE cws_billing_orders ADD COLUMN resume_key TEXT;
CREATE TABLE cws_billing_attempts (
  order_id TEXT NOT NULL REFERENCES cws_billing_orders(id),
  attempt_no INTEGER NOT NULL,
  company_id TEXT NOT NULL REFERENCES cws_companies(id),
  mode TEXT NOT NULL CHECK(mode IN ('test','live')),
  payment_id TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL,
  method TEXT NOT NULL,
  billing_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(order_id,attempt_no)
);
CREATE INDEX idx_billing_attempts_company ON cws_billing_attempts(company_id,order_id);
CREATE TABLE cws_billing_profiles (
  company_id TEXT PRIMARY KEY REFERENCES cws_companies(id),
  billing_json TEXT NOT NULL DEFAULT '{}',
  updated_by TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
