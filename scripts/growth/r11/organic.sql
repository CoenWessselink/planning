-- First-party aggregate only. No account IDs, payment amounts, IP, query strings or GA IDs.
CREATE TABLE IF NOT EXISTS cws_organic_paid_daily (
  paid_day TEXT NOT NULL,
  landing TEXT NOT NULL CHECK (length(landing) BETWEEN 1 AND 160 AND landing NOT GLOB '*[^a-z0-9/-]*'),
  purchases INTEGER NOT NULL CHECK (purchases > 0),
  PRIMARY KEY(paid_day,landing)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS cws_organic_seen (
  digest TEXT PRIMARY KEY NOT NULL CHECK (length(digest)=64),
  expires_at INTEGER NOT NULL
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS cws_organic_expiry ON cws_organic_seen(expires_at);
