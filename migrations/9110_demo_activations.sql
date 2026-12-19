-- Planning DB only. Existing requests are intentionally not enrolled for email.
-- Demo sessions and their cookies stay in the isolated demo gateway.
CREATE TABLE IF NOT EXISTS cws_demo_activations (
  enquiry_id TEXT PRIMARY KEY NOT NULL REFERENCES cws_demo_requests(enquiry_id) ON DELETE CASCADE,
  activated_at INTEGER,
  ends_at INTEGER,
  mail_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (mail_status IN ('pending','sending','sent','failed','not_configured','suppressed')),
  CHECK ((activated_at IS NULL AND ends_at IS NULL AND mail_status='pending')
     OR (activated_at IS NOT NULL AND ends_at IS NOT NULL AND ends_at > activated_at))
);
CREATE INDEX IF NOT EXISTS cws_demo_activated ON cws_demo_activations(activated_at DESC);
CREATE INDEX IF NOT EXISTS cws_enquiries_contact ON cws_enquiries(email COLLATE NOCASE,created_at DESC);
CREATE INDEX IF NOT EXISTS cws_enquiries_page ON cws_enquiries(created_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS cws_trial_page ON cws_companies(trial_enabled,created_at DESC,id DESC);
