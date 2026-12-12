-- A guest grant names one immutable board identity and an existing membership.
CREATE TABLE cws_planboard_guest_views (
  company_id TEXT NOT NULL,
  board_id TEXT NOT NULL,
  first_version INTEGER NOT NULL DEFAULT 1 CHECK(first_version=1),
  email TEXT NOT NULL COLLATE NOCASE,
  granted_by TEXT NOT NULL,
  granted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(company_id,board_id,email),
  FOREIGN KEY(company_id,board_id,first_version) REFERENCES cws_planboard_versions(company_id,board_id,version),
  FOREIGN KEY(company_id,email) REFERENCES cws_memberships(company_id,email) ON DELETE CASCADE
);

CREATE VIEW cws_eligible_planboard_guests AS
SELECT m.company_id,m.email FROM cws_memberships m
WHERE m.active=1 AND m.access_scope='projects' AND EXISTS (
  SELECT 1 FROM cws_project_members p
  WHERE p.company_id=m.company_id AND p.email=m.email AND p.active=1
    AND (p.expires_at IS NULL OR julianday(p.expires_at)>julianday('now'))
);

CREATE INDEX cws_planboard_guest_boards ON cws_planboard_guest_views(company_id,email,board_id);

-- A new project invitation or renewal starts a new period of guest access
-- after a gap. It must not restore board grants from the previous period.
CREATE TRIGGER cws_planboard_guest_new_project BEFORE INSERT ON cws_project_members
WHEN NOT EXISTS (SELECT 1 FROM cws_eligible_planboard_guests WHERE company_id=NEW.company_id AND email=NEW.email)
BEGIN
  DELETE FROM cws_planboard_guest_views WHERE company_id=NEW.company_id AND email=NEW.email;
END;

CREATE TRIGGER cws_planboard_guest_renewed_project BEFORE UPDATE OF active,expires_at ON cws_project_members
WHEN NOT EXISTS (SELECT 1 FROM cws_eligible_planboard_guests WHERE company_id=OLD.company_id AND email=OLD.email)
BEGIN
  DELETE FROM cws_planboard_guest_views WHERE company_id=OLD.company_id AND email=OLD.email;
END;

CREATE TRIGGER cws_planboard_guest_membership_ended AFTER UPDATE OF active,access_scope ON cws_memberships
WHEN OLD.access_scope='projects' AND (NEW.active=0 OR NEW.access_scope<>'projects')
BEGIN
  DELETE FROM cws_planboard_guest_views WHERE company_id=OLD.company_id AND email=OLD.email;
END;
