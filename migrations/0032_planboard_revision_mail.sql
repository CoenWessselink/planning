-- Only a newly requested notification has a due time. Historical personal
-- links remain usable without creating new mail.
ALTER TABLE cws_planboard_deliveries ADD COLUMN notify INTEGER NOT NULL DEFAULT 0 CHECK(notify IN (0,1));
ALTER TABLE cws_planboard_deliveries ADD COLUMN mail_status TEXT NOT NULL DEFAULT 'not_requested'
  CHECK(mail_status IN ('not_requested','queued','sending','sent','delivered','failed','not_configured','uncertain','cancelled'));
ALTER TABLE cws_planboard_deliveries ADD COLUMN mail_attempts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE cws_planboard_deliveries ADD COLUMN mail_attempted_at TEXT;
ALTER TABLE cws_planboard_deliveries ADD COLUMN mail_next_attempt_at TEXT;
ALTER TABLE cws_planboard_deliveries ADD COLUMN mail_error_code TEXT;
ALTER TABLE cws_planboard_deliveries ADD COLUMN provider_id TEXT;
CREATE INDEX cws_planboard_mail_due ON cws_planboard_deliveries(mail_next_attempt_at,id)
  WHERE mail_next_attempt_at IS NOT NULL;
CREATE TRIGGER cws_planboard_delivery_notify BEFORE UPDATE OF notify ON cws_planboard_deliveries
WHEN NEW.notify<>OLD.notify BEGIN SELECT RAISE(ABORT,'PLANBOARD_DELIVERY_IMMUTABLE'); END;
