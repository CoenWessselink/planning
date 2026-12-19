# CWS Planning inlogroutes van 19 december 2026

De vaste publieksingang is https://www.cws-planning.com/inloggen/. De app op planning-cop.pages.dev blijft achter Access. De bestaande .com-route gebruikt wrangler.route.toml. Het afzonderlijke wrangler.nl.toml geldt uitsluitend voor de oude .nl-appalias, na controle van bestaande routes. De configuratie op schijf bewijst geen activatie.

Alleen bekende documentpaden met GET of HEAD gaan naar het inlogscherm. Dit omvat nu ook revisies, planning delen en materiaalplanning. Vaste paden mogen in next. Privéparameters gaan in het fragment. Bij een browseraanvraag met parameters combineert een vaste pagina met CSP en no-store de query en het bestaande fragment. Alle overige verzoeken, API, Access-callbacks en mutaties houden hun eigen beschermde oorsprong. Er is geen sessie-uitgifte of API-proxy.

Controleer vóór en na uitrol beide domeinen, alle methoden en de uiteindelijke bestemming. Waar Access vóór de Worker antwoordt, blijft de Access-configuratie beslissend. Verwijder hiervoor geen beveiliging. Herstel per Worker via de vooraf vastgelegde versie of maak uitsluitend de toegevoegde route ongedaan.

## Historische herstelprocedure van 4 december 2026

Onderstaande directe documentredirect naar Pages en het beschreven querygedrag zijn vervangen. Gebruik de oude verwachte uitkomsten alleen bij terugzetten van die oudere versie.

# Tijdelijke herstelroute voor CWS Planning

Deze map bevat de bron, configuratie en herstelprocedure. Een broncommit legt
geen actuele activatiestatus vast. Lees de werkelijke Cloudflare-route en
deployment vóór publicatie, controle of terugdraaien opnieuw.

## Doel en voorwaarden

Deze afzonderlijke Worker stuurt bekende documentlinks op
`app.cws-planning.com` tijdelijk door naar `https://planning-cop.pages.dev`.
De bestaande Pages-app, Access-policy, backend-JWT-validatie, D1, R2 en
gebruikersrechten blijven de bron voor de dienstverlening.

Publiceer eerst de samenhangende herstelversie met
`https://planning-cop.pages.dev` als primaire app-origin: productie
`CWS_APP_URL`, eventuele `CWS_APP_ORIGIN`, beide gegenereerde builds en hun
`cws-public-config.appOrigin` moeten overeenkomen. De huidige checkout weigert
terecht een andere origin; een redirect zonder die aanpassing veroorzaakt een
handofflus. `CWS_PUBLIC_URL` en de publieke Mollie-webhook blijven ongewijzigd.

Een kale Access-callback die HTTP 400 geeft bewijst alleen dat de handler bestaat.
Controleer de echte inlogroute en checkout op de Pages-host, inclusief de
terugkeerbestemming na OTP en eventuele multi-domain-cookie-redirects. Wijzig
geen Access-policy of beveiligingscontrole om die controle te laten slagen.

## Exact gedrag

- Alleen de host `app.cws-planning.com`, zonder afwijkende poort, komt in aanmerking.
- Alleen `GET` en `HEAD` op `/`, `/index.html`, `/app`, `/beheer`, `/inloggen`,
  `/uitnodiging`, `/betalen` en `/betalen/status` worden omgeleid. Voor de
  genoemde groepen zijn ook `/index.html` en een afsluitende slash toegestaan.
- Pad en querystring blijven behouden. De doelorigin staat vast en kan niet
  door `next`, `redirect`, een token of een ander queryveld worden veranderd.
- De reactie is een tijdelijke `302` met `Cache-Control: no-store` en
  `Referrer-Policy: no-referrer`.
- API-, asset-, onbekende document- en `/cdn-cgi/`-paden, en alle andere
  HTTP-methoden, gaan met het originele Request-object door naar de bestaande
  same-origin Pages-afhandeling. De Worker maakt geen cross-origin API-proxy.
- Een onverwachte host wordt afgewezen met HTTP 404; daarvoor wordt geen fetch
  uitgevoerd.
- De Worker leest geen requestbody of cookies, maakt geen sessie en kopieert
  geen credentials naar de doelhost. Hij bevat geen applicatie-, database-,
  opslag- of secretbindings. Workers.dev, preview-URL's en observability zijn uit.

