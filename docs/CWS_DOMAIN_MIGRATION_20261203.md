# CWS Planning — productiedomeinen

## Bronconfiguratie

De productieconfiguratie gebruikt `https://www.cws-planning.com` voor de website en tijdelijk het oorspronkelijke beschermde `https://planning-cop.pages.dev` voor de app. Op 4 december 2026 is deze herstelroute voorbereid omdat de Access-callback op `app.cws-planning.com` HTTP 404 gaf, terwijl de oorspronkelijke Pages-host een herkenbare Access-foutrespons gaf. Dit is geen bewijs van een voltooide OTP-login; die moet vóór functionele vrijgave afzonderlijk tot de juiste bedrijfscontext en betaalpagina worden doorlopen. De bestaande Pages-projecten `cws-planning` en `planning`, productie-D1 en bedrijfsgegevens blijven dezelfde. Deze bronwijziging voert geen DNS-, Access-, provider- of databasehandelingen uit.

Loginbestemmingen, gegenereerde aanmeld-/beheerlinks en nieuwe Mollie-terugkeerlinks volgen dezelfde vaste `CWS_APP_URL`. Controleer vóór publicatie de bestaande runtimebinding `CWS_APP_ORIGIN`: uitnodigingen geven deze optionele waarde voorrang. Zij moet ontbreken of exact `https://planning-cop.pages.dev` zijn; een achtergebleven custom-hostwaarde mag niet actief blijven. De runtimebinding is niet opgenomen in deze bronconfiguratie. Bestaande browsercookies en lokaal opgeslagen concepten blijven per origin gescheiden; bestaande betaal- en uitnodigingslinks worden niet achteraf herschreven. Er is geen automatische domeinfallback of ruimere authenticatiepolicy toegevoegd.

Herstel `app.cws-planning.com` pas als primaire app-origin nadat de eigen Access-bestemming, policy, issuer/audience en volledige OTP-terugkeer aantoonbaar werken. Wijzig daarna de twee productieconfiguraties en de release-origin samen en voer de gerichte route-/betaal-/uitnodigingscontroles opnieuw uit. De openbare `.com`-website, demo, preview, prijzen, mail en geheime bindings blijven ongewijzigd.

De demo blijft op `https://cws-planning-demo.pages.dev` met de afzonderlijke `DEMO_DB`. De publieke issuer voor ondertekende demotoegang wordt wel `https://www.cws-planning.com`. Preview houdt zijn bestaande `r05-staging`-origins en afzonderlijke databases.

De bron verwacht een afzonderlijke Cloudflare Access-app voor `r05-staging.planning-cop.pages.dev`. De preview-audience is `ccbd49b3c205d513542db9f56dded714640ba7252dd120ff60fe42614e645f39`; productie behoudt `c6b45e3bed2ca483b0b56e179b577022a60714466528545d2de8f7c2d49fcba7`. Beide gebruiken dezelfde vertrouwde teamissuer. Een token voor de ene omgeving wordt door de andere geweigerd. Publiceer ook de previewconfiguratie voordat de staginghost definitief aan de afzonderlijke interne Access-app wordt gekoppeld. Klanttoegang op de productie-app mag de stagingbestemming niet omvatten.

`scripts/build-release.mjs` en de drie Wrangler-configuraties bevatten dezelfde origins. De releasebuild genereert daarmee canonical-links, Open Graph, sitemap, robots, appverwijzingen en de democonfiguratie. Losse runtimewijzigingen vervangen deze build niet.

## Taalpagina's en canonical-host

De 46 openbare informatiepagina's bestaan als statische Nederlandse HTML op de bestaande paden, Duitse HTML onder `/de/` en Engelse HTML onder `/en/`. Elke taalpagina heeft een eigen canonical, HTML-taal en dezelfde wederkerige `hreflang`-groep met Nederlands als `x-default`. De sitemap bevat uitsluitend deze 138 indexeerbare URL's. De tien account-, betaal- en juridische routes blijven zonder taalduplicaten beschikbaar en krijgen `noindex`; hun interface kan de gevraagde taal via `?lang` voortzetten. Preview blijft `noindex` met een lege sitemap.

