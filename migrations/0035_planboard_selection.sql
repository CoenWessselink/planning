-- The revision's existing immutable trigger also protects the frozen public values.
ALTER TABLE cws_planboard_revisions ADD COLUMN selected_document_json TEXT
  CHECK (selected_document_json IS NULL OR
    (json_type(selected_document_json)='object' AND pdf_file_id IS NULL));

-- A previous application version must never open or issue a full-document
-- link for a partial revision. Its key validator rejects the ~ separator.
CREATE TRIGGER cws_planboard_selection_delivery BEFORE INSERT ON cws_planboard_deliveries
WHEN EXISTS (
  SELECT 1 FROM cws_planboard_revisions r WHERE r.company_id=NEW.company_id
  AND r.board_id=NEW.board_id AND r.sequence=NEW.sequence
  AND (r.selected_document_json IS NOT NULL) <> (substr(NEW.id,1,2)='s~')
)
BEGIN SELECT RAISE(ABORT,'PLANBOARD_SCOPE_MISMATCH'); END;
