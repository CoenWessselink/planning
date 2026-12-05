-- Only newly issued documents are queued. Existing invoices are deliberately
-- not backfilled, including when an older payment webhook is replayed.
CREATE TABLE cws_billing_invoice_mail (
  invoice_id INTEGER PRIMARY KEY REFERENCES cws_billing_invoices(id) ON DELETE CASCADE,
  company_id TEXT NOT NULL REFERENCES cws_companies(id) ON DELETE CASCADE,
  order_id TEXT NOT NULL REFERENCES cws_billing_orders(id) ON DELETE CASCADE,
  mode TEXT NOT NULL CHECK(mode IN ('test','live')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','sending','sent','failed','not_configured','test_blocked')),
  attempts INTEGER NOT NULL DEFAULT 0,
  claim_id TEXT,
  provider_message_id TEXT,
  attempted_at TEXT,
  next_attempt_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  accepted_at TEXT,
  last_error_code TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX cws_billing_invoice_mail_due ON cws_billing_invoice_mail(mode,status,next_attempt_at);
CREATE INDEX cws_billing_invoice_mail_company ON cws_billing_invoice_mail(company_id,order_id);
CREATE TRIGGER cws_billing_invoice_mail_issue AFTER INSERT ON cws_billing_invoices
BEGIN
  INSERT INTO cws_billing_invoice_mail(invoice_id,company_id,order_id,mode)
  VALUES(NEW.id,NEW.company_id,NEW.order_id,NEW.mode);
END;
