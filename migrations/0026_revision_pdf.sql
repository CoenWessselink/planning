ALTER TABLE app_revisions ADD COLUMN pdf_file_id TEXT REFERENCES cws_files(id);
CREATE INDEX cws_revision_pdf_file ON app_revisions(pdf_file_id) WHERE pdf_file_id IS NOT NULL;

CREATE TRIGGER cws_revision_pdf_scope BEFORE INSERT ON app_revisions
WHEN NEW.pdf_file_id IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM cws_files f WHERE f.id=NEW.pdf_file_id AND f.company_id=NEW.tenant_id
  AND f.project_id=NEW.project_id AND f.category='planning' AND f.content_type='application/pdf'
  AND lower(f.created_by)=lower(NEW.created_by)
)
BEGIN SELECT RAISE(ABORT,'REVISION_PDF_INVALID'); END;

CREATE TRIGGER cws_revision_pdf_metadata BEFORE UPDATE OF
  id,company_id,object_key,storage_provider,content_type,size_bytes,sha256,project_id,created_by ON cws_files
WHEN EXISTS(SELECT 1 FROM app_revisions WHERE pdf_file_id=OLD.id)
AND (NEW.id<>OLD.id OR NEW.company_id<>OLD.company_id OR NEW.object_key<>OLD.object_key
 OR NEW.storage_provider<>OLD.storage_provider OR NEW.content_type<>OLD.content_type
 OR NEW.size_bytes<>OLD.size_bytes OR NEW.sha256<>OLD.sha256 OR NEW.project_id<>OLD.project_id
 OR NEW.created_by<>OLD.created_by)
BEGIN SELECT RAISE(ABORT,'REVISION_PDF_IMMUTABLE'); END;

CREATE TRIGGER cws_revision_pdf_delete BEFORE DELETE ON cws_files
WHEN EXISTS(SELECT 1 FROM app_revisions WHERE pdf_file_id=OLD.id)
BEGIN SELECT RAISE(ABORT,'REVISION_PDF_IMMUTABLE'); END;

CREATE TRIGGER cws_revision_chunk_insert BEFORE INSERT ON cws_file_chunks
WHEN EXISTS(SELECT 1 FROM app_revisions WHERE pdf_file_id=NEW.file_id)
BEGIN SELECT RAISE(ABORT,'REVISION_PDF_IMMUTABLE'); END;

CREATE TRIGGER cws_revision_chunk_update BEFORE UPDATE ON cws_file_chunks
WHEN EXISTS(SELECT 1 FROM app_revisions WHERE pdf_file_id IN (NEW.file_id,OLD.file_id))
BEGIN SELECT RAISE(ABORT,'REVISION_PDF_IMMUTABLE'); END;

CREATE TRIGGER cws_revision_chunk_delete BEFORE DELETE ON cws_file_chunks
WHEN EXISTS(SELECT 1 FROM app_revisions WHERE pdf_file_id=OLD.file_id)
BEGIN SELECT RAISE(ABORT,'REVISION_PDF_IMMUTABLE'); END;
