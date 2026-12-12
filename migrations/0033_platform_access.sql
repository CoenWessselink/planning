-- A version changes on authority changes only. Reading /identity must not stale a form.
ALTER TABLE cws_memberships ADD COLUMN access_version TEXT NOT NULL DEFAULT '';
ALTER TABLE cws_memberships ADD COLUMN platform_suspended INTEGER NOT NULL DEFAULT 0
  CHECK(platform_suspended IN (0,1) AND (platform_suspended=0 OR active=0));
UPDATE cws_memberships SET access_version=lower(hex(randomblob(16)));
CREATE TRIGGER cws_access_created AFTER INSERT ON cws_memberships
BEGIN
  UPDATE cws_memberships SET access_version=lower(hex(randomblob(16)))
    WHERE company_id=NEW.company_id AND email=NEW.email;
END;
CREATE TRIGGER cws_access_changed AFTER UPDATE OF role,active,access_scope,department_ids_json,platform_suspended ON cws_memberships
WHEN OLD.role<>NEW.role OR OLD.active<>NEW.active OR OLD.access_scope<>NEW.access_scope
  OR OLD.department_ids_json<>NEW.department_ids_json OR OLD.platform_suspended<>NEW.platform_suspended
BEGIN
  UPDATE cws_memberships SET access_version=lower(hex(randomblob(16)))
    WHERE company_id=NEW.company_id AND email=NEW.email;
END;
CREATE TRIGGER cws_access_hold BEFORE UPDATE OF active ON cws_memberships
WHEN NEW.platform_suspended=1 AND NEW.active=1
BEGIN SELECT RAISE(ABORT,'CWS_PLATFORM_SUSPENDED'); END;
CREATE TRIGGER cws_access_hold_role BEFORE UPDATE OF role,access_scope,department_ids_json ON cws_memberships
WHEN OLD.platform_suspended=1 AND (NEW.role<>OLD.role OR NEW.access_scope<>OLD.access_scope
  OR NEW.department_ids_json<>OLD.department_ids_json)
BEGIN SELECT RAISE(ABORT,'CWS_PLATFORM_SUSPENDED'); END;
CREATE TRIGGER cws_access_hold_delete BEFORE DELETE ON cws_memberships
WHEN OLD.platform_suspended=1
BEGIN SELECT RAISE(ABORT,'CWS_PLATFORM_SUSPENDED'); END;
CREATE TRIGGER cws_access_hold_invite BEFORE INSERT ON cws_invitations
WHEN NEW.status='pending' AND EXISTS (SELECT 1 FROM cws_memberships
  WHERE company_id=NEW.company_id AND email=NEW.email AND platform_suspended=1)
BEGIN SELECT RAISE(ABORT,'CWS_PLATFORM_SUSPENDED'); END;

-- Requests are durable before remote dispatch. An absent receipt is an unknown
-- result, never evidence of a failed or successful remote change.
CREATE TABLE cws_platform_access_requests (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id TEXT NOT NULL UNIQUE,
  customer_id TEXT NOT NULL,
  customer_version INTEGER NOT NULL,
  product TEXT NOT NULL CHECK(product IN ('planning','material','weld')),
  company_id TEXT NOT NULL,
  email TEXT NOT NULL COLLATE NOCASE,
  active INTEGER NOT NULL CHECK(active IN (0,1)),
  expected_version TEXT NOT NULL,
  actor TEXT NOT NULL COLLATE NOCASE CHECK(actor<>email),
  reason TEXT NOT NULL CHECK(length(trim(reason)) BETWEEN 1 AND 500),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY(customer_id,customer_version) REFERENCES cws_platform_customer_history(customer_id,version)
);
CREATE INDEX cws_access_history ON cws_platform_access_requests(customer_id,seq);
CREATE TABLE cws_platform_access_receipts (
  request_id TEXT PRIMARY KEY REFERENCES cws_platform_access_requests(request_id),
  status INTEGER NOT NULL CHECK(status IN (200,404,409)),
  role TEXT,
  version TEXT,
  completed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CHECK(status<>200 OR (role IS NOT NULL AND version IS NOT NULL))
);
CREATE TRIGGER cws_access_request_immutable BEFORE UPDATE ON cws_platform_access_requests
BEGIN SELECT RAISE(ABORT,'ACCESS_RECORD_IMMUTABLE'); END;
CREATE TRIGGER cws_access_request_retained BEFORE DELETE ON cws_platform_access_requests
BEGIN SELECT RAISE(ABORT,'ACCESS_RECORD_IMMUTABLE'); END;
CREATE TRIGGER cws_access_receipt_immutable BEFORE UPDATE ON cws_platform_access_receipts
BEGIN SELECT RAISE(ABORT,'ACCESS_RECORD_IMMUTABLE'); END;
CREATE TRIGGER cws_access_receipt_retained BEFORE DELETE ON cws_platform_access_receipts
BEGIN SELECT RAISE(ABORT,'ACCESS_RECORD_IMMUTABLE'); END;

-- In Planning the request, optimistic check, native seat/admin guards, revocations,
-- legacy mirror, audit entry and receipt succeed or roll back as one statement.
CREATE TRIGGER cws_access_planning_apply AFTER INSERT ON cws_platform_access_requests
WHEN NEW.product='planning'
BEGIN
  SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM cws_memberships
    WHERE company_id=NEW.company_id AND email=NEW.email) THEN RAISE(ABORT,'CWS_ACCESS_MISSING') END;
  SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM cws_memberships
    WHERE company_id=NEW.company_id AND email=NEW.email AND access_version=NEW.expected_version
      AND active<>NEW.active) THEN RAISE(ABORT,'CWS_ACCESS_STALE') END;
  UPDATE cws_memberships SET active=NEW.active,platform_suspended=1-NEW.active,updated_at=NEW.created_at
    WHERE company_id=NEW.company_id AND email=NEW.email;
  UPDATE app_users SET active=NEW.active WHERE NEW.company_id='internal' AND email=NEW.email;
  UPDATE cws_invitations SET status='revoked' WHERE NEW.active=0 AND company_id=NEW.company_id
    AND (email=NEW.email OR lower(created_by)=NEW.email) AND status='pending';
  UPDATE cws_support_consents SET revoked_at=NEW.created_at WHERE NEW.active=0
    AND company_id=NEW.company_id AND lower(granted_by)=NEW.email AND revoked_at IS NULL;
  UPDATE cws_revision_dispatch SET revoked_at=NEW.created_at WHERE NEW.active=0
    AND company_id=NEW.company_id AND (actor=NEW.email OR recipient=NEW.email) AND revoked_at IS NULL;
  UPDATE cws_planning_shares SET revoked_at=NEW.created_at,status='revoked' WHERE NEW.active=0
    AND company_id=NEW.company_id AND (email=NEW.email OR lower(created_by)=NEW.email) AND revoked_at IS NULL;
  INSERT INTO audit_log(tenant_id,actor_email,action,entity_type,entity_id,metadata_json)
    VALUES(NEW.company_id,NEW.actor,'platform_user_access','app_user',NEW.email,
      json_object('requestId',NEW.request_id,'active',NEW.active,'reason',NEW.reason));
  INSERT INTO cws_platform_access_receipts(request_id,status,role,version)
    SELECT NEW.request_id,200,role,access_version FROM cws_memberships
    WHERE company_id=NEW.company_id AND email=NEW.email;
END;
