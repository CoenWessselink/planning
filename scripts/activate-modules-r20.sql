-- Run separately after reviewing the R20 prices and documents. The historical
-- catalog, seller, approvals, customer records and provider schedules are untouched.
-- The old storefront stays active until all six offers match the reviewed templates.
INSERT OR IGNORE INTO cws_billing_plans(id,name,interval,payment_type,amount_cents,seat_limit,module_ids_json,enabled)
SELECT id,name,interval,payment_type,amount_cents,seat_limit,module_ids_json,1 FROM cws_modular_offers
WHERE EXISTS(SELECT 1 FROM cws_billing_config WHERE id=1 AND enabled=1 AND approved=1
  AND currency='EUR' AND tax_rate_bps=2100 AND terms_version IN ('cws-b2b-2026-12-03-v2','cws-b2b-2026-12-29-v3'));
UPDATE cws_billing_config SET terms_version='cws-b2b-2026-12-29-v3',updated_at=CURRENT_TIMESTAMP
WHERE id=1 AND enabled=1 AND approved=1 AND currency='EUR' AND tax_rate_bps=2100
AND terms_version='cws-b2b-2026-12-03-v2'
AND (SELECT COUNT(*) FROM cws_billing_plans p JOIN cws_modular_offers m ON m.id=p.id WHERE p.enabled=1
  AND p.name=m.name AND p.interval=m.interval AND p.payment_type=m.payment_type AND p.amount_cents=m.amount_cents
  AND p.seat_limit=m.seat_limit AND p.module_ids_json=m.module_ids_json)=6;
SELECT terms_version,approved,enabled FROM cws_billing_config WHERE id=1;
