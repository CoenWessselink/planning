-- Additive company boundaries. The existing internal state and account tables stay intact.
CREATE TABLE IF NOT EXISTS cws_companies (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','active','paused','archived')),
  contact_email TEXT NOT NULL DEFAULT '',
  settings_json TEXT NOT NULL DEFAULT '{}',
  plan_key TEXT NOT NULL DEFAULT 'manual',
  billing_access_until TEXT,
  billing_status TEXT NOT NULL DEFAULT 'manual',
  file_quota_bytes INTEGER NOT NULL DEFAULT 104857600 CHECK(file_quota_bytes BETWEEN 0 AND 10737418240),
  seat_limit INTEGER CHECK(seat_limit IS NULL OR seat_limit BETWEEN 1 AND 100000),
  module_ids_json TEXT NOT NULL DEFAULT '["*"]',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT OR IGNORE INTO cws_companies(id,slug,name,status,plan_key)
VALUES('internal','internal','CWS Planning','active','legacy');

CREATE TABLE IF NOT EXISTS cws_memberships (
  company_id TEXT NOT NULL REFERENCES cws_companies(id),
  email TEXT NOT NULL COLLATE NOCASE,
  display_name TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL CHECK(role IN ('admin','planner','viewer','afdelingsplanner')),
  active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
  department_ids_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(company_id,email)
);
INSERT OR IGNORE INTO cws_memberships(company_id,email,display_name,role,active,department_ids_json)
SELECT 'internal',u.email,COALESCE(u.display_name,u.email),u.role,u.active,
       COALESCE((SELECT json_group_array(department_id) FROM app_user_departments d WHERE lower(d.user_email)=lower(u.email)),'[]')
FROM app_users u;
CREATE INDEX IF NOT EXISTS idx_cws_memberships_email ON cws_memberships(email,active,company_id);
CREATE TRIGGER IF NOT EXISTS trg_cws_memberships_keep_last_admin_update
BEFORE UPDATE OF role,active ON cws_memberships
WHEN OLD.role='admin' AND OLD.active=1 AND (NEW.role<>'admin' OR NEW.active<>1)
 AND (SELECT COUNT(*) FROM cws_memberships WHERE company_id=OLD.company_id AND role='admin' AND active=1)<=1
BEGIN SELECT RAISE(ABORT,'CWS_LAST_ADMIN_REQUIRED'); END;
CREATE TRIGGER IF NOT EXISTS trg_cws_memberships_keep_last_admin_delete
BEFORE DELETE ON cws_memberships
WHEN OLD.role='admin' AND OLD.active=1
 AND (SELECT COUNT(*) FROM cws_memberships WHERE company_id=OLD.company_id AND role='admin' AND active=1)<=1
BEGIN SELECT RAISE(ABORT,'CWS_LAST_ADMIN_REQUIRED'); END;
CREATE TRIGGER IF NOT EXISTS trg_cws_memberships_seat_insert
BEFORE INSERT ON cws_memberships
WHEN NEW.active=1
 AND NOT EXISTS(SELECT 1 FROM cws_memberships WHERE company_id=NEW.company_id AND lower(email)=lower(NEW.email))
 AND (SELECT seat_limit FROM cws_companies WHERE id=NEW.company_id) IS NOT NULL
 AND (SELECT COUNT(*) FROM cws_memberships WHERE company_id=NEW.company_id AND active=1)>=(SELECT seat_limit FROM cws_companies WHERE id=NEW.company_id)
BEGIN SELECT RAISE(ABORT,'CWS_SEAT_LIMIT'); END;
CREATE TRIGGER IF NOT EXISTS trg_cws_memberships_seat_update
BEFORE UPDATE OF active ON cws_memberships
WHEN OLD.active=0 AND NEW.active=1
 AND (SELECT seat_limit FROM cws_companies WHERE id=NEW.company_id) IS NOT NULL
 AND (SELECT COUNT(*) FROM cws_memberships WHERE company_id=NEW.company_id AND active=1)>=(SELECT seat_limit FROM cws_companies WHERE id=NEW.company_id)
BEGIN SELECT RAISE(ABORT,'CWS_SEAT_LIMIT'); END;

CREATE TABLE IF NOT EXISTS cws_invitations (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES cws_companies(id),
  email TEXT NOT NULL COLLATE NOCASE,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('admin','planner','viewer','afdelingsplanner')),
  department_ids_json TEXT NOT NULL DEFAULT '[]',
  token_hash TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','revoked')),
  delivery_status TEXT NOT NULL DEFAULT 'not_sent',
  provider_message_id TEXT,
  expires_at TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  accepted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_cws_invites_company ON cws_invitations(company_id,status,expires_at);

CREATE TABLE IF NOT EXISTS cws_files (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES cws_companies(id),
  object_key TEXT NOT NULL UNIQUE,
  storage_provider TEXT NOT NULL DEFAULT 'd1' CHECK(storage_provider IN ('d1','r2')),
  name TEXT NOT NULL,
  content_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL CHECK(size_bytes BETWEEN 0 AND 20971520),
  sha256 TEXT NOT NULL,
  project_id TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_cws_files_company ON cws_files(company_id,created_at);

CREATE TABLE IF NOT EXISTS cws_file_chunks (
  company_id TEXT NOT NULL,
  file_id TEXT NOT NULL REFERENCES cws_files(id) ON DELETE CASCADE,
  chunk_index INTEGER NOT NULL CHECK(chunk_index>=0),
  chunk_base64 TEXT NOT NULL,
  PRIMARY KEY(company_id,file_id,chunk_index)
);
CREATE TRIGGER IF NOT EXISTS trg_cws_file_quota
BEFORE INSERT ON cws_files
WHEN COALESCE((SELECT SUM(size_bytes) FROM cws_files WHERE company_id=NEW.company_id),0)+NEW.size_bytes>(SELECT file_quota_bytes FROM cws_companies WHERE id=NEW.company_id)
BEGIN SELECT RAISE(ABORT,'CWS_FILE_QUOTA'); END;
