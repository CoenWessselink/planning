-- New Planning service messages are opt-in. Applying this migration, or
-- deploying the worker, does not enrol a database or backfill old messages.
CREATE TABLE IF NOT EXISTS cws_service_mail_switch (
  id INTEGER PRIMARY KEY CHECK(id=1),
  enabled_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS cws_service_mail (
  id INTEGER PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES cws_companies(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK(kind IN('trial','reminder','subscription','payment_failed','cancellation','permissions')),
  source_key TEXT NOT NULL,
  project_id TEXT,
  recipient TEXT COLLATE NOCASE NOT NULL,
  due_at TEXT DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK(status IN('pending','sending','sent','delivered','failed','not_configured','cancelled')),
  attempts INTEGER NOT NULL DEFAULT 0,
  attempted_at TEXT,
  claim_id TEXT,
  provider_message_id TEXT,
  error_code TEXT
);
CREATE INDEX IF NOT EXISTS cws_service_mail_due ON cws_service_mail(status,due_at);
CREATE INDEX IF NOT EXISTS cws_mail_service_page ON cws_service_mail(company_id,id);
CREATE INDEX IF NOT EXISTS cws_service_mail_source ON cws_service_mail(company_id,kind,source_key);
CREATE INDEX IF NOT EXISTS cws_service_mail_member ON cws_service_mail(company_id,kind,recipient,id);
CREATE TRIGGER IF NOT EXISTS cws_service_mail_off AFTER DELETE ON cws_service_mail_switch
BEGIN
  UPDATE cws_service_mail SET status='cancelled' WHERE status IN('pending','failed','not_configured');
END;

-- A self-service signup already receives a welcome email. The trial notice
-- is included there. Schedule just one reminder for the verified owner.
CREATE TRIGGER IF NOT EXISTS cws_trial_signup AFTER INSERT ON cws_companies
WHEN NEW.trial_enabled=1 AND NEW.status='active' AND json_valid(NEW.settings_json)
 AND EXISTS(SELECT 1 FROM cws_service_mail_switch)
BEGIN
  INSERT INTO cws_service_mail(company_id,kind,source_key,recipient,due_at)
    SELECT NEW.id,'reminder',NEW.trial_ends_at,json_extract(NEW.settings_json,'$._welcomeEmail.recipient'),
      strftime('%Y-%m-%dT%H:%M:%fZ',NEW.trial_ends_at,'-3 days')
    WHERE json_extract(NEW.settings_json,'$._welcomeEmail.version')=1
      AND json_type(NEW.settings_json,'$._welcomeEmail.recipient')='text'
      AND julianday(NEW.trial_ends_at)-julianday(NEW.trial_starts_at)>4;
END;
CREATE TRIGGER IF NOT EXISTS cws_trial_change AFTER UPDATE OF trial_enabled,trial_starts_at,trial_ends_at ON cws_companies
WHEN (OLD.trial_enabled<>NEW.trial_enabled OR OLD.trial_starts_at IS NOT NEW.trial_starts_at
  OR OLD.trial_ends_at IS NOT NEW.trial_ends_at) AND EXISTS(SELECT 1 FROM cws_service_mail_switch)
BEGIN
  UPDATE cws_service_mail SET status='cancelled'
    WHERE company_id=NEW.id AND kind IN('trial','reminder') AND status IN('pending','failed','not_configured');
  INSERT INTO cws_service_mail(company_id,kind,source_key,recipient,due_at)
    SELECT NEW.id,'trial',NEW.trial_ends_at,m.email,
      strftime('%Y-%m-%dT%H:%M:%fZ',max(julianday('now'),julianday(NEW.trial_starts_at)))
    FROM cws_memberships m WHERE m.company_id=NEW.id AND m.active=1 AND m.role='admin'
      AND m.access_scope='company' AND m.last_seen_at IS NOT NULL AND NEW.trial_enabled=1
      AND NEW.status='active' AND NEW.billing_access_until IS NULL
      AND julianday(NEW.trial_ends_at)>max(julianday('now'),julianday(NEW.trial_starts_at))
    ORDER BY m.created_at,m.email LIMIT 1;
END;
-- One reminder three days before the end. Short trials never receive two
-- messages at once. A changed end date cancels the previous schedule.
CREATE TRIGGER IF NOT EXISTS cws_trial_reminder AFTER INSERT ON cws_service_mail WHEN NEW.kind='trial'
BEGIN
  INSERT INTO cws_service_mail(company_id,kind,source_key,recipient,due_at)
    SELECT NEW.company_id,'reminder',NEW.source_key,NEW.recipient,
      strftime('%Y-%m-%dT%H:%M:%fZ',NEW.source_key,'-3 days')
    WHERE julianday(NEW.source_key)-julianday(NEW.due_at)>4;
END;

-- Queue only from verified payment evidence. Exclude an old payment on
-- callback replay, including the first time a pre-activation order fails.
CREATE TRIGGER IF NOT EXISTS cws_service_payment AFTER INSERT ON cws_billing_events
WHEN NEW.event_type='payment_verified' AND json_valid(NEW.metadata_json)
 AND EXISTS(SELECT 1 FROM cws_service_mail_switch)
BEGIN
  INSERT INTO cws_service_mail(company_id,kind,source_key,recipient)
    SELECT o.company_id,'payment_failed',o.payment_id,o.created_by
    FROM cws_billing_orders o JOIN cws_service_mail_switch s ON s.id=1
    WHERE o.company_id=NEW.company_id AND o.id=NEW.order_id AND o.mode='live'
      AND o.paid_at IS NULL AND o.status='failed' AND json_extract(NEW.metadata_json,'$.status')='failed'
      AND o.payment_id=json_extract(NEW.metadata_json,'$.paymentId')
      AND julianday(COALESCE(o.provider_created_at,o.created_at))>=julianday(s.enabled_at)
      AND NOT EXISTS(SELECT 1 FROM cws_service_mail q WHERE q.company_id=o.company_id
        AND q.kind='payment_failed' AND q.source_key=o.payment_id);
END;
CREATE TRIGGER IF NOT EXISTS cws_service_subscription AFTER UPDATE OF provider_subscription_id,status,canceled_at ON cws_billing_subscriptions
WHEN NEW.mode='live' AND EXISTS(SELECT 1 FROM cws_service_mail_switch)
 AND ((NEW.provider_subscription_id IS NOT NULL AND NEW.status='active' AND NEW.canceled_at IS NULL
      AND (OLD.provider_subscription_id IS NULL OR OLD.status IN('pending','creating')))
    OR (OLD.canceled_at IS NULL AND NEW.canceled_at IS NOT NULL AND NEW.status='canceled'))
BEGIN
  INSERT INTO cws_service_mail(company_id,kind,source_key,recipient)
    SELECT NEW.company_id,CASE WHEN NEW.canceled_at IS NULL THEN 'subscription' ELSE 'cancellation' END,
      NEW.id,o.created_by
    FROM cws_billing_orders o WHERE o.company_id=NEW.company_id AND o.mode='live' AND o.id=NEW.first_order_id
      AND NOT EXISTS(SELECT 1 FROM cws_service_mail q WHERE q.company_id=NEW.company_id
        AND q.kind = CASE WHEN NEW.canceled_at IS NULL THEN 'subscription' ELSE 'cancellation' END AND q.source_key=NEW.id);
END;

-- Never send a grant to an arbitrary newly entered address. Only announce
-- changes to a known member. No department, client or project data in mail.
CREATE TRIGGER IF NOT EXISTS cws_service_access AFTER UPDATE OF access_version ON cws_memberships
WHEN OLD.access_version<>'' AND OLD.access_version<>NEW.access_version AND NEW.active=1
 AND NEW.last_seen_at IS NOT NULL AND EXISTS(SELECT 1 FROM cws_service_mail_switch)
BEGIN
  INSERT INTO cws_service_mail(company_id,kind,source_key,recipient)
    VALUES(NEW.company_id,'permissions',NEW.access_version,NEW.email);
END;
CREATE TRIGGER IF NOT EXISTS cws_service_project_access AFTER UPDATE OF role,scope_kind,department_ids_json,expires_at,active ON cws_project_members
WHEN NEW.active=1 AND (OLD.role<>NEW.role OR OLD.scope_kind<>NEW.scope_kind
  OR OLD.department_ids_json<>NEW.department_ids_json OR OLD.expires_at IS NOT NEW.expires_at OR OLD.active<>NEW.active)
 AND EXISTS(SELECT 1 FROM cws_service_mail_switch)
BEGIN
  INSERT INTO cws_service_mail(company_id,kind,source_key,recipient,project_id)
    SELECT NEW.company_id,'permissions',m.access_version,m.email,NEW.project_id FROM cws_memberships m
      WHERE m.company_id=NEW.company_id AND m.email=NEW.email AND m.active=1 AND m.last_seen_at IS NOT NULL;
END;
CREATE TRIGGER IF NOT EXISTS cws_service_access_latest AFTER INSERT ON cws_service_mail WHEN NEW.kind='permissions'
BEGIN
  UPDATE cws_service_mail SET status='cancelled' WHERE company_id=NEW.company_id AND recipient=NEW.recipient
    AND kind='permissions' AND id<NEW.id AND status IN('pending','failed','not_configured');
END;

-- This view is used both in the atomic claim and immediately before delivery.
-- A pending company may still be renewing or making its first payment.
CREATE VIEW IF NOT EXISTS cws_eligible_service_mail AS
SELECT q.id,q.company_id,q.kind,q.recipient,q.due_at,q.status,q.claim_id,q.attempts,
  c.name AS company_name,c.trial_ends_at,b.access_until
FROM cws_service_mail q
JOIN cws_service_mail_switch s ON s.id=1
JOIN cws_companies c ON c.id=q.company_id AND c.status IN('pending','active')
JOIN cws_memberships m ON m.company_id=q.company_id AND m.email=q.recipient AND m.active=1 AND m.platform_suspended=0
LEFT JOIN cws_billing_subscriptions b ON b.company_id=q.company_id AND b.id=q.source_key
  AND b.mode='live' AND q.kind IN('subscription','cancellation')
WHERE julianday(q.created_at)>=julianday(s.enabled_at)
  AND (q.kind IN('trial','reminder') OR julianday(q.created_at)>julianday('now','-1 day'))
  AND CASE
    WHEN q.kind='permissions' THEN m.access_version=q.source_key AND m.last_seen_at IS NOT NULL AND c.status='active'
      AND NOT EXISTS(SELECT 1 FROM cws_service_mail newer WHERE newer.company_id=q.company_id
        AND newer.kind='permissions' AND newer.recipient=q.recipient AND newer.id>q.id)
      AND (q.project_id IS NULL OR EXISTS(SELECT 1 FROM cws_project_members p
        WHERE p.company_id=q.company_id AND p.email=q.recipient AND p.project_id=q.project_id
          AND p.active=1 AND (p.expires_at IS NULL OR julianday(p.expires_at)>julianday('now'))))
    WHEN m.role<>'admin' OR m.access_scope<>'company' THEN 0
    WHEN q.kind IN('trial','reminder') THEN c.status='active' AND c.trial_enabled=1 AND c.billing_access_until IS NULL
      AND c.trial_ends_at=q.source_key AND julianday(c.trial_starts_at)<=julianday('now')
      AND julianday(c.trial_ends_at)>julianday('now')
    WHEN q.kind='subscription' THEN b.provider_subscription_id IS NOT NULL AND b.status='active' AND b.canceled_at IS NULL
    WHEN q.kind='cancellation' THEN b.status='canceled' AND b.canceled_at IS NOT NULL
    WHEN q.kind='payment_failed' THEN EXISTS(SELECT 1 FROM cws_billing_orders o
      WHERE o.company_id=q.company_id AND o.mode='live' AND o.payment_id=q.source_key
        AND o.created_by=q.recipient AND o.paid_at IS NULL AND o.status='failed'
        AND (o.sequence_type<>'recurring' OR EXISTS(SELECT 1 FROM cws_billing_subscriptions sub
          WHERE sub.company_id=q.company_id AND sub.mode='live' AND sub.provider_subscription_id=o.provider_subscription_id
            AND sub.status='past_due' AND sub.canceled_at IS NULL)))
    ELSE 0 END;
