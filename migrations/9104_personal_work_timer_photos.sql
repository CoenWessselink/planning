-- Server-owned timers and private, original fault photos. Existing work logs remain intact.
ALTER TABLE cws_personal_work_records ADD COLUMN seconds INTEGER CHECK(seconds IS NULL OR seconds BETWEEN 0 AND 86400);

CREATE TABLE cws_personal_work_timers (
  company_id TEXT NOT NULL REFERENCES cws_companies(id),
  employee_email TEXT NOT NULL,
  assignment_id TEXT NOT NULL,
  project_id TEXT NOT NULL,
  work_fingerprint TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('idle','running','paused')),
  elapsed_ms INTEGER NOT NULL DEFAULT 0 CHECK(elapsed_ms>=0),
  started_at_ms INTEGER,
  version INTEGER NOT NULL CHECK(version>=1),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CHECK((status='running' AND started_at_ms IS NOT NULL) OR (status<>'running' AND started_at_ms IS NULL)),
  PRIMARY KEY(company_id,employee_email,assignment_id)
);
CREATE UNIQUE INDEX cws_personal_work_one_running ON cws_personal_work_timers(company_id,employee_email) WHERE status='running';

CREATE TABLE cws_personal_work_timer_commands (
  company_id TEXT NOT NULL REFERENCES cws_companies(id),
  employee_email TEXT NOT NULL,
  request_id TEXT NOT NULL,
  assignment_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK(action IN ('start','pause','resume','stop','reset')),
  work_fingerprint TEXT NOT NULL,
  base_version INTEGER NOT NULL,
  recorded_seconds INTEGER NOT NULL DEFAULT 0 CHECK(recorded_seconds BETWEEN 0 AND 86400),
  recorded_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY(company_id,employee_email,request_id)
);
CREATE TABLE cws_personal_work_checks(id TEXT PRIMARY KEY,allowed INTEGER NOT NULL CHECK(allowed=1));

CREATE TABLE cws_personal_work_attachments (
  company_id TEXT NOT NULL REFERENCES cws_companies(id),
  employee_email TEXT NOT NULL,
  request_id TEXT NOT NULL,
  file_id TEXT NOT NULL UNIQUE REFERENCES cws_files(id),
  PRIMARY KEY(company_id,employee_email,request_id),
  FOREIGN KEY(company_id,employee_email,request_id) REFERENCES cws_personal_work_records(company_id,employee_email,request_id)
);
CREATE TRIGGER cws_personal_work_photo_update BEFORE UPDATE OF
  id,company_id,object_key,storage_provider,content_type,size_bytes,sha256,project_id,created_by,audience,reader_emails_json ON cws_files
WHEN EXISTS(SELECT 1 FROM cws_personal_work_attachments WHERE file_id=OLD.id)
BEGIN SELECT RAISE(ABORT,'PERSONAL_WORK_PHOTO_IMMUTABLE'); END;
CREATE TRIGGER cws_personal_work_photo_delete BEFORE DELETE ON cws_files
WHEN EXISTS(SELECT 1 FROM cws_personal_work_attachments WHERE file_id=OLD.id)
BEGIN SELECT RAISE(ABORT,'PERSONAL_WORK_PHOTO_IMMUTABLE'); END;
