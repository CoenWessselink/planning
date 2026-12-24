-- UTC dates. Count first live guest purchases attributed to Google search
-- in the same tab, not subscriptions renewed or refunds occurring later.
SELECT paid_day, landing, purchases
FROM cws_organic_paid_daily
WHERE paid_day >= date('now','-13 months')
ORDER BY paid_day DESC, purchases DESC, landing;
