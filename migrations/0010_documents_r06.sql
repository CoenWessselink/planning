-- Additive document metadata. Existing files retain company-wide visibility.
ALTER TABLE cws_files ADD COLUMN revision TEXT NOT NULL DEFAULT '';
ALTER TABLE cws_files ADD COLUMN category TEXT NOT NULL DEFAULT 'overig';
ALTER TABLE cws_files ADD COLUMN audience TEXT NOT NULL DEFAULT 'company' CHECK(audience IN ('company','project','admins'));
ALTER TABLE cws_files ADD COLUMN reader_emails_json TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(reader_emails_json));
ALTER TABLE cws_files ADD COLUMN project_label TEXT NOT NULL DEFAULT '';
ALTER TABLE cws_files ADD COLUMN metadata_version INTEGER NOT NULL DEFAULT 1 CHECK(metadata_version>=1);
ALTER TABLE cws_files ADD COLUMN updated_at TEXT;
ALTER TABLE cws_files ADD COLUMN updated_by TEXT;
CREATE INDEX IF NOT EXISTS idx_cws_files_project_category ON cws_files(company_id,project_id,category,created_at);
