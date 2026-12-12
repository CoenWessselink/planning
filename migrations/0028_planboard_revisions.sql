-- A published revision points to one already immutable board version.
CREATE TABLE cws_planboard_revisions (
  company_id TEXT NOT NULL,
  board_id TEXT NOT NULL,
  sequence INTEGER NOT NULL CHECK (sequence > 0),
  board_version INTEGER NOT NULL,
  pdf_file_id TEXT REFERENCES cws_files(id),
  request_id TEXT NOT NULL,
  request_hash TEXT NOT NULL,
  presentation_json TEXT NOT NULL CHECK (json_type(presentation_json) = 'object'),
  original_recipients_json TEXT NOT NULL CHECK (json_type(original_recipients_json) = 'array'),
  created_by TEXT NOT NULL COLLATE NOCASE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (company_id, board_id, sequence),
  UNIQUE (company_id, created_by, request_id),
  FOREIGN KEY (company_id, board_id, board_version)
    REFERENCES cws_planboard_versions(company_id, board_id, version)
);
CREATE TRIGGER cws_planboard_revision_no_update BEFORE UPDATE ON cws_planboard_revisions
BEGIN SELECT RAISE(ABORT, 'PLANBOARD_REVISION_IMMUTABLE'); END;
CREATE TRIGGER cws_planboard_revision_no_delete BEFORE DELETE ON cws_planboard_revisions
BEGIN SELECT RAISE(ABORT, 'PLANBOARD_REVISION_IMMUTABLE'); END;

CREATE TABLE cws_planboard_deliveries (
  id TEXT PRIMARY KEY NOT NULL,
  company_id TEXT NOT NULL,
  board_id TEXT NOT NULL,
  sequence INTEGER NOT NULL,
  request_id TEXT,
  actor TEXT NOT NULL COLLATE NOCASE,
  recipient TEXT NOT NULL COLLATE NOCASE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  acknowledged_at TEXT,
  revoked_at TEXT,
  UNIQUE (company_id, actor, request_id),
  FOREIGN KEY (company_id, board_id, sequence)
    REFERENCES cws_planboard_revisions(company_id, board_id, sequence)
);
CREATE UNIQUE INDEX cws_planboard_original_delivery
  ON cws_planboard_deliveries(company_id, board_id, sequence, recipient) WHERE request_id IS NULL;
CREATE INDEX cws_planboard_recipient ON cws_planboard_deliveries(recipient);
CREATE INDEX cws_planboard_delivery_history ON cws_planboard_deliveries(company_id, board_id, sequence);

CREATE TRIGGER cws_planboard_delivery_identity BEFORE UPDATE OF
  id, company_id, board_id, sequence, request_id, actor, recipient, created_at, expires_at
  ON cws_planboard_deliveries
BEGIN SELECT RAISE(ABORT, 'PLANBOARD_DELIVERY_IMMUTABLE'); END;
CREATE TRIGGER cws_planboard_delivery_receipt BEFORE UPDATE ON cws_planboard_deliveries
WHEN (OLD.acknowledged_at IS NOT NULL AND NEW.acknowledged_at IS NOT OLD.acknowledged_at)
  OR (OLD.revoked_at IS NOT NULL AND NEW.revoked_at IS NOT OLD.revoked_at)
BEGIN SELECT RAISE(ABORT, 'PLANBOARD_DELIVERY_IMMUTABLE'); END;
CREATE TRIGGER cws_planboard_delivery_no_delete BEFORE DELETE ON cws_planboard_deliveries
BEGIN SELECT RAISE(ABORT, 'PLANBOARD_DELIVERY_IMMUTABLE'); END;
-- An explicit external share needs no tenant membership. Removing or disabling
-- an existing tenant account must never convert its old links into guest access.
CREATE TRIGGER cws_planboard_membership_removed AFTER DELETE ON cws_memberships
BEGIN
  UPDATE cws_planboard_deliveries SET revoked_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
  WHERE company_id = OLD.company_id AND revoked_at IS NULL AND (actor = OLD.email OR recipient = OLD.email);
