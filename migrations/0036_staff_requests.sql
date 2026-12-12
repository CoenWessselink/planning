-- Decisions are never accepted as part of a client-supplied planning snapshot.
CREATE TABLE IF NOT EXISTS cws_staff_requests (
  company_id TEXT NOT NULL REFERENCES cws_companies(id) ON DELETE CASCADE,
  assignment_id TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK(revision > 0),
  project_id TEXT NOT NULL,
  department_id TEXT NOT NULL,
  request_digest TEXT NOT NULL,
  planning_version INTEGER NOT NULL,
  outcome TEXT NOT NULL CHECK(outcome IN ('submitted','approved','rejected','withdrawn')),
  actor TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT '' CHECK(length(reason) <= 500),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY(company_id, assignment_id, revision)
);
