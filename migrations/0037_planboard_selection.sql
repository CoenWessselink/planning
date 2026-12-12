-- Older full-document readers reject ~ in an ID. Do not let an old writer
-- create a legacy-format link to any limited publication after a rollback.
CREATE TRIGGER IF NOT EXISTS cws_planboard_selection_delivery BEFORE INSERT ON cws_planboard_deliveries
WHEN EXISTS (
  SELECT 1 FROM cws_planboard_revisions r WHERE r.company_id=NEW.company_id
  AND r.board_id=NEW.board_id AND r.sequence=NEW.sequence
  AND COALESCE(json_extract(r.presentation_json,'$.scope') IN ('cells-v1','visible','period'),0) <> (substr(NEW.id,1,2)='s~')
)
BEGIN SELECT RAISE(ABORT,'PLANBOARD_SCOPE_MISMATCH'); END;
