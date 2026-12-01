-- R06 adds management records without replacing existing planning or accounts.
ALTER TABLE cws_companies ADD COLUMN trial_starts_at TEXT;
ALTER TABLE cws_companies ADD COLUMN trial_ends_at TEXT;
ALTER TABLE cws_companies ADD COLUMN trial_enabled INTEGER NOT NULL DEFAULT 0 CHECK(trial_enabled IN (0,1));
ALTER TABLE cws_memberships ADD COLUMN last_seen_at TEXT;
ALTER TABLE cws_invitations ADD COLUMN personal_message TEXT NOT NULL DEFAULT '';
ALTER TABLE cws_invitations ADD COLUMN initial_owner INTEGER NOT NULL DEFAULT 0 CHECK(initial_owner IN (0,1));

CREATE TABLE cws_company_admin (
  company_id TEXT PRIMARY KEY REFERENCES cws_companies(id),
  contacts_json TEXT NOT NULL DEFAULT '[]',
  notes TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_by TEXT NOT NULL
);
CREATE TABLE cws_support_tickets (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES cws_companies(id),
  subject TEXT NOT NULL,
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','in_progress','waiting','resolved')),
  priority TEXT NOT NULL DEFAULT 'normal' CHECK(priority IN ('low','normal','high')),
  assignee_email TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_cws_support_company ON cws_support_tickets(company_id,updated_at);
CREATE TABLE cws_support_notes (
  id TEXT PRIMARY KEY,
  ticket_id TEXT NOT NULL REFERENCES cws_support_tickets(id),
  body TEXT NOT NULL,
  internal INTEGER NOT NULL DEFAULT 1 CHECK(internal IN (0,1)),
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE cws_support_consents (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES cws_companies(id),
  granted_by TEXT NOT NULL,
  reason TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE cws_support_sessions (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES cws_companies(id),
  consent_id TEXT NOT NULL REFERENCES cws_support_consents(id),
  actor_email TEXT NOT NULL,
  reason TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  ended_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_cws_support_sessions ON cws_support_sessions(actor_email,company_id,expires_at);
