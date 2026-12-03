# CWS Planning — productiedomeinen

## Bronconfiguratie

De productieconfiguratie gebruikt `https://www.cws-planning.nl` voor de website en `https://app.cws-planning.nl` voor de beschermde app. De bestaande Pages-projecten `cws-planning` en `planning`, productie-D1 en bedrijfsgegevens blijven dezelfde. Deze bronwijziging voert geen DNS-, Access-, provider- of databasehandelingen uit.

De demo blijft op `https://cws-planning-demo.pages.dev` met de afzonderlijke `DEMO_DB`. De publieke issuer voor ondertekende demotoegang wordt wel `https://www.cws-planning.nl`. Preview houdt zijn bestaande `r05-staging`-origins en afzonderlijke databases.

De bron verwacht een afzonderlijke Cloudflare Access-app voor `r05-staging.planning-cop.pages.dev`. De preview-audience is `ccbd49b3c205d513542db9f56dded714640ba7252dd120ff60fe42614e645f39`; productie behoudt `c6b45e3bed2ca483b0b56e179b577022a60714466528545d2de8f7c2d49fcba7`. Beide gebruiken dezelfde vertrouwde teamissuer. Een token voor de ene omgeving wordt door de andere geweigerd. Publiceer ook de previewconfiguratie voordat de staginghost definitief aan de afzonderlijke interne Access-app wordt gekoppeld. Klanttoegang op de productie-app mag de stagingbestemming niet omvatten.

`scripts/build-release.mjs` en de drie Wrangler-configuraties bevatten dezelfde origins. De releasebuild genereert daarmee canonical-links, Open Graph, sitemap, robots, appverwijzingen en de democonfiguratie. Losse runtimewijzigingen vervangen deze build niet.

## Publicatie

1. Verifieer de domeinbindingen en HTTPS-certificaten. Bescherm de nieuwe apphost met Cloudflare Access en controleer de echte issuer en audience tegen de bronconfiguratie.
2. Gebruik de volledige, schone kandidaatcommit of het exacte bronarchief. Voer `npm run build:release -- --environment=production --commit=<volledige-SHA>` uit. Dit voert de bestaande verificatie uit en maakt een manifest voor dezelfde bron. Een gerichte test of losse assetbuild is geen vervanging van dit releasebewijs.
3. Na review publiceert `npm run deploy:release -- --environment=production --commit=<volledige-SHA>` in de bestaande volgorde demo, app, website. Er is voor deze domeinwijziging geen databasemigratie nodig.
4. Controleer op de nieuwe adressen: website, canonical/robots/sitemap, app-login, identiteit/bedrijfskeuze, bestaande D1-planning, demoaanvraag en de drie demo-opties. De browser heeft op het nieuwe appdomein eigen cookies en opslag; zorg dat wijzigingen op de oude app zijn opgeslagen.
5. Verifieer de domeinproperty in Search Console en dien `https://www.cws-planning.nl/sitemap.xml` in nadat die bereikbaar is. Richt de apex-naar-www-redirect afzonderlijk in met behoud van pad en query.

## Bestaande betalingen en mail

De bestaande publieke `https://cws-planning.pages.dev/api/billing/webhook` blijft beschikbaar. Nieuwe betalingen en abonnementen gebruiken de nieuwe runtime-origin; bestaande Mollie-objecten kunnen hun oude callback behouden. Voeg daarom geen algemene redirect over de oude host of zijn API-routes toe. Behoud de bij bestaande betalingen horende providerkey en webhooksecret.

Deze wijziging activeert geen livebetaling, wijzigt geen tarieven of voorwaarden en voegt geen aanmeldprovider toe. Verkopersprofiel, betaalvrijgave, echte providerproeven en mailbox/uitnodigingsmail worden afzonderlijk gecontroleerd. De nieuwe app-origin wordt ook gebruikt voor nieuw aangemaakte uitnodigingslinks.

## Gerichte regressiecontrole

`tests/release/unit/domain-migration.test.mjs` controleert de productie- en previewconfiguraties samen, de exacte login- en billingorigins, behoud van de livebetalingsblokkade, een echte onderteken-/verificatiestap voor de demo-issuer, gegenereerde SEO voor alle productie- en previewpagina's en productieherkenning in de appdiagnostiek. De tests gebruiken uitsluitend lokale fixtures en bewijzen geen externe activering.
