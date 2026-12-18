-- Board membership never creates or upgrades company/project membership.
CREATE TABLE cws_board_invitations (
 id TEXT PRIMARY KEY,
 company_id TEXT NOT NULL REFERENCES cws_companies(id),
 board_id TEXT NOT NULL,
 first_version INTEGER NOT NULL,
 email TEXT NOT NULL COLLATE NOCASE,
 display_name TEXT NOT NULL,
 role TEXT NOT NULL CHECK(role IN ('viewer','planner','admin')),
 scope_json TEXT NOT NULL CHECK(json_valid(scope_json)),
 token_hash TEXT NOT NULL UNIQUE,
 expires_at TEXT NOT NULL,
 access_expires_at TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','revoked')),
 delivery_status TEXT NOT NULL DEFAULT 'not_requested' CHECK(delivery_status IN ('not_requested','sending','sent','failed','uncertain','not_configured')),
 personal_message TEXT NOT NULL DEFAULT '',
 language TEXT NOT NULL DEFAULT 'nl' CHECK(language IN ('nl','en','de')),
 created_by TEXT NOT NULL,
 created_at TEXT NOT NULL,
 accepted_at TEXT,
 revoked_at TEXT,
 request_id TEXT NOT NULL,
 request_hash TEXT NOT NULL,
 UNIQUE(company_id,created_by,request_id),
 FOREIGN KEY(company_id,board_id,first_version) REFERENCES cws_planboard_versions(company_id,board_id,version)
);
CREATE INDEX idx_cws_board_invitations_company ON cws_board_invitations(company_id,board_id,created_at);
CREATE TABLE cws_board_participants (
 company_id TEXT NOT NULL REFERENCES cws_companies(id),
 board_id TEXT NOT NULL,
 email TEXT NOT NULL COLLATE NOCASE,
 role TEXT NOT NULL CHECK(role IN ('viewer','planner','admin')),
 invitation_id TEXT NOT NULL REFERENCES cws_board_invitations(id),
 scope_json TEXT NOT NULL CHECK(json_valid(scope_json)),
 expires_at TEXT NOT NULL,
 active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
 membership_required INTEGER NOT NULL DEFAULT 0 CHECK(membership_required IN (0,1)),
 granted_by TEXT NOT NULL,
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL,
 PRIMARY KEY(company_id,board_id,email)
);
