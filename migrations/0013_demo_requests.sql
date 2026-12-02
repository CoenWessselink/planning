-- Additive lead metadata only. Demo planning and sessions live elsewhere.
CREATE TABLE IF NOT EXISTS cws_demo_requests (
  request_key TEXT PRIMARY KEY,
  enquiry_id TEXT NOT NULL UNIQUE REFERENCES cws_enquiries(id) ON DELETE CASCADE,
  payload_hash TEXT NOT NULL,
  grant_jti TEXT NOT NULL UNIQUE,
  grant_issued_at INTEGER NOT NULL,
  grant_expires_at INTEGER NOT NULL,
  privacy_version TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  CHECK (grant_expires_at = grant_issued_at + 300)
);
CREATE INDEX IF NOT EXISTS cws_demo_requests_created ON cws_demo_requests(created_at DESC);