Cloudflare Pages ondersteunt geen hostafhankelijke regels in `_redirects`. Daarom voeren alleen de bekende marketingdocumentgroepen, plus `robots.txt` en `sitemap.xml`, de gedeelde middleware uit. De zes bestaande openbare API-routes en het exacte productvideopad blijven afzonderlijk toegestaan; `/*`, `/api/*`, de app en private API-routes worden niet toegevoegd. Statische beelden, scripts en fonts blijven buiten deze extra Functions-aanroepen.

Alleen als de productieconfiguratie `https://www.cws-planning.com` voorschrijft, krijgen `GET` en `HEAD` op `cws-planning.pages.dev`, `cws-planning.com` en het geverifieerde bestaande `www.cws-planning.nl` een permanente 308 naar het equivalente pad op `www.cws-planning.com`. Pad en query blijven behouden; HTTP op het canonical-host krijgt voor dezelfde documentroutes HTTPS. Deze redirect laat POST/PUT/PATCH/DELETE/OPTIONS, API's, betaalwebhooks, apphosts, previewhosts en onbekende hosts ongemoeid. Het nog niet afzonderlijk geverifieerde apex-host `cws-planning.nl` is geen redirectbron. Redirectresponses krijgen `no-store`, omdat oude klantlinks bestelgegevens in de query kunnen hebben.

Een ontbrekende of afwijkende runtime-origin schakelt de hostredirect niet in. De nieuwe domeinen, TLS en de bescherming van `app.cws-planning.com` moeten dus aantoonbaar gereed zijn voordat de volledige .com-productieconfiguratie wordt gepubliceerd. De bronwijziging alleen bewijst dit niet.

## Publicatie

1. Verifieer de domeinbindingen en HTTPS-certificaten. Bescherm de nieuwe apphost met Cloudflare Access en controleer de echte issuer en audience tegen de bronconfiguratie.
2. Gebruik de volledige, schone kandidaatcommit of het exacte bronarchief. Voer `npm run build:release -- --environment=production --commit=<volledige-SHA>` uit. Dit voert de bestaande verificatie uit en maakt een manifest voor dezelfde bron. Een gerichte test of losse assetbuild is geen vervanging van dit releasebewijs.
3. Na review publiceert `npm run deploy:release -- --environment=production --commit=<volledige-SHA>` in de bestaande volgorde demo, app, website. Er is voor deze domeinwijziging geen databasemigratie nodig.
4. Controleer op de nieuwe adressen: website, canonical/robots/sitemap, app-login, identiteit/bedrijfskeuze, bestaande D1-planning, demoaanvraag en de elf brancheopties in de demo. De browser heeft op het nieuwe appdomein eigen cookies en opslag; zorg dat wijzigingen op de oude app zijn opgeslagen.
5. Verifieer de domeinproperty in Search Console en dien `https://www.cws-planning.com/sitemap.xml` in nadat die bereikbaar is. Controleer de brongebonden apex-naar-www-redirect en beide legacy-hosts met behoud van pad en query.

## Bestaande betalingen en mail

De bestaande publieke `https://cws-planning.pages.dev/api/billing/webhook` blijft beschikbaar. Nieuwe betalingen en abonnementen gebruiken de nieuwe runtime-origin; bestaande Mollie-objecten kunnen hun oude callback behouden. Voeg daarom geen algemene redirect over de oude host of zijn API-routes toe. Behoud de bij bestaande betalingen horende providerkey en webhooksecret.

