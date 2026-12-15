-- R04 access controls are opt-in. Existing roles, grants and seats are unchanged.
ALTER TABLE cws_memberships ADD COLUMN module_rights_json TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(module_rights_json) AND json_type(module_rights_json)='object');

CREATE TABLE cws_user_groups (
 company_id TEXT NOT NULL REFERENCES cws_companies(id) ON DELETE CASCADE,
 id TEXT NOT NULL,
 name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 100),
 updated_by TEXT NOT NULL,
 updated_at TEXT NOT NULL,
 PRIMARY KEY(company_id,id),
 UNIQUE(company_id,name COLLATE NOCASE)
);
CREATE TABLE cws_user_group_members (
 company_id TEXT NOT NULL,
 group_id TEXT NOT NULL,
 email TEXT NOT NULL COLLATE NOCASE,
 PRIMARY KEY(company_id,group_id,email),
 FOREIGN KEY(company_id,group_id) REFERENCES cws_user_groups(company_id,id) ON DELETE CASCADE,
 FOREIGN KEY(company_id,email) REFERENCES cws_memberships(company_id,email) ON DELETE CASCADE
);
CREATE TABLE cws_project_access_policy (
 company_id TEXT NOT NULL REFERENCES cws_companies(id) ON DELETE CASCADE,
 project_id TEXT NOT NULL,
 auto_revoke INTEGER NOT NULL DEFAULT 0 CHECK(auto_revoke IN(0,1)),
 closed_at TEXT,
 updated_by TEXT NOT NULL,
 updated_at TEXT NOT NULL,
 PRIMARY KEY(company_id,project_id)
);
