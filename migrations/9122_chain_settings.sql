-- R19. Apply once after 9121. Legacy rows keep the R18 task selection.
-- There is deliberately no "all other tasks" flag. Each additional ID is
-- explicitly recorded so tasks created later are private by default.
ALTER TABLE cws_chain ADD COLUMN settings_json TEXT NOT NULL DEFAULT '{}'
  CHECK (json_valid(settings_json) AND json_type(settings_json)='object');

-- First still-unmailed schedule revision, kept across intervening comments.
ALTER TABLE cws_chain ADD COLUMN changed_revision INTEGER CHECK (changed_revision IS NULL OR changed_revision>0);