Een correct ondertekende demolink die vlak vóór de uitrol door `www.cws-planning.nl` is afgegeven kan nog worden ingewisseld. Deze compatibiliteit geldt uitsluitend bij de nieuwe productie-issuer `www.cws-planning.com` en exact dezelfde productie-demo-audience. HMAC, eenmalige inwisseling, uitgiftetijd en de oorspronkelijke geldigheid van vijf minuten blijven verplicht. Preview en andere issuers/audiences krijgen geen uitzondering. Bestaande demosessies blijven gekoppeld aan hun eigen demo-cookie en database.

De bestaande mailbox `info@cws-planning.nl`, verkopersgegevens en geversioneerde juridische inhoud blijven behouden. Een websiteadres maakt niet automatisch een werkende .com-mailbox. Juridische webverwijzingen naar het bestaande www-host komen via de gerichte redirect bij dezelfde pagina op .com uit; reeds aanvaarde documentversies worden niet achteraf herschreven.

Deze wijziging activeert geen livebetaling, wijzigt geen tarieven of voorwaarden en voegt geen aanmeldprovider toe. Verkopersprofiel, betaalvrijgave, echte providerproeven en mailbox/uitnodigingsmail worden afzonderlijk gecontroleerd. De nieuwe app-origin wordt ook gebruikt voor nieuw aangemaakte uitnodigingslinks.

## Gerichte regressiecontrole

`tests/release/unit/domain-migration.test.mjs` controleert de productie- en previewconfiguraties samen, de exacte login- en billingorigins, behoud van de livebetalingsblokkade, een echte onderteken-/verificatiestap voor de demo-issuer, gegenereerde SEO voor alle productie- en previewpagina's en productieherkenning in de appdiagnostiek. De tests gebruiken uitsluitend lokale fixtures en bewijzen geen externe activering.

`tests/release/unit/website-canonical-routing.test.mjs` controleert de Functions-perimeter, GET/HEAD-redirects met gecodeerde queryparameters, HTTPS, behoud van webhook-/API-handlers en het ontbreken van redirects op app, preview, onbekende hosts of schrijfacties. De bestaande productvideotests blijven de echte range-bytes door dezelfde middleware controleren.

`scripts/review-deployment.mjs` controleert na publicatie alle 148 gegenereerde HTML-routes, 138 sitemaplocaties, canonical/hreflang, statische taal, de bekende legacy-hosts en hun nog beschikbare openbare auth-API. Login, echte betaling en klantdata vereisen daarnaast de bestaande functionele controles.

De productiecontrole vraagt ook `/cdn-cgi/access/authorized` op de gekozen app-origin op, zonder token, query, cookies of het volgen van redirects. Op 4 december 2026 gaf het custom domain hier een kale Cloudflare-404 terwijl de gewone beheerroute wel naar inloggen verwees. De werkende Pages-host gaf op dezelfde ongeldige, anonieme callback HTTP 400 met een Cloudflare Access-foutpagina. De review vereist die waargenomen foutrespons en keurt een 404, generieke foutpagina of andere status af. Dit is een gerichte routeringscontrole, geen door Cloudflare gegarandeerd statuscontract en geen bewijs van een geslaagde aanmelding. Het rapport vermeldt daarom `authenticatedFlowVerified: false`; een echte OTP-aanmelding tot en met de juiste bedrijfscontext en betaalpagina blijft afzonderlijk vereist.

Cloudflare waarschuwt in [Pages Known issues](https://developers.cloudflare.com/pages/platform/known-issues/#enable-access-on-your-pagesdev-domain) dat bij een beschermd Pages-domein ook het custom domain een passende Access-configuratie nodig heeft: anders kan de inlogpagina verschijnen terwijl authenticatie niet werkt. Controleer de feitelijke domeinbestemmingen, policy en audience; verruim de toegang niet om deze controle te laten slagen.

Primaire routeringsreferenties: [Cloudflare Pages redirects](https://developers.cloudflare.com/pages/configuration/redirects/) en [Functions routing](https://developers.cloudflare.com/pages/functions/routing/).
