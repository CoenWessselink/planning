# CWS Planning Google measurement R03 — prepared, not activated

19 December 2026. Base: bb2b6ba3e0bbb59e9e3016bb5514538510fc2112.

The user authorized fixing the German indexing, sitemap submission and GA4/CrUX connections, using remote access when needed. This change prepares a public-website GA4 integration. It is not a completed Google account connection or a production release.

Current Google connection: Search Console read-only; Google Analytics consent absent; CrUX personal API key absent. The three German core URLs are still unknown/old 404 in Google's stored inspection data. The existing published website returns valid, indexable German HTML.

Activation awaits authorization to use the operator’s existing signed-in Google session. No Google account settings have been changed.

## Prepared implementation

- Basic consent mode in NL/DE/EN: no Google resource loads before affirmative consent. A refusal persists. Footer preferences allow changing the decision.
- Withdrawal disables the integration, removes its own prefixed cookies and reloads all open participating tabs through storage events.
- Public canonical page addresses omit query strings and fragments. The event adapter accepts a fixed vocabulary and discards unknown fields. Trial/demo clicks remain intentions; no invented sign_up or purchase events.
- Account, payment and enquiry forms are excluded. The privacy document offers preferences without measuring that document itself.
- A dated website analytics supplement distinguishes the updated website notice from the original December 3 downloads. Original contract documents are not rewritten.
- The middleware permits only the required Google tag/Analytics origins on canonical marketing HTML. Application, private, API and preview policies remain isolated.
- website/analytics.json deliberately contains empty IDs. Without a verified measurement ID the build adds no active analytics markup or consent interface. Do not replace these with guessed IDs or deploy the test-only identifiers.

## Verification

49 website, routing, SEO, release and analytics unit/integration checks pass. An isolated browser fixture passes in NL, DE and EN, including no network calls before choice, refusal persistence, one page_view per page, safe event fields, privacy controls, withdrawal across tabs and exclusion of private forms. Fixture requests are fulfilled from local files and a test-only tag stub; nothing is sent to Google. This is not proof of actual GA4 ingestion.

## Remaining work after Chrome authorization

1. Reuse the appropriate signed-in Google account. In Search Console, submit the existing https://www.cws-planning.com/sitemap.xml and request indexing for the three affected German core URLs. Verify acceptance and distinguish submission from indexing.
2. Connect Google Analytics in the same GSC Wizard account. Find the real CWS Planning property and web stream, or prepare a suitable one if none exists. Stop for any required human terms acceptance or authentication step. Keep optional sharing/advertising features disabled. Review enhanced measurement to avoid unintended form/search URL collection.
3. Record the actual property ID and measurement ID in website/analytics.json; link the property to the Search Console site in GSC Wizard.
4. Configure an owner-controlled Google Cloud API key restricted to Chrome UX Report API; save it through GSC Wizard's Core Web Vitals API Key control. Never commit or print the key. Test personalKeyOnly and distinguish configured-but-insufficient-traffic from absent configuration.
5. Recheck current main and preserve concurrent work. Run checks with the real configuration, deploy website only and verify production CSP, consent behavior, GA4 request/Realtime receipt, sitemap acceptance and Google inspection state. Do not claim immediate indexing or populated CrUX history.
