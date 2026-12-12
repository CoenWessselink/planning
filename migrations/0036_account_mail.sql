-- Account messages belong to the same transaction as the event. Never scan
-- existing customers for new notices when installing or replaying this file.
CREATE TABLE IF NOT EXISTS cws_account_mail (
  id INTEGER PRIMARY KEY,
  message_key TEXT NOT NULL UNIQUE DEFAULT (lower(hex(randomblob(16)))),
  company_id TEXT NOT NULL REFERENCES cws_companies(id) ON DELETE CASCADE,
  event TEXT NOT NULL CHECK(event IN ('permissions','reminder','subscription','cancellation','payment_failed')),
  recipient TEXT NOT NULL COLLATE NOCASE,
  source_id TEXT NOT NULL DEFAULT '',
  expected TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','sending','sent','delivered','failed','not_configured','uncertain','cancelled')),
  attempts INTEGER NOT NULL DEFAULT 0,
  attempted_at TEXT,
  next_attempt_at TEXT DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  last_error_code TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS cws_mail_account_page ON cws_account_mail(company_id);
CREATE INDEX IF NOT EXISTS cws_mail_account_due ON cws_account_mail(next_attempt_at,id) WHERE next_attempt_at IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS cws_mail_account_once
  ON cws_account_mail(company_id,event,source_id,expected) WHERE event<>'permissions';
CREATE INDEX IF NOT EXISTS cws_mail_account_permission_queue ON cws_account_mail(company_id,recipient,source_id)
  WHERE event='permissions';

-- Only the verified self-service signup owns this marker. One reminder three
-- days before expiry. The worker rechecks trial, admin and payment state.
CREATE TRIGGER IF NOT EXISTS cws_trial_reminder AFTER INSERT ON cws_companies
WHEN NEW.trial_enabled=1 AND NEW.status='active' AND julianday(NEW.trial_ends_at)>julianday('now')
  AND CASE WHEN json_valid(NEW.settings_json) THEN
    json_extract(NEW.settings_json,'$._signupTrial')=1 AND
    json_extract(NEW.settings_json,'$._welcomeEmail.version')=1 AND
    json_type(NEW.settings_json,'$._welcomeEmail.recipient')='text' END
BEGIN
  INSERT INTO cws_account_mail(company_id,event,recipient,expected,next_attempt_at)
    VALUES(NEW.id,'reminder',json_extract(NEW.settings_json,'$._welcomeEmail.recipient'),NEW.trial_ends_at,
      strftime('%Y-%m-%dT%H:%M:%fZ',NEW.trial_ends_at,'-3 days'));
END;

-- Supersede only unclaimed notices for the same recipient and scope. No
-- attempt is made to release a claim with an unknown transport outcome.
CREATE TRIGGER IF NOT EXISTS cws_mail_permission_superseded BEFORE INSERT ON cws_account_mail
WHEN NEW.event='permissions'
BEGIN
  UPDATE cws_account_mail SET status='cancelled',next_attempt_at=NULL
  WHERE company_id=NEW.company_id AND event='permissions' AND recipient=NEW.recipient
    AND source_id=NEW.source_id AND next_attempt_at IS NOT NULL;
END;
CREATE TRIGGER IF NOT EXISTS cws_mail_member_access
AFTER UPDATE OF active,role,access_scope,department_ids_json ON cws_memberships
WHEN OLD.active<>NEW.active OR OLD.role<>NEW.role OR OLD.access_scope<>NEW.access_scope
  OR OLD.department_ids_json<>NEW.department_ids_json
BEGIN
  INSERT INTO cws_account_mail(company_id,event,recipient,expected)
  VALUES(NEW.company_id,'permissions',NEW.email,CAST(NEW.active AS TEXT));
END;
CREATE TRIGGER IF NOT EXISTS cws_mail_project_access
AFTER UPDATE OF active,role,scope_kind,department_ids_json,expires_at ON cws_project_members
WHEN OLD.active<>NEW.active OR OLD.role<>NEW.role OR OLD.scope_kind<>NEW.scope_kind
  OR OLD.department_ids_json<>NEW.department_ids_json OR OLD.expires_at IS NOT NEW.expires_at
BEGIN
  INSERT INTO cws_account_mail(company_id,event,recipient,source_id,expected)
  VALUES(NEW.company_id,'permissions',NEW.email,NEW.project_id,CAST(NEW.active AS TEXT));
END;

-- A successful payment already issues one invoice email. Only send a failure
-- notice after verification. Retried callbacks for one payment share one key.
CREATE TRIGGER IF NOT EXISTS cws_mail_payment_failed AFTER INSERT ON cws_billing_events
WHEN NEW.event_type='payment_verified' AND json_valid(NEW.metadata_json)
BEGIN
  INSERT INTO cws_account_mail(company_id,event,recipient,source_id,expected)
  SELECT o.company_id,'payment_failed',o.created_by,o.id,o.payment_id FROM cws_billing_orders o
    WHERE o.company_id=NEW.company_id AND o.id=NEW.order_id AND o.mode='live'
      AND o.paid_at IS NULL AND o.status='failed'
      AND o.payment_id=json_extract(NEW.metadata_json,'$.paymentId')
      AND json_extract(NEW.metadata_json,'$.status')='failed'
  ON CONFLICT DO NOTHING;
END;

CREATE TRIGGER IF NOT EXISTS cws_mail_subscription AFTER UPDATE OF status ON cws_billing_subscriptions
WHEN NEW.mode='live' AND OLD.status<>NEW.status AND
  ((NEW.status='active' AND NEW.provider_subscription_id IS NOT NULL AND NEW.canceled_at IS NULL)
    OR (NEW.status='canceled' AND NEW.canceled_at IS NOT NULL))
BEGIN
  INSERT INTO cws_account_mail(company_id,event,recipient,source_id,expected)
  SELECT NEW.company_id,CASE WHEN NEW.status='active' THEN 'subscription' ELSE 'cancellation' END,
    o.created_by,NEW.id,NEW.status FROM cws_billing_orders o
    WHERE o.company_id=NEW.company_id AND o.id=NEW.first_order_id AND o.mode='live'
  ON CONFLICT DO NOTHING;
END;
