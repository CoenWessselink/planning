-- Sanitized account-level provider measurements. No credentials or raw invoices.
CREATE TABLE cws_provider_observations (
 id TEXT PRIMARY KEY,
 checked_at TEXT NOT NULL,
 recorded_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 actor_email TEXT NOT NULL,
 source_kind TEXT NOT NULL CHECK(source_kind IN('provider-api','provider-invoice')),
 report_name TEXT NOT NULL,
 report_sha256 TEXT NOT NULL CHECK(length(report_sha256)=64),
 services_json TEXT NOT NULL CHECK(json_valid(services_json)),
 reason TEXT NOT NULL,
 request_fingerprint TEXT NOT NULL CHECK(length(request_fingerprint)=64)
);
CREATE INDEX cws_provider_observations_time ON cws_provider_observations(checked_at DESC,recorded_at DESC);
CREATE INDEX cws_provider_observations_actor_time ON cws_provider_observations(actor_email,checked_at DESC,recorded_at DESC);
CREATE TRIGGER cws_provider_observations_no_update BEFORE UPDATE ON cws_provider_observations BEGIN SELECT RAISE(ABORT,'Provider observations are immutable'); END;
CREATE TRIGGER cws_provider_observations_no_delete BEFORE DELETE ON cws_provider_observations BEGIN SELECT RAISE(ABORT,'Provider observations are immutable'); END;
