CREATE TABLE cws_material_links (
  company_id TEXT PRIMARY KEY REFERENCES cws_companies(id),
  link_id TEXT NOT NULL,
  material_company_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','revoked')),
  version INTEGER NOT NULL DEFAULT 1,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE cws_material_resource_links (
  company_id TEXT NOT NULL REFERENCES cws_companies(id),
  planning_resource_id TEXT NOT NULL,
  material_type TEXT NOT NULL,
  material_resource_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('pending','active','uncertain')),
  request_id TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(company_id,planning_resource_id)
);
CREATE TABLE cws_material_authority_checks (
  id TEXT PRIMARY KEY,
  allowed INTEGER NOT NULL CHECK(allowed=1)
);
