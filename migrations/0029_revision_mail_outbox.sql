-- Delivery rows hold their own durable queue entry. Existing rows never
-- acquire a due time, including interrupted attempts made by older releases.
ALTER TABLE cws_revision_dispatch ADD COLUMN mail_attempts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE cws_revision_dispatch ADD COLUMN mail_attempted_at TEXT;
ALTER TABLE cws_revision_dispatch ADD COLUMN mail_next_attempt_at TEXT;
ALTER TABLE cws_revision_dispatch ADD COLUMN mail_error_code TEXT;
CREATE INDEX cws_revision_mail_due ON cws_revision_dispatch(mail_next_attempt_at,id)
  WHERE mail_next_attempt_at IS NOT NULL;