Cloudflare beheert `/cdn-cgi/access/*` zelf. De Worker repareert geen al
geopende mislukte callback. Start een nieuwe aanmelding via de herstelde
bestellink; een callbacktoken wordt niet naar een andere host overgezet.

## Publicatie en route activeren

1. Lees en bewaar de bestaande Worker-routes van zone
   `bd5170ff90aed1c1371f4e4a00704596`, de Pages-custom-domain-associatie en de
   productie-deployment. Controleer of `app.cws-planning.com/*` of een specifiekere
   route al wordt gebruikt. Overschrijf geen bestaande andere Worker-route.
2. Controleer dat de Pages-host de bedoelde bestaande productieomgeving en
   Access-policy gebruikt. Publiceer en controleer de primaire app-originwijziging.
3. Draai vanuit de repository:

   ```sh
   node --test tests/release/unit/access-origin-recovery.test.mjs
   ```

4. `wrangler.toml` is uitsluitend voor een upload zonder publieke route.
   `wrangler.route.toml` is een afzonderlijk, expliciet activatiebestand met
   precies de bedoelde zone en route. Het wordt niet door de bestaande
   applicatie-builds of deployscripts ingelezen. Activeer het pas nadat de
   voorafgaande controles zijn uitgevoerd.
5. Controleer live met redirects uit: een bekende documentroute geeft precies
   één `302` naar de vaste Pages-host met hetzelfde pad en dezelfde query;
   onbekende routes, API's en mutaties krijgen deze redirect niet.
6. Doorloop daarna bestellen, OTP, bedrijfskeuze, checkout en een bestaande
   betaalstatuslink. Een eigen Access-hostname-policy kan al vóór de Worker
   ingrijpen: bevestig daarom dat de route werkelijk wordt bereikt.

## Bestaande betalingen en browsergegevens

Nieuwe Mollie-retourlinks gebruiken de herstelde runtime-app-origin. Bestaande
bestellingen behouden hun bestaande return-URL; de documentredirect van
`/betalen/status/` bewaart `orderId`, `company` en `lang`. Maak daarvoor geen
vervangende betaling aan. De webhook blijft op de openbare website.

De bedrijfskeuzecookie, lokale voorkeuren, formulieren en herstelkopieën zijn
origingebonden. Een gebruiker kan opnieuw een bedrijf moeten kiezen. De backend
controleert de toegang; een company-parameter verleent geen rechten. Wis de oude
browseropslag niet en kopieer geen sessiecookies. Niet-gesynchroniseerde lokale
wijzigingen vragen afzonderlijk herstel vanuit hun oorspronkelijke host.

## Terugdraaien

1. Lees de huidige routes en verifieer dat de specifieke geregistreerde route
   nog bij `cws-planning-access-compat-20261204` hoort. Verwijder uitsluitend die
   route, of herstel de precies vastgelegde voorafgaande routeconfiguratie als
   een bestaande route bewust werd gewijzigd. Laat gelijktijdige wijzigingen intact.
2. Controleer dat het custom domein weer via de bestaande Pages-associatie loopt.
3. Verwijder pas daarna de afzonderlijke Worker, nadat is vastgesteld dat hij
   geen andere routes of domeinkoppelingen heeft.
4. Verwijder of wijzig geen Pages-project, Pages-custom-domain-associatie,
   DNS-record, Access-app, database, opslagbinding of betaling voor deze rollback.
5. De primaire app-originwijziging is een afzonderlijke bronrelease. Zet die pas
   terug wanneer `app.cws-planning.com` een aantoonbaar werkende Access-login en
   checkout heeft. Verifieer beide builds en runtime-origin samen.

## Primaire referenties

- [Cloudflare: tijdelijke Worker Route vóór een bestaande Pages-custom-domain](https://developers.cloudflare.com/workers/static-assets/migration-guides/migrate-from-pages/)
- [Cloudflare: routes en same-origin fetch naar de bestaande origin](https://developers.cloudflare.com/workers/configuration/routing/routes/)
- [Cloudflare: Access wordt vóór de Worker toegepast](https://developers.cloudflare.com/workers/configuration/cloudflare-access/)
- [Cloudflare: beheerde cdn-cgi-endpoints](https://developers.cloudflare.com/fundamentals/reference/cdn-cgi-endpoint/)
