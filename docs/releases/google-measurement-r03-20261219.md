# CWS Planning Google measurement R03

19 December 2026. Base: bb2b6ba3e0bbb59e9e3016bb5514538510fc2112.

The public website now targets the verified CWS Planning GA4 web stream, with consent in Dutch, German and English. Existing application work is retained. The website-only release must be followed by production consent, CSP and GA4 Realtime checks; account configuration alone does not prove live collection.

## Verified Google configuration

- Search Console accepted resubmission of https://www.cws-planning.com/sitemap.xml on 19 December 2026. Its discovered-page count still reflects Google's earlier read. The live sitemap contains 288 public URLs.
- Google accepted indexing requests for /de/functies/projectplanning/, /de/functies/capaciteitsplanning/ and /de/functies/modules/planbord/. These are priority crawl requests, not confirmation that the URLs are indexed. All three live pages return indexable German HTML.
- GSC Wizard has read-only Google Analytics access under the existing owner account. It links https://www.cws-planning.com/ to the separate CWS Planning Website property 571002909. The other existing property remains separate.
- Verified web stream: 16586938279, URL https://www.cws-planning.com, measurement ID G-T40864ZW4M. Reporting timezone is Netherlands and currency EUR. Enhanced measurement was disabled before deployment to avoid automatic form/search/outbound collection.
- Chrome UX Report API is enabled in the existing CWS Planning Google Cloud project cws-planning-login-20261203. A dedicated owner-controlled key is restricted to that API and saved in GSC Wizard. No secret is stored in this repository. A personalKeyOnly request succeeds with noData: Google currently has insufficient real Chrome traffic for this origin. No CrUX score or history is invented.

## Website behavior

- Basic consent mode in NL/DE/EN: no Google resource loads before affirmative consent. A refusal persists. Footer preferences allow changing the decision.
- Withdrawal disables the integration, removes its own prefixed cookies and reloads open participating tabs through storage events. Consent choices and configured cookies expire after 180 days.
- Canonical public page addresses omit query strings and fragments. Referrers contain only an origin. Event parameters use a fixed vocabulary and discard unknown fields. Trial/demo clicks remain intentions; no invented sign_up or purchase events.
- Account, payment and enquiry forms are excluded. The privacy document offers preferences without measuring that document itself.
- A dated website analytics supplement distinguishes the updated website notice from the original December 3 downloads. Original contract documents are not rewritten.
- The middleware permits only the required Google tag/Analytics origins on canonical marketing HTML. Application, private, API and preview policies remain isolated.

## Pre-release verification

49 website, routing, SEO, release and analytics checks pass with the verified configuration. The production build includes 288 measured public documents and three unmeasured privacy documents with preferences. An isolated browser test passes in NL, DE and EN: no Google requests before choice, persistent refusal, one page_view per page, safe event fields, privacy controls, withdrawal across tabs and exclusion of private forms.

The isolated browser test uses the production build and a local tag stub; external requests are blocked. It does not prove actual GA4 ingestion.

## Production verification

The initial R03 deployment ccd305b6-ba39-4b48-be14-8419ced00f66 (source ad68a0c) passed a live audit of all 288 sitemap pages, 16 exact asset comparisons, three redirects, six private pages and three privacy preference documents. On a clean isolated browser visit, no Google resource loaded before choice or after refusal and reload. After permission, Google Analytics requests returned HTTP 204 and GA4 Realtime for property 571002909 confirmed one page_view and one product_view from the operator's test. These are test observations, not customer conversions.

The final copy correction explains that exercise changes stay within the example. It avoids the former absolute claim that nothing is transmitted, since optional analytics can record allowlisted click intentions after consent. The homepage script has a new cache version. The completed release report records the final deployment and repeated live checks.
