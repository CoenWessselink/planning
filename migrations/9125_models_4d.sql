-- One reservation per immutable revision. The application only exposes committed rows.
CREATE TABLE IF NOT EXISTS cws_4d_models (
  company_id TEXT NOT NULL REFERENCES cws_companies(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL,
  id TEXT NOT NULL,
  state_version INTEGER NOT NULL,
  name TEXT NOT NULL,
  size_bytes INTEGER NOT NULL CHECK(size_bytes BETWEEN 1 AND 104857600),
  csv_name TEXT NOT NULL,
  csv_bytes INTEGER NOT NULL CHECK(csv_bytes BETWEEN 0 AND 12582912),
  settings_bytes INTEGER NOT NULL CHECK(settings_bytes BETWEEN 1 AND 4194304),
  created_by TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  committed_at TEXT,
  PRIMARY KEY(company_id,project_id,id)
);
CREATE INDEX IF NOT EXISTS idx_4d_models_project ON cws_4d_models(company_id,project_id,committed_at);
CREATE TABLE IF NOT EXISTS cws_4d_chunks (
  company_id TEXT NOT NULL,
  project_id TEXT NOT NULL,
  model_id TEXT NOT NULL,
  part TEXT NOT NULL CHECK(part IN ('file','csv','settings')),
  n INTEGER NOT NULL CHECK(n BETWEEN 0 AND 199 AND typeof(n)='integer'),
  byte_count INTEGER NOT NULL CHECK(byte_count BETWEEN 1 AND 524288),
  sha256 TEXT NOT NULL CHECK(length(sha256)=64),
  data BLOB NOT NULL CHECK(typeof(data)='blob' AND length(data)=byte_count),
  PRIMARY KEY(company_id,project_id,model_id,part,n),
  FOREIGN KEY(company_id,project_id,model_id) REFERENCES cws_4d_models(company_id,project_id,id) ON DELETE CASCADE
);

-- Keep ordinary file listings private from model data. The accounting view
-- contains neither model names nor model IDs and includes active reservations.
CREATE VIEW IF NOT EXISTS cws_storage_usage AS
  SELECT company_id,size_bytes,created_at,name,content_type FROM cws_files
  UNION ALL
  SELECT company_id,size_bytes+csv_bytes+settings_bytes,
    COALESCE(committed_at,datetime(expires_at-7200,'unixepoch')),'',
    CASE WHEN committed_at IS NULL THEN 'cws/reservation' ELSE 'cws/model4d' END
  FROM cws_4d_models WHERE committed_at IS NOT NULL OR expires_at>unixepoch();

-- Check both insertion paths within their write transactions. The existing
-- trigger on cws_files continues to protect ordinary document uploads too.
CREATE TRIGGER IF NOT EXISTS trg_cws_4d_quota
BEFORE INSERT ON cws_4d_models
BEGIN
  SELECT RAISE(ABORT,'CWS_4D_LIMIT') WHERE
    (SELECT COUNT(*) FROM cws_4d_models WHERE company_id=NEW.company_id AND project_id=NEW.project_id
      AND (committed_at IS NOT NULL OR expires_at>unixepoch())) >= 100;
  SELECT RAISE(ABORT,'CWS_FILE_QUOTA') WHERE
    COALESCE((SELECT SUM(size_bytes) FROM cws_storage_usage WHERE company_id=NEW.company_id),0)
    + NEW.size_bytes + NEW.csv_bytes + NEW.settings_bytes >
    (SELECT file_quota_bytes FROM cws_companies WHERE id=NEW.company_id);
END;
CREATE TRIGGER IF NOT EXISTS trg_cws_4d_file_quota
BEFORE INSERT ON cws_files
WHEN COALESCE((SELECT SUM(size_bytes) FROM cws_storage_usage WHERE company_id=NEW.company_id),0)
    + NEW.size_bytes > (SELECT file_quota_bytes FROM cws_companies WHERE id=NEW.company_id)
BEGIN SELECT RAISE(ABORT,'CWS_FILE_QUOTA'); END;
CREATE TRIGGER IF NOT EXISTS trg_cws_4d_quota_reduction
BEFORE UPDATE OF file_quota_bytes ON cws_companies
WHEN NEW.file_quota_bytes<OLD.file_quota_bytes AND
  NEW.file_quota_bytes<COALESCE((SELECT SUM(size_bytes) FROM cws_storage_usage WHERE company_id=OLD.id),0)
BEGIN SELECT RAISE(ABORT,'CWS_FILE_QUOTA_BELOW_USAGE'); END;

-- Fixed chunk positions, no replacement, no append after publication.
CREATE TRIGGER IF NOT EXISTS trg_cws_4d_chunk_insert
BEFORE INSERT ON cws_4d_chunks
WHEN NOT EXISTS (
  SELECT 1 FROM cws_4d_models WHERE company_id=NEW.company_id AND project_id=NEW.project_id AND id=NEW.model_id
    AND committed_at IS NULL AND expires_at>unixepoch()
    AND NEW.byte_count=MIN(524288, (CASE NEW.part WHEN 'file' THEN size_bytes WHEN 'csv' THEN csv_bytes ELSE settings_bytes END)-NEW.n*524288)
)
BEGIN SELECT RAISE(ABORT,'CWS_4D_CHUNK_INVALID'); END;
CREATE TRIGGER IF NOT EXISTS trg_cws_4d_chunk_update
BEFORE UPDATE ON cws_4d_chunks
BEGIN SELECT RAISE(ABORT,'CWS_4D_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS trg_cws_4d_publish
BEFORE UPDATE ON cws_4d_models
BEGIN
  SELECT RAISE(ABORT,'CWS_4D_IMMUTABLE') WHERE OLD.committed_at IS NOT NULL OR OLD.expires_at<=unixepoch();
  SELECT RAISE(ABORT,'CWS_4D_INCOMPLETE') WHERE NEW.committed_at IS NULL OR
    COALESCE((SELECT SUM(byte_count) FROM cws_4d_chunks WHERE company_id=OLD.company_id
      AND project_id=OLD.project_id AND model_id=OLD.id),0) <> OLD.size_bytes+OLD.csv_bytes+OLD.settings_bytes;
END;
