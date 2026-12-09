-- One paid seat per distinct active or invited company-wide identity.
CREATE VIEW cws_reserved_company_seats AS
SELECT company_id, lower(email) AS email FROM cws_memberships WHERE active=1 AND access_scope='company'
UNION
SELECT company_id, lower(email) AS email FROM cws_invitations
 WHERE project_id='' AND status='pending' AND julianday(expires_at)>julianday('now')
 AND (access_expires_at IS NULL OR julianday(access_expires_at)>julianday('now'));

DROP TRIGGER trg_cws_invitations_seat_insert;
CREATE TRIGGER trg_cws_invitations_seat_insert BEFORE INSERT ON cws_invitations
WHEN NEW.project_id='' AND NEW.status='pending' AND julianday(NEW.expires_at)>julianday('now')
 AND (SELECT COUNT(*) FROM cws_reserved_company_seats
       WHERE company_id=NEW.company_id AND email<>lower(NEW.email)) >=
     (SELECT seat_limit FROM cws_companies WHERE id=NEW.company_id)
BEGIN SELECT RAISE(ABORT,'CWS_SEAT_LIMIT'); END;

DROP TRIGGER trg_cws_memberships_seat_insert;
CREATE TRIGGER trg_cws_memberships_seat_insert BEFORE INSERT ON cws_memberships
WHEN NEW.active=1 AND NEW.access_scope='company'
 AND (SELECT COUNT(*) FROM cws_reserved_company_seats
       WHERE company_id=NEW.company_id AND email<>lower(NEW.email)) >=
     (SELECT seat_limit FROM cws_companies WHERE id=NEW.company_id)
BEGIN SELECT RAISE(ABORT,'CWS_SEAT_LIMIT'); END;

DROP TRIGGER trg_cws_memberships_seat_update;
CREATE TRIGGER trg_cws_memberships_seat_update BEFORE UPDATE OF active,access_scope ON cws_memberships
WHEN NEW.active=1 AND NEW.access_scope='company' AND (OLD.active=0 OR OLD.access_scope<>'company')
 AND (SELECT COUNT(*) FROM cws_reserved_company_seats
       WHERE company_id=NEW.company_id AND email<>lower(NEW.email)) >=
     (SELECT seat_limit FROM cws_companies WHERE id=NEW.company_id)
BEGIN SELECT RAISE(ABORT,'CWS_SEAT_LIMIT'); END;
