-- SQLite stores rowid after the explicit index columns. Seek backward within
-- one company instead of sorting or scanning an entire communications history.
CREATE INDEX cws_mail_invitation_page ON cws_invitations(company_id);
CREATE INDEX cws_mail_work_package_page ON cws_planning_shares(company_id)
  WHERE delivery_status <> 'not_requested';
CREATE INDEX cws_mail_invoice_page ON cws_billing_invoice_mail(company_id);
CREATE INDEX cws_mail_gantt_page ON cws_revision_dispatch(company_id) WHERE notify=1;
CREATE INDEX cws_mail_planboard_page ON cws_planboard_deliveries(company_id) WHERE notify=1;
