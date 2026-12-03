-- Project access is additive. Existing company memberships retain their scope.
ALTER TABLE cws_memberships ADD COLUMN access_scope TEXT NOT NULL DEFAULT 'company' CHECK(access_scope IN ('company','projects'));
ALTER TABLE cws_invitations ADD COLUMN project_id TEXT NOT NULL DEFAULT '';
ALTER TABLE cws_invitations ADD COLUMN project_role TEXT NOT NULL DEFAULT 'viewer' CHECK(project_role IN ('viewer','member','planner','manager'));
ALTER TABLE cws_invitations ADD COLUMN scope_kind TEXT NOT NULL DEFAULT 'project' CHECK(scope_kind IN ('project','departments','own'));
ALTER TABLE cws_invitations ADD COLUMN access_expires_at TEXT;
ALTER TABLE cws_invitations ADD COLUMN external_company TEXT NOT NULL DEFAULT '';

CREATE TABLE cws_project_members (
  company_id TEXT NOT NULL,
  project_id TEXT NOT NULL CHECK(length(trim(project_id)) BETWEEN 1 AND 160),
  email TEXT NOT NULL COLLATE NOCASE,
  display_name TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL CHECK(role IN ('viewer','member','planner','manager')),
  scope_kind TEXT NOT NULL DEFAULT 'project' CHECK(scope_kind IN ('project','departments','own')),
  department_ids_json TEXT NOT NULL DEFAULT '[]',
  expires_at TEXT,
  external_company TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
  created_by TEXT NOT NULL,
  updated_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(company_id,project_id,email),
  FOREIGN KEY(company_id,email) REFERENCES cws_memberships(company_id,email),
  CHECK(role<>'manager' OR scope_kind='project')
);
CREATE INDEX idx_cws_project_members_identity ON cws_project_members(company_id,email,active,expires_at);
CREATE INDEX idx_cws_project_invites ON cws_invitations(company_id,project_id,status,expires_at);

-- A write transaction uses this named constraint to assert that the authority
-- snapshot is still current. The assertion row is deleted in the same batch;
-- a failure rolls back the planning, commit and chunks together.
CREATE TABLE cws_project_authority_checks (
  id TEXT PRIMARY KEY,
  allowed INTEGER NOT NULL CONSTRAINT CWS_PROJECT_AUTHORITY_CHANGED CHECK(allowed=1)
);

-- Invitations reserve one seat per unique recipient, across all projects.
-- Enforce inside SQLite too: two concurrent requests cannot take the last seat.
CREATE TRIGGER trg_cws_invitations_seat_insert
BEFORE INSERT ON cws_invitations
WHEN NEW.status='pending' AND julianday(NEW.expires_at)>julianday('now')
 AND (NEW.access_expires_at IS NULL OR julianday(NEW.access_expires_at)>julianday('now'))
 AND NOT EXISTS(SELECT 1 FROM cws_memberships WHERE company_id=NEW.company_id AND lower(email)=lower(NEW.email) AND active=1)
 AND (SELECT seat_limit FROM cws_companies WHERE id=NEW.company_id) IS NOT NULL
 AND (
   (SELECT COUNT(*) FROM cws_memberships WHERE company_id=NEW.company_id AND active=1)
   + (SELECT COUNT(DISTINCT lower(i.email)) FROM cws_invitations i WHERE i.company_id=NEW.company_id AND i.status='pending'
      AND julianday(i.expires_at)>julianday('now') AND (i.access_expires_at IS NULL OR julianday(i.access_expires_at)>julianday('now')) AND lower(i.email)<>lower(NEW.email)
      AND NOT EXISTS(SELECT 1 FROM cws_memberships m WHERE m.company_id=i.company_id AND lower(m.email)=lower(i.email) AND m.active=1))
 ) >= (SELECT seat_limit FROM cws_companies WHERE id=NEW.company_id)
BEGIN SELECT RAISE(ABORT,'CWS_SEAT_LIMIT'); END;

DROP TRIGGER trg_cws_memberships_seat_insert;
CREATE TRIGGER trg_cws_memberships_seat_insert
BEFORE INSERT ON cws_memberships
WHEN NEW.active=1
 AND NOT EXISTS(SELECT 1 FROM cws_memberships WHERE company_id=NEW.company_id AND lower(email)=lower(NEW.email))
 AND (SELECT seat_limit FROM cws_companies WHERE id=NEW.company_id) IS NOT NULL
 AND (
   (SELECT COUNT(*) FROM cws_memberships WHERE company_id=NEW.company_id AND active=1)
   + (SELECT COUNT(DISTINCT lower(i.email)) FROM cws_invitations i WHERE i.company_id=NEW.company_id AND i.status='pending'
      AND julianday(i.expires_at)>julianday('now') AND (i.access_expires_at IS NULL OR julianday(i.access_expires_at)>julianday('now')) AND lower(i.email)<>lower(NEW.email)
      AND NOT EXISTS(SELECT 1 FROM cws_memberships m WHERE m.company_id=i.company_id AND lower(m.email)=lower(i.email) AND m.active=1))
 ) >= (SELECT seat_limit FROM cws_companies WHERE id=NEW.company_id)
BEGIN SELECT RAISE(ABORT,'CWS_SEAT_LIMIT'); END;

DROP TRIGGER trg_cws_memberships_seat_update;
CREATE TRIGGER trg_cws_memberships_seat_update
BEFORE UPDATE OF active ON cws_memberships
WHEN OLD.active=0 AND NEW.active=1
 AND (SELECT seat_limit FROM cws_companies WHERE id=NEW.company_id) IS NOT NULL
 AND (
   (SELECT COUNT(*) FROM cws_memberships WHERE company_id=NEW.company_id AND active=1)
   + (SELECT COUNT(DISTINCT lower(i.email)) FROM cws_invitations i WHERE i.company_id=NEW.company_id AND i.status='pending'
      AND julianday(i.expires_at)>julianday('now') AND (i.access_expires_at IS NULL OR julianday(i.access_expires_at)>julianday('now')) AND lower(i.email)<>lower(NEW.email)
      AND NOT EXISTS(SELECT 1 FROM cws_memberships m WHERE m.company_id=i.company_id AND lower(m.email)=lower(i.email) AND m.active=1))
 ) >= (SELECT seat_limit FROM cws_companies WHERE id=NEW.company_id)
BEGIN SELECT RAISE(ABORT,'CWS_SEAT_LIMIT'); END;
