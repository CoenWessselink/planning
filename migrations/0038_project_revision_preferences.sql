-- Opt-in only. Existing invitations, project members and dispatches keep their rights.
ALTER TABLE cws_project_members ADD COLUMN revision_updates INTEGER NOT NULL DEFAULT 0 CHECK(revision_updates IN (0,1));
ALTER TABLE cws_project_members ADD COLUMN revision_forward INTEGER NOT NULL DEFAULT 0 CHECK(revision_forward IN (0,1));
ALTER TABLE cws_revision_dispatch ADD COLUMN forwarded_by TEXT COLLATE NOCASE;
ALTER TABLE cws_revision_dispatch ADD COLUMN source_dispatch TEXT;
ALTER TABLE cws_revision_dispatch ADD COLUMN automatic INTEGER NOT NULL DEFAULT 0 CHECK(automatic IN (0,1));
CREATE INDEX cws_dispatch_parent ON cws_revision_dispatch(source_dispatch) WHERE source_dispatch IS NOT NULL;
CREATE UNIQUE INDEX cws_dispatch_once_forward ON cws_revision_dispatch(source_dispatch,recipient) WHERE source_dispatch IS NOT NULL;

-- Enqueue in the same transaction as the immutable revision. Delivery uses the
-- existing retry queue with fresh authorization checks at send and read time.
CREATE TRIGGER cws_auto_revision AFTER INSERT ON app_revisions
WHEN json_extract(NEW.presentation_json,'$.shareScope') IS NULL
 AND lower(trim(NEW.status)) NOT IN ('concept','draft','entwurf')
 AND EXISTS(SELECT 1 FROM cws_memberships s WHERE s.company_id=NEW.tenant_id
   AND s.email=NEW.created_by AND s.active=1 AND s.role IN ('admin','planner') AND s.access_scope='company')
BEGIN
 INSERT INTO cws_revision_dispatch(id,company_id,project_id,revision_id,request_id,actor,recipient,
    created_at,expires_at,notify,mail_status,mail_next_attempt_at,automatic)
 SELECT lower(hex(randomblob(16))),p.company_id,p.project_id,NEW.revision_id,'auto/'||lower(hex(randomblob(16))),
    NEW.created_by,p.email,strftime('%Y-%m-%dT%H:%M:%fZ','now'),
    min(coalesce(p.expires_at,'9999'),strftime('%Y-%m-%dT%H:%M:%fZ','now','+7 days')),
    1,'sending',strftime('%Y-%m-%dT%H:%M:%fZ','now'),1
 FROM cws_project_members p JOIN cws_memberships m ON m.company_id=p.company_id AND m.email=p.email
 WHERE p.company_id=NEW.tenant_id AND p.project_id=NEW.project_id AND p.active=1 AND m.active=1
   AND p.scope_kind='project' AND p.revision_updates=1 AND p.email<>NEW.created_by
   AND (p.expires_at IS NULL OR julianday(p.expires_at)>julianday('now'));
END;

-- A revoked source link must never leave a working forwarded copy.
CREATE TRIGGER cws_forward_revoke AFTER UPDATE OF revoked_at ON cws_revision_dispatch
WHEN NEW.revoked_at IS NOT NULL AND OLD.revoked_at IS NULL AND NEW.source_dispatch IS NULL
BEGIN
 UPDATE cws_revision_dispatch SET revoked_at=NEW.revoked_at,mail_next_attempt_at=NULL
 WHERE source_dispatch=NEW.id AND revoked_at IS NULL;
END;

CREATE TRIGGER cws_revision_member_change AFTER UPDATE OF active,scope_kind,expires_at,revision_updates,revision_forward ON cws_project_members
BEGIN
 UPDATE cws_revision_dispatch SET revoked_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),mail_next_attempt_at=NULL
 WHERE company_id=NEW.company_id AND project_id=NEW.project_id AND revoked_at IS NULL
 AND ((recipient=NEW.email AND (automatic=1 OR source_dispatch IS NOT NULL)
   AND (NEW.active=0 OR NEW.scope_kind<>'project' OR (automatic=1 AND NEW.revision_updates=0 AND mail_status NOT IN ('sent','delivered'))))
   OR (forwarded_by=NEW.email AND (NEW.active=0 OR NEW.scope_kind<>'project' OR NEW.revision_forward=0)));
 UPDATE cws_revision_dispatch SET expires_at=NEW.expires_at
 WHERE company_id=NEW.company_id AND project_id=NEW.project_id AND NEW.expires_at IS NOT NULL
 AND (recipient=NEW.email OR forwarded_by=NEW.email) AND (automatic=1 OR source_dispatch IS NOT NULL)
 AND expires_at>NEW.expires_at AND revoked_at IS NULL;
END;
CREATE TRIGGER cws_revision_member_off AFTER UPDATE OF active ON cws_memberships WHEN NEW.active=0
BEGIN
 UPDATE cws_project_members SET revision_updates=0,revision_forward=0
 WHERE company_id=NEW.company_id AND email=NEW.email;
 UPDATE cws_revision_dispatch SET revoked_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),mail_next_attempt_at=NULL
 WHERE company_id=NEW.company_id AND (recipient=NEW.email OR forwarded_by=NEW.email)
 AND (automatic=1 OR source_dispatch IS NOT NULL) AND revoked_at IS NULL;
END;
