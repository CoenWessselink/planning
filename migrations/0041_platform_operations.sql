-- External operational checks are explicitly recorded by an authenticated operator.
-- This registry contains provenance, not database contents, provider credentials or logs.
CREATE TABLE cws_platform_evidence (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK(kind IN ('backup','restore','release','monitor')),
  outcome TEXT NOT NULL CHECK(outcome IN ('pass','fail','unknown')),
  checked_at TEXT NOT NULL,
  recorded_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  actor_email TEXT NOT NULL,
  report_name TEXT NOT NULL,
  report_sha256 TEXT NOT NULL CHECK(length(report_sha256)=64),
  source_commit TEXT,
  summary_json TEXT NOT NULL CHECK(json_valid(summary_json)),
  reason TEXT NOT NULL,
  request_fingerprint TEXT NOT NULL CHECK(length(request_fingerprint)=64)
);
CREATE INDEX cws_platform_evidence_kind_time ON cws_platform_evidence(kind,checked_at DESC,recorded_at DESC);
CREATE TRIGGER cws_platform_evidence_no_update BEFORE UPDATE ON cws_platform_evidence
BEGIN SELECT RAISE(ABORT,'Operational evidence is immutable'); END;
CREATE TRIGGER cws_platform_evidence_no_delete BEFORE DELETE ON cws_platform_evidence
BEGIN SELECT RAISE(ABORT,'Operational evidence is immutable'); END;
