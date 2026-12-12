CREATE TABLE cws_planboard_versions (
    company_id TEXT NOT NULL REFERENCES cws_companies(id),
    board_id TEXT NOT NULL,
    version INTEGER NOT NULL CHECK(version>0),
    request_id TEXT NOT NULL,
    request_hash TEXT NOT NULL,
    operation TEXT NOT NULL,
    name TEXT NOT NULL,
    locked INTEGER NOT NULL CHECK(locked IN (0,1)),
    document_json TEXT NOT NULL CHECK(json_valid(document_json)),
    undo_json TEXT NOT NULL CHECK(json_valid(undo_json)),
    redo_json TEXT NOT NULL CHECK(json_valid(redo_json)),
    created_at TEXT NOT NULL,
    created_by TEXT NOT NULL,
    PRIMARY KEY(company_id,board_id,version),
    UNIQUE(company_id,board_id,request_id)
);
CREATE TRIGGER cws_planboard_keep_version BEFORE UPDATE ON cws_planboard_versions
BEGIN SELECT RAISE(ABORT,'PLANBOARD_HISTORY_IMMUTABLE'); END;
CREATE TRIGGER cws_planboard_keep_history BEFORE DELETE ON cws_planboard_versions
BEGIN SELECT RAISE(ABORT,'PLANBOARD_HISTORY_IMMUTABLE'); END;
