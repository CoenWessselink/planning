-- A chain invitation grants neither company membership nor project access.
CREATE TABLE IF NOT EXISTS cws_chain (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES cws_companies(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL,
  email TEXT NOT NULL COLLATE NOCASE,
  display_name TEXT NOT NULL,
  external_company TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  lang TEXT NOT NULL CHECK (lang IN ('nl','en','de')),
  expires_at TEXT,
  revoked_at TEXT,
  revision INTEGER NOT NULL DEFAULT 1,
  observed_version INTEGER NOT NULL,
  tasks_json TEXT NOT NULL CHECK(json_valid(tasks_json)),
  delivery_status TEXT NOT NULL DEFAULT 'sending',
  target_company_id TEXT,
  target_project_id TEXT,
  imported_json TEXT NOT NULL DEFAULT '[]',
  sync_status TEXT NOT NULL DEFAULT '',
  remind_at TEXT,
  changed_at TEXT,
  last_sent TEXT
);
CREATE INDEX IF NOT EXISTS cws_chain_project ON cws_chain(company_id,project_id,created_at);
CREATE INDEX IF NOT EXISTS cws_chain_inbox ON cws_chain(email,created_at);
CREATE INDEX IF NOT EXISTS cws_chain_reminders ON cws_chain(remind_at) WHERE revoked_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS cws_chain_one_partner ON cws_chain(company_id,project_id,email) WHERE revoked_at IS NULL;
CREATE TABLE IF NOT EXISTS cws_chain_events (
  sequence INTEGER PRIMARY KEY AUTOINCREMENT,
  invite_id TEXT NOT NULL REFERENCES cws_chain(id) ON DELETE CASCADE,
  revision INTEGER NOT NULL,
  events_json TEXT NOT NULL CHECK(json_valid(events_json)),
  UNIQUE(invite_id,revision)
);
CREATE TABLE IF NOT EXISTS cws_chain_checks (
  id TEXT PRIMARY KEY,
  allowed INTEGER NOT NULL CONSTRAINT CWS_CHAIN_CHANGED CHECK (allowed=1)
);
