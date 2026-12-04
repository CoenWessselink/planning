-- A work-package share grants access to one authenticated recipient only.
-- It never creates a company membership or a project grant.
CREATE TABLE cws_planning_shares (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES cws_companies(id),
  assignment_id TEXT NOT NULL,
  project_id TEXT NOT NULL,
  department_id TEXT NOT NULL,
  email TEXT NOT NULL COLLATE NOCASE,
  display_name TEXT NOT NULL DEFAULT '',
  require_confirmation INTEGER NOT NULL DEFAULT 0 CHECK(require_confirmation IN (0,1)),
  status TEXT NOT NULL CHECK(status IN ('shared','pending','accepted','declined','revoked')),
  token_hash TEXT NOT NULL UNIQUE,
  snapshot_json TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  state_version INTEGER NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  responded_at TEXT,
  response_comment TEXT NOT NULL DEFAULT '',
  response_fingerprint TEXT,
  delivery_status TEXT NOT NULL DEFAULT 'not_requested' CHECK(delivery_status IN ('not_requested','not_configured','sending','sent','failed')),
  provider_message_id TEXT,
  revoked_at TEXT
);
CREATE INDEX idx_cws_planning_shares_work ON cws_planning_shares(company_id,assignment_id,created_at);
CREATE INDEX idx_cws_planning_shares_recipient ON cws_planning_shares(company_id,email,status,expires_at);

-- Assert both planning version and current authority inside each transaction.
-- A failed assertion rolls back revocation/creation/confirmation together.
CREATE TABLE cws_planning_share_checks (
  id TEXT PRIMARY KEY,
  allowed INTEGER NOT NULL CONSTRAINT CWS_PLANNING_SHARE_CHANGED CHECK(allowed=1)
);
