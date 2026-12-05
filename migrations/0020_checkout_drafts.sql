-- Anonymous checkout intake expires independently of customer and order history.
-- The random key carried by the browser is never stored alongside the sealed draft.
CREATE TABLE cws_checkout_drafts (
  lookup_hash TEXT PRIMARY KEY,
  sealed_billing TEXT,
  plan_id TEXT NOT NULL,
  company_id TEXT REFERENCES cws_companies(id) ON DELETE CASCADE,
  mode TEXT CHECK(mode IN ('test','live')),
  order_id TEXT REFERENCES cws_billing_orders(id) ON DELETE CASCADE,
  origin_bucket TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX cws_checkout_drafts_expiry ON cws_checkout_drafts(expires_at);
CREATE INDEX cws_checkout_drafts_origin ON cws_checkout_drafts(origin_bucket,expires_at);
