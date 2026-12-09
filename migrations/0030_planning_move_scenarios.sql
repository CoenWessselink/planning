CREATE TABLE cws_planning_move_scenarios (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES cws_companies(id),
  owner_email TEXT NOT NULL COLLATE NOCASE,
  base_version INTEGER NOT NULL CHECK (base_version >= 0),
  change_json TEXT NOT NULL CHECK (json_valid(change_json)),
  confirmed_version INTEGER CHECK (confirmed_version = base_version + 1),
  UNIQUE (company_id, owner_email, base_version, change_json)
);
