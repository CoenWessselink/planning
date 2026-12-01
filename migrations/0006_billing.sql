-- Billing starts disabled with no approved commercial prices.
-- Test and live records are explicitly separated; secrets stay in runtime bindings.
CREATE TABLE IF NOT EXISTS cws_billing_config (
  id INTEGER PRIMARY KEY CHECK(id=1),
  enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1)),
  approved INTEGER NOT NULL DEFAULT 0 CHECK(approved IN (0,1)),
  currency TEXT NOT NULL DEFAULT 'EUR' CHECK(currency='EUR'),
  tax_rate_bps INTEGER NOT NULL DEFAULT 2100 CHECK(tax_rate_bps BETWEEN 0 AND 10000),
  seller_json TEXT NOT NULL DEFAULT '{}',
  terms_version TEXT NOT NULL DEFAULT '',
  updated_by TEXT,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT OR IGNORE INTO cws_billing_config(id) VALUES(1);

CREATE TABLE IF NOT EXISTS cws_billing_plans (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  interval TEXT NOT NULL CHECK(interval IN ('month','year')),
  payment_type TEXT NOT NULL CHECK(payment_type IN ('recurring','oneoff')),
  amount_cents INTEGER CHECK(amount_cents BETWEEN 1 AND 10000000),
  seat_limit INTEGER NOT NULL DEFAULT 10 CHECK(seat_limit BETWEEN 1 AND 100000),
  module_ids_json TEXT NOT NULL DEFAULT '["*"]',
  enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN(0,1)),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK(payment_type='oneoff' OR interval='month')
);
INSERT OR IGNORE INTO cws_billing_plans(id,name,interval,payment_type) VALUES
 ('standard-month','CWS Planning maandelijks','month','recurring'),
 ('standard-year','CWS Planning jaarlijks','year','oneoff');

CREATE TABLE IF NOT EXISTS cws_billing_customers (
  company_id TEXT NOT NULL REFERENCES cws_companies(id),
  mode TEXT NOT NULL CHECK(mode IN('test','live')),
  provider_customer_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(company_id,mode),
  UNIQUE(provider_customer_id,mode)
);

CREATE TABLE IF NOT EXISTS cws_billing_orders (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES cws_companies(id),
  created_by TEXT NOT NULL,
  plan_id TEXT NOT NULL,
  plan_snapshot_json TEXT NOT NULL,
  seller_snapshot_json TEXT NOT NULL,
  billing_json TEXT NOT NULL,
  currency TEXT NOT NULL CHECK(currency='EUR'),
  amount_cents INTEGER NOT NULL CHECK(amount_cents>0),
  tax_cents INTEGER NOT NULL CHECK(tax_cents>=0),
  total_cents INTEGER NOT NULL CHECK(total_cents=amount_cents+tax_cents),
  tax_rate_bps INTEGER NOT NULL,
  mode TEXT NOT NULL CHECK(mode IN('test','live')),
  request_key TEXT NOT NULL,
  request_fingerprint TEXT NOT NULL,
  method TEXT NOT NULL,
  sequence_type TEXT NOT NULL CHECK(sequence_type IN('oneoff','first','recurring')),
  terms_version TEXT NOT NULL,
  consent_at TEXT NOT NULL,
  provider_customer_id TEXT,
  provider_attempted_at TEXT,
  provider_key_hash TEXT,
  payment_id TEXT UNIQUE,
  provider_subscription_id TEXT,
  status TEXT NOT NULL DEFAULT 'creating',
  checkout_url TEXT,
  paid_at TEXT,
  access_until TEXT,
  fulfillment_status TEXT NOT NULL DEFAULT 'unfulfilled',
  refunded_cents INTEGER NOT NULL DEFAULT 0,
  chargeback_cents INTEGER NOT NULL DEFAULT 0,
  last_error_code TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(company_id,mode,request_key)
);
CREATE INDEX IF NOT EXISTS idx_billing_orders_company ON cws_billing_orders(company_id,mode,created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_billing_one_open_checkout ON cws_billing_orders(company_id,mode)
 WHERE sequence_type<>'recurring' AND status IN('creating','open','pending','authorized');

CREATE TABLE IF NOT EXISTS cws_billing_subscriptions (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES cws_companies(id),
  mode TEXT NOT NULL CHECK(mode IN('test','live')),
  plan_id TEXT NOT NULL,
  plan_snapshot_json TEXT NOT NULL,
  seller_snapshot_json TEXT NOT NULL,
  billing_json TEXT NOT NULL,
  provider_customer_id TEXT NOT NULL,
  provider_subscription_id TEXT UNIQUE,
  mandate_id TEXT,
  provider_attempted_at TEXT,
  provider_key_hash TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  first_order_id TEXT NOT NULL REFERENCES cws_billing_orders(id),
  access_until TEXT,
  next_payment_date TEXT,
  canceled_at TEXT,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_billing_active_subscription ON cws_billing_subscriptions(company_id,mode) WHERE status IN('pending','creating','active','past_due','suspended');

CREATE TABLE IF NOT EXISTS cws_billing_invoices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id TEXT NOT NULL REFERENCES cws_companies(id),
  order_id TEXT NOT NULL REFERENCES cws_billing_orders(id),
  kind TEXT NOT NULL CHECK(kind IN('invoice','credit')),
  mode TEXT NOT NULL CHECK(mode IN('test','live')),
  source_key TEXT NOT NULL UNIQUE,
  amount_cents INTEGER NOT NULL,
  tax_cents INTEGER NOT NULL,
  total_cents INTEGER NOT NULL,
  snapshot_json TEXT NOT NULL,
  issued_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_billing_invoices_company ON cws_billing_invoices(company_id,issued_at DESC);
CREATE TABLE IF NOT EXISTS cws_billing_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id TEXT,
  order_id TEXT,
  event_type TEXT NOT NULL,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_billing_events_company ON cws_billing_events(company_id,id DESC);
