ALTER TABLE app_revisions ADD COLUMN sequence_no INTEGER;
ALTER TABLE app_revisions ADD COLUMN presentation_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE app_revisions ADD COLUMN original_recipients_json TEXT NOT NULL DEFAULT '[]';
WITH ranked AS (
  SELECT rowid AS id, row_number() OVER (
    PARTITION BY tenant_id, project_id ORDER BY created_at, revision_date, revision_id
  ) AS n FROM app_revisions
)
UPDATE app_revisions SET sequence_no=(SELECT n FROM ranked WHERE ranked.id=app_revisions.rowid);

CREATE UNIQUE INDEX cws_gantt_revision_sequence ON app_revisions(tenant_id,project_id,sequence_no);
CREATE TRIGGER cws_gantt_revision_insert BEFORE INSERT ON app_revisions
WHEN NEW.sequence_no IS NULL OR NEW.sequence_no < 1
BEGIN SELECT RAISE(ABORT,'REVISION_SEQUENCE_REQUIRED'); END;
CREATE TRIGGER cws_gantt_revision_update BEFORE UPDATE ON app_revisions
BEGIN SELECT RAISE(ABORT,'REVISION_IMMUTABLE'); END;
CREATE TRIGGER cws_gantt_revision_delete BEFORE DELETE ON app_revisions
BEGIN SELECT RAISE(ABORT,'REVISION_IMMUTABLE'); END;

CREATE TRIGGER cws_gantt_revision_audit AFTER INSERT ON app_revisions
BEGIN
  INSERT INTO audit_log(tenant_id,actor_email,action,entity_type,entity_id,metadata_json)
  VALUES(NEW.tenant_id,NEW.created_by,'revision_saved','app_revision',NEW.project_id || '/' || NEW.revision_id,
         json_object('projectId',NEW.project_id,'revisionId',NEW.revision_id,'sequence',NEW.sequence_no));
END;
