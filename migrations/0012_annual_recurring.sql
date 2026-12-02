-- Permit annual recurring plans without rewriting existing commercial history.
-- No table references cws_billing_plans: orders/subscriptions retain plan IDs
-- and immutable snapshots. Keep foreign_keys enabled throughout this rebuild.
CREATE TABLE cws_billing_plans_annual (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  interval TEXT NOT NULL CHECK(interval IN ('month','year')),
  payment_type TEXT NOT NULL CHECK(payment_type IN ('recurring','oneoff')),
  amount_cents INTEGER CHECK(amount_cents BETWEEN 1 AND 10000000),
  seat_limit INTEGER NOT NULL DEFAULT 5 CHECK(seat_limit BETWEEN 1 AND 100000),
  module_ids_json TEXT NOT NULL DEFAULT '["*"]',
  enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN(0,1)),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO cws_billing_plans_annual(id,name,interval,payment_type,amount_cents,seat_limit,module_ids_json,enabled,updated_at)
  SELECT id,name,interval,payment_type,amount_cents,seat_limit,module_ids_json,enabled,updated_at FROM cws_billing_plans;
DROP TABLE cws_billing_plans;
ALTER TABLE cws_billing_plans_annual RENAME TO cws_billing_plans;

-- Adopt the approved five-account monthly/annual defaults only for the
-- recognizable, disabled built-ins. Preserve prices, approval/enable flags,
-- custom plans, enabled offers, custom seats/modules and all paid snapshots.
-- The production built-ins may already have been explicitly set to five seats.
UPDATE cws_billing_plans SET seat_limit=5,payment_type='recurring',updated_at=CURRENT_TIMESTAMP
  WHERE enabled=0 AND seat_limit IN(5,10) AND module_ids_json='["*"]'
    AND ((id='standard-month' AND name='CWS Planning maandelijks' AND interval='month' AND payment_type='recurring')
      OR (id='standard-year' AND name='CWS Planning jaarlijks' AND interval='year' AND payment_type='oneoff'));

-- Service periods and provider event order must not depend on callback arrival
-- time. Historical invoices are immutable; do not infer/backfill their dates.
ALTER TABLE cws_billing_orders ADD COLUMN access_from TEXT;
ALTER TABLE cws_billing_orders ADD COLUMN provider_created_at TEXT;
