-- Internal delivery receipts only. Business content remains in its source table.
-- A committed sending claim is never automatically released or retried.
CREATE TABLE IF NOT EXISTS cws_inbox_notifications (
  id TEXT PRIMARY KEY,
  source_kind TEXT NOT NULL CHECK(source_kind IN ('contact','demo','support','support_reply')),
  source_id TEXT NOT NULL,
  recipient TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','sending','sent','failed','not_configured')),
  claim_id TEXT,
  message_id TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  attempted_at TEXT,
  completed_at TEXT,
  UNIQUE(source_kind, source_id)
);
