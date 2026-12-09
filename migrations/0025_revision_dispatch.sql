CREATE TABLE cws_revision_dispatch (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL,
  project_id TEXT NOT NULL,
  revision_id TEXT NOT NULL,
  request_id TEXT NOT NULL,
  actor TEXT NOT NULL COLLATE NOCASE,
  recipient TEXT NOT NULL COLLATE NOCASE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  notify INTEGER NOT NULL CHECK(notify IN (0,1)),
  mail_status TEXT NOT NULL CHECK(mail_status IN ('not_requested','sending','sent','delivered','failed','not_configured')),
  provider_id TEXT,
  acknowledged_at TEXT,
  revoked_at TEXT,
  UNIQUE(company_id,actor,request_id),
  FOREIGN KEY(company_id,project_id,revision_id) REFERENCES app_revisions(tenant_id,project_id,revision_id)
);
CREATE INDEX cws_dispatch_history ON cws_revision_dispatch(company_id,project_id,revision_id,created_at);
CREATE INDEX cws_dispatch_recipient ON cws_revision_dispatch(recipient,expires_at);
