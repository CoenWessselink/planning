-- Existing invitations stay at the root and keep their original permissions.
-- The manager in created_by remains responsible for the original project.
ALTER TABLE cws_chain ADD COLUMN parent_id TEXT REFERENCES cws_chain(id) ON DELETE CASCADE
  CHECK (parent_id IS NULL OR parent_id <> id);
CREATE INDEX cws_chain_parent ON cws_chain(parent_id) WHERE parent_id IS NOT NULL;
