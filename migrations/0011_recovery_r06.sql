-- Receipts bind a mandatory pre-restore export to the exact current company,
-- actor and state version. The export itself remains a user-owned download.
CREATE TABLE cws_recovery_exports (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES cws_companies(id),
  actor_email TEXT NOT NULL,
  state_version INTEGER NOT NULL,
  checksum TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT
);
CREATE INDEX idx_recovery_exports_company ON cws_recovery_exports(company_id,created_at);
