-- A trusted source contract binds derived display boards to canonical state.
-- Existing immutable board versions, revision links and PDF files remain the
-- only publication engine. No planning rows or resource reservations are copied.
CREATE TABLE cws_workboard_sources (
  company_id TEXT NOT NULL,
  board_id TEXT NOT NULL,
  version INTEGER NOT NULL,
  actor TEXT NOT NULL,
  state_version INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('dayplanning','work-stock','work-sequence')),
  source_json TEXT NOT NULL CHECK(json_valid(source_json)),
  request_id TEXT NOT NULL,
  request_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY(company_id,board_id,version),
  UNIQUE(company_id,actor,request_id),
  FOREIGN KEY(company_id,board_id,version) REFERENCES cws_planboard_versions(company_id,board_id,version)
);
CREATE TRIGGER cws_workboard_source_immutable_update BEFORE UPDATE ON cws_workboard_sources
BEGIN SELECT RAISE(ABORT,'WORKBOARD_SOURCE_IMMUTABLE'); END;
CREATE TRIGGER cws_workboard_source_immutable_delete BEFORE DELETE ON cws_workboard_sources
BEGIN SELECT RAISE(ABORT,'WORKBOARD_SOURCE_IMMUTABLE'); END;

ALTER TABLE cws_planboard_deliveries ADD COLUMN workboard_project_recipient INTEGER NOT NULL DEFAULT 0 CHECK(workboard_project_recipient IN (0,1));
