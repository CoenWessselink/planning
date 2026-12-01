-- Additive: existing admin/planner/viewer accounts and data stay unchanged.
-- Department grants are authorization data; they are never read from tenant UI state.
CREATE TABLE IF NOT EXISTS app_user_departments (
  user_email TEXT NOT NULL COLLATE NOCASE,
  department_id TEXT NOT NULL CHECK (length(trim(department_id)) > 0),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_email, department_id),
  FOREIGN KEY (user_email) REFERENCES app_users(email) ON DELETE CASCADE
);
