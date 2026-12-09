-- Renewals use the seller and tax treatment recorded on the original subscription.
CREATE TRIGGER cws_subscription_billing_country
BEFORE UPDATE OF billing_json ON cws_billing_subscriptions
WHEN NEW.canceled_at IS NULL AND (
  json_extract(OLD.seller_snapshot_json, '$.country') IS NULL OR
  json_extract(NEW.billing_json, '$.country') IS NOT json_extract(OLD.seller_snapshot_json, '$.country')
)
BEGIN
  SELECT RAISE(ABORT, 'CWS_SUBSCRIPTION_BILLING_COUNTRY_REVIEW');
END;
