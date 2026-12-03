-- Additive legal evidence and customer data requests. Existing orders are not
-- retrospectively treated as having accepted documents they never received.
CREATE TABLE cws_legal_acceptances (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES cws_companies(id),
  order_id TEXT NOT NULL REFERENCES cws_billing_orders(id),
  attempt_no INTEGER NOT NULL CHECK(attempt_no >= 1),
  package_version TEXT NOT NULL,
  package_sha256 TEXT NOT NULL,
  snapshot_json TEXT NOT NULL,
  accepted_by TEXT NOT NULL,
  accepted_at TEXT NOT NULL,
  UNIQUE(order_id,attempt_no)
);
CREATE INDEX idx_cws_legal_company ON cws_legal_acceptances(company_id,accepted_at);
CREATE TRIGGER cws_legal_acceptance_immutable BEFORE UPDATE ON cws_legal_acceptances
BEGIN SELECT RAISE(ABORT,'CWS_LEGAL_EVIDENCE_IMMUTABLE'); END;
ALTER TABLE cws_billing_orders ADD COLUMN legal_acceptance_id TEXT REFERENCES cws_legal_acceptances(id);

CREATE TABLE cws_data_requests (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES cws_companies(id),
  request_key TEXT NOT NULL,
  request_type TEXT NOT NULL CHECK(request_type IN ('export','switch','delete')),
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'requested' CHECK(status IN ('requested','processing','waiting_customer','completed','withdrawn')),
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  target_at TEXT NOT NULL,
  completed_at TEXT,
  retrieval_until TEXT,
  outcome TEXT NOT NULL DEFAULT '',
  billing_reviewed INTEGER NOT NULL DEFAULT 0 CHECK(billing_reviewed IN(0,1)),
  provider_followup TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL,
  updated_by TEXT NOT NULL,
  UNIQUE(company_id,request_key)
);
CREATE INDEX idx_cws_data_requests_company ON cws_data_requests(company_id,created_at);
CREATE INDEX idx_cws_data_requests_due ON cws_data_requests(status,target_at);
