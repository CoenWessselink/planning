CREATE TABLE IF NOT EXISTS cws_personal_work_records (
  company_id TEXT NOT NULL REFERENCES cws_companies(id),
  employee_email TEXT NOT NULL,
  assignment_id TEXT NOT NULL,
  project_id TEXT NOT NULL,
  request_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('receipt','hours','workorder','issue','scan')),
  minutes INTEGER,
  note TEXT NOT NULL,
  work_fingerprint TEXT NOT NULL,
  recorded_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY(company_id,employee_email,request_id)
);
CREATE INDEX IF NOT EXISTS cws_personal_work_by_assignment ON cws_personal_work_records(company_id,employee_email,project_id,assignment_id,recorded_at);
