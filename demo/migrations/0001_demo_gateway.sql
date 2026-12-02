-- Isolated DEMO_DB: opaque access metadata only, never production app tables.
CREATE TABLE IF NOT EXISTS demo_used_grants (
  jti TEXT PRIMARY KEY,
  enquiry_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  used_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS demo_sessions (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  enquiry_id TEXT NOT NULL,
  selected_sector TEXT CHECK (selected_sector IS NULL OR selected_sector IN ('staalbouwer','aannemer','projectontwikkelaar')),
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS demo_sessions_expiry ON demo_sessions(expires_at);
CREATE INDEX IF NOT EXISTS demo_used_grants_expiry ON demo_used_grants(expires_at);
