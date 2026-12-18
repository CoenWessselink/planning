-- Operator mail history remains company-scoped and bounded by rowid paging.
CREATE INDEX IF NOT EXISTS cws_mail_board_invitation ON cws_board_invitations(company_id);
