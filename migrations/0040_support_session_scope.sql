-- Keep existing consent/history. Legacy company-admin consent is explicitly bound
-- to its original grantor; new sessions copy the agreed target and planning.
ALTER TABLE cws_support_consents ADD COLUMN target_email TEXT NOT NULL DEFAULT '';
ALTER TABLE cws_support_consents ADD COLUMN project_id TEXT NOT NULL DEFAULT '';
ALTER TABLE cws_support_sessions ADD COLUMN target_email TEXT NOT NULL DEFAULT '';
ALTER TABLE cws_support_sessions ADD COLUMN project_id TEXT NOT NULL DEFAULT '';
UPDATE cws_support_consents SET target_email=lower(granted_by) WHERE target_email='';
UPDATE cws_support_sessions SET target_email=(SELECT target_email FROM cws_support_consents WHERE id=consent_id) WHERE target_email='';
CREATE INDEX idx_cws_support_target ON cws_support_sessions(company_id,target_email,expires_at);
