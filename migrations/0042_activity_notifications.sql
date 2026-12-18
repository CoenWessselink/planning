-- Task-scoped, in-app notifications. No email queue or additional account access.
CREATE TABLE IF NOT EXISTS cws_activity_notification_rules (
  id TEXT NOT NULL,
  company_id TEXT NOT NULL REFERENCES cws_companies(id),
  assignment_id TEXT NOT NULL,
  field TEXT NOT NULL CHECK(field IN ('status','date','hours','employeeIds','resourceBookings','notes')),
  recipients_json TEXT NOT NULL CHECK(json_valid(recipients_json) AND json_type(recipients_json)='array'),
  channel TEXT NOT NULL DEFAULT 'in_app' CHECK(channel='in_app'),
  active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
  min_audit_id INTEGER NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(company_id,id)
);
CREATE INDEX IF NOT EXISTS idx_activity_rule_scope ON cws_activity_notification_rules(company_id,assignment_id,active);
CREATE TABLE IF NOT EXISTS cws_activity_notification_reads (
  company_id TEXT NOT NULL REFERENCES cws_companies(id),
  recipient_email TEXT NOT NULL COLLATE NOCASE,
  source_key TEXT NOT NULL,
  read_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(company_id,recipient_email,source_key)
);
