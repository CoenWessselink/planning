-- Extend only the isolated demo gateway's sector allowlist. Wrangler applies
-- this migration transactionally. Existing sessions, token hashes, grant
-- replay records and expiry timestamps are retained without modification.
-- No production planning database or customer project data is involved.
CREATE TABLE demo_sessions_expanded (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  enquiry_id TEXT NOT NULL,
  selected_sector TEXT CHECK (
    selected_sector IS NULL OR selected_sector IN (
      'staalbouwer','aannemer','projectontwikkelaar',
      'installateur','machinebouwer','interieurbouwer','prefab',
      'dak-gevel','infra','engineering','onderhoud'
    )
  ),
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
INSERT INTO demo_sessions_expanded
  (id,token_hash,enquiry_id,selected_sector,created_at,expires_at,updated_at)
SELECT id,token_hash,enquiry_id,selected_sector,created_at,expires_at,updated_at
FROM demo_sessions;
DROP TABLE demo_sessions;
ALTER TABLE demo_sessions_expanded RENAME TO demo_sessions;
CREATE INDEX demo_sessions_expiry ON demo_sessions(expires_at);
