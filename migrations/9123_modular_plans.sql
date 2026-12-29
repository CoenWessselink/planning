-- R20. Keep existing rights, agreements, orders, invoices and provider schedules intact.
-- Expired trials stay recorded. A new login or another administrator cannot restart them.
ALTER TABLE cws_companies ADD COLUMN capacity_trial_until TEXT;
ALTER TABLE cws_companies ADD COLUMN planboard_trial_until TEXT;

CREATE TABLE cws_module_changes (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES cws_companies(id),
  subscription_id TEXT NOT NULL REFERENCES cws_billing_subscriptions(id),
  mode TEXT NOT NULL CHECK(mode IN ('test','live')),
  requested_by TEXT NOT NULL,
  requested_at TEXT NOT NULL,
  effective_date TEXT NOT NULL,
  previous_snapshot TEXT NOT NULL,
  next_snapshot TEXT NOT NULL,
  terms_version TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','confirmed','rejected')),
  confirmed_at TEXT
);
CREATE UNIQUE INDEX cws_one_pending_module_change ON cws_module_changes(subscription_id) WHERE status='pending';
CREATE INDEX cws_change_history ON cws_module_changes(company_id,subscription_id,requested_at);

-- Immutable templates, separate from the merchant's existing catalog.
CREATE TABLE cws_modular_offers (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, interval TEXT NOT NULL,
  payment_type TEXT NOT NULL, amount_cents INTEGER NOT NULL,
  seat_limit INTEGER NOT NULL, module_ids_json TEXT NOT NULL, enabled INTEGER NOT NULL CHECK(enabled=0)
);
INSERT INTO cws_modular_offers(id,name,interval,payment_type,amount_cents,seat_limit,module_ids_json,enabled) VALUES
 ('gantt-month','CWS Planning Gantt','month','recurring',3900,5,'["projecten","gantt","instellingen"]',0),
 ('gantt-capacity-month','CWS Planning Gantt + Capaciteit','month','recurring',5400,5,'["projecten","gantt","capaciteit","instellingen"]',0),
 ('gantt-planboard-month','CWS Planning Gantt + Planbord','month','recurring',5400,5,'["projecten","gantt","planbord","instellingen"]',0),
 ('complete-month','CWS Planning Compleet','month','recurring',5900,5,'["projecten","gantt","capaciteit","planbord","instellingen"]',0),
 ('gantt-year','CWS Planning Gantt','year','recurring',39900,5,'["projecten","gantt","instellingen"]',0),
 ('complete-year','CWS Planning Compleet','year','recurring',59900,5,'["projecten","gantt","capaciteit","planbord","instellingen"]',0);
