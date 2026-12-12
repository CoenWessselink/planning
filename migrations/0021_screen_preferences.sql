CREATE TABLE cws_screen_preferences (
    company_id TEXT NOT NULL REFERENCES cws_companies(id) ON DELETE CASCADE,
    user_email TEXT NOT NULL COLLATE NOCASE,
    screen TEXT NOT NULL,
    version INTEGER NOT NULL CHECK (version > 0),
    settings_json TEXT NOT NULL CHECK (json_valid(settings_json) AND json_type(settings_json) = 'object'),
    PRIMARY KEY (company_id, user_email, screen)
);