END;
CREATE TRIGGER cws_planboard_membership_restricted AFTER UPDATE OF active, role, access_scope ON cws_memberships
WHEN OLD.active <> NEW.active OR OLD.role <> NEW.role OR OLD.access_scope <> NEW.access_scope
BEGIN
  UPDATE cws_planboard_deliveries SET revoked_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
  WHERE company_id = OLD.company_id AND revoked_at IS NULL AND (
    (recipient = OLD.email AND (NEW.active = 0 OR (OLD.access_scope = 'company' AND NEW.access_scope <> 'company')))
    OR (actor = OLD.email AND (NEW.active = 0 OR NEW.role NOT IN ('admin','planner') OR NEW.access_scope <> 'company'))
  );
END;

CREATE INDEX cws_planboard_revision_pdf ON cws_planboard_revisions(pdf_file_id) WHERE pdf_file_id IS NOT NULL;
CREATE TRIGGER cws_planboard_revision_pdf_scope BEFORE INSERT ON cws_planboard_revisions
WHEN NEW.pdf_file_id IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM cws_files f WHERE f.id=NEW.pdf_file_id AND f.company_id=NEW.company_id
  AND f.project_id='' AND f.category='planning' AND f.content_type='application/pdf'
  AND f.audience='company' AND lower(f.created_by)=lower(NEW.created_by)
)
BEGIN SELECT RAISE(ABORT,'REVISION_PDF_INVALID'); END;

-- Extend the Gantt retention checks to protected planboard PDFs in one place.
CREATE VIEW cws_retained_revision_pdfs(file_id) AS
SELECT pdf_file_id FROM app_revisions WHERE pdf_file_id IS NOT NULL
UNION ALL SELECT pdf_file_id FROM cws_planboard_revisions WHERE pdf_file_id IS NOT NULL;
DROP TRIGGER cws_revision_pdf_metadata;
DROP TRIGGER cws_revision_pdf_delete;
DROP TRIGGER cws_revision_chunk_insert;
DROP TRIGGER cws_revision_chunk_update;
DROP TRIGGER cws_revision_chunk_delete;
CREATE TRIGGER cws_revision_pdf_metadata BEFORE UPDATE OF
  id,company_id,object_key,storage_provider,content_type,size_bytes,sha256,project_id,created_by ON cws_files
WHEN EXISTS(SELECT 1 FROM cws_retained_revision_pdfs WHERE file_id=OLD.id)
AND (NEW.id<>OLD.id OR NEW.company_id<>OLD.company_id OR NEW.object_key<>OLD.object_key
 OR NEW.storage_provider<>OLD.storage_provider OR NEW.content_type<>OLD.content_type
 OR NEW.size_bytes<>OLD.size_bytes OR NEW.sha256<>OLD.sha256 OR NEW.project_id<>OLD.project_id
 OR NEW.created_by<>OLD.created_by)
BEGIN SELECT RAISE(ABORT,'REVISION_PDF_IMMUTABLE'); END;

CREATE TRIGGER cws_revision_pdf_delete BEFORE DELETE ON cws_files
WHEN EXISTS(SELECT 1 FROM cws_retained_revision_pdfs WHERE file_id=OLD.id)
BEGIN SELECT RAISE(ABORT,'REVISION_PDF_IMMUTABLE'); END;

CREATE TRIGGER cws_revision_chunk_insert BEFORE INSERT ON cws_file_chunks
WHEN EXISTS(SELECT 1 FROM cws_retained_revision_pdfs WHERE file_id=NEW.file_id)
BEGIN SELECT RAISE(ABORT,'REVISION_PDF_IMMUTABLE'); END;

CREATE TRIGGER cws_revision_chunk_update BEFORE UPDATE ON cws_file_chunks
WHEN EXISTS(SELECT 1 FROM cws_retained_revision_pdfs WHERE file_id IN (NEW.file_id,OLD.file_id))
BEGIN SELECT RAISE(ABORT,'REVISION_PDF_IMMUTABLE'); END;

CREATE TRIGGER cws_revision_chunk_delete BEFORE DELETE ON cws_file_chunks
WHEN EXISTS(SELECT 1 FROM cws_retained_revision_pdfs WHERE file_id=OLD.file_id)
BEGIN SELECT RAISE(ABORT,'REVISION_PDF_IMMUTABLE'); END;
