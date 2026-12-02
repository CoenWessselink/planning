# CWS Planning

CWS Planning R11 combineert een openbare website, een beveiligde planningsapp en bedrijfsbeheer voor meerdere organisaties. De bestaande 19 modules blijven beschikbaar; gegevens, gebruikersrollen, bestanden en abonnementen worden per bedrijf beheerd.

De [taakindeling](docs/TASK_HIERARCHY.md) biedt per regel uitspringen, inspringen, omhoog, omlaag, kopiëren en verwijderen. Dezelfde bewerkingen werken in menu's, meervoudige selectie en de mobiele planning. Fases ontstaan automatisch, behouden oorspronkelijk werk en tellen onderliggende uren eenmaal mee.

De [R11-correctie](docs/R11_CAPACITEIT_PER_PERIODE.md) toont beschikbare afdelingsuren, benodigde planninguren en het verschil per datumkolom boven de projectregels. De losse totaalbalk en afdruk gebruiken dezelfde gekozen periode; de vaste projectkolommen behouden hun projectbudgetvergelijking.

De [R10-aanvulling](docs/R10_CAPACITEIT_PERIODEN.md) beschrijft de neutrale capaciteitstotalen, instelbare dag- en maandperioden en een exacte vrije periode bij dag, week en maand. De afdruk neemt dezelfde grenzen over.

De [R09-aanvulling](docs/R09_CAPACITEIT_INLINE.md) beschrijft rechtstreeks wijzigen in de capaciteitscellen zonder pop-up, afdelingskleuren op samengevouwen projectregels, passende projectkolommen en een vaste afdrukregelhoogte in Gantt.

De [R08-handleiding](docs/R08_PROJECTBUDGET_DAGUREN_AFDRUK.md) beschrijft projectbudget versus benodigde Gantt-uren, rechtstreeks bewerkbare daguren, de rapportweergave en gedeelde afdrukinstellingen van A4 tot A0. De vaste Gantt-afdruk blijft één pagina met veertien dagen marge aan beide kanten.

De technische basis is **Cloudflare Pages Functions + D1**, met Cloudflare Access voor de identiteit. D1-versies worden conditioneel en atomair opgeslagen. Private bestanden gebruiken een R2-binding wanneer die is ingericht en anders begrensde D1-opslag.

**Start met de [R05-platformhandleiding](docs/R05_PLATFORM_HANDLEIDING.md)** voor aanmelden, bedrijfsinrichting, uitnodigingen, logo's, klantbeheer, betalingen, omgevingsscheiding en de releaseprocedure.

De R06-aanvullingen zijn vastgelegd in de [platformcontrole](docs/R06_PLATFORM_QA.md), [websitecontrole ten opzichte van R04](docs/R06_WEBSITE_REVIEW.md), [documenten en zoeken](docs/R06_DOCUMENTEN_ZOEKEN.md), [Cloudflare-inloggen](docs/R06_CLOUDFLARE_LOGIN.md) en [release- en herstelplan](docs/R06_RELEASE_PLAN.md). Rapporten gebruiken nu de gekozen project-, status-, week- en scenarioscope en de werkelijke projectbegroting. Herstel vergelijkt een volledige planningsversie, vereist een actuele export en registreert herstel en historie in één transactie.

De bestaande apphost is `planning-cop.pages.dev`. `cws-planning.pages.dev` is gereserveerd voor de openbare website; deze bronbeschrijving bevestigt geen productiepublicatie. Livebetalingen en automatische uitnodigingsmail zijn nog niet gekoppeld. Prijzen, verkopergegevens en voorwaarden moeten eerst worden vastgesteld.

## Releaseprofiel

- Productienaam: `CWS Planning`
- Packageversie: `3.3.3`
- Node.js: `22` of hoger
- Cloudflare Wrangler: exact `4.120.0` via de npm-scripts
- Playwright Test: exact `1.62.1`
- App-output: `dist/`; openbare website: `dist-website/`
- Releasepakketten: afzonderlijke app en website, gebonden aan dezelfde broncommit en verificatie
- D1-binding: `DB`
- D1-databasenaam: `cws-planning-intern`

## Snel lokaal starten

```bash
npm ci
npm run build
npm run dev
```

Open daarna `http://127.0.0.1:8788`.

`npm run dev` gebruikt de meegeleverde lokale Pages/D1-adapter met een afzonderlijke SQLite-testdatabase in `.local-d1/`. Deze adapter is alleen bedoeld voor ontwikkeling en geautomatiseerde tests.

Voor lokaal testen met Wrangler zelf:

```bash
cp .dev.vars.example .dev.vars
npm run db:migrate:local
npm run dev:cloudflare
```

## Volledige kwaliteitscontrole

```bash
npm ci
npm run test:e2e:install
npm run verify
```

De releasepoort bestaat uit:

1. JavaScript- en inline-HTML-syntaxcontrole;
2. statische beveiligingscontrole;
3. unit-tests voor authenticatie, validatie, logo’s, importgrenzen en XLSX;
4. D1-integratietests voor migraties, CAS, gelijktijdige writers, chunking, rollback, herstel, rollen en laatste-adminbescherming;
5. allowlist-build en controle van alle lokale bestandsreferenties;
6. echte Playwright-browsertests voor opstart, D1-opslag, alle productiemodules, project-CRUD, beveiligde bestanden, identiteit, CAS en mobiele weergave.

## Belangrijkste mappen

| Pad | Functie |
|---|---|
| `index.html` | Applicatieshell en beveiligde iframe-communicatie |
| `js/core/` | Centrale browserstate, router, import/export en interactieve planning |
| `layers/` | Functionele modules die in de applicatieshell worden geladen |
| `portal/`, `js/portal/` | Bedrijfsbeheer, uitnodigingen, platformbeheer en abonnementen |
| `website/`, `assets/website/` | Openbare pagina's, SEO, video en marketingbeelden |
| `functions/api/` | Pages Functions voor bedrijfscontext, planning, gebruikers, bestanden, aanvragen en betalingen |
| `migrations/` | Niet-destructieve D1-migraties en integriteits-triggers |
| `scripts/` | Build, lokale server, tests en ingebouwde XLSX-conversie |
| `tests/release/` | Actuele unit-, integratie-, statische en E2E-releaseproeven |
| `dist/`, `dist-website/` | Gegenereerde statische output voor de twee Pages-projecten |

## Productievariabelen

Configureer deze waarden in de Cloudflare Pages-omgeving:

| Variabele | Vereist | Doel |
|---|---:|---|
| `ACCESS_TEAM_DOMAIN` | Ja | Vaste issuer van de bedoelde Cloudflare Access-organisatie |
| `ACCESS_AUD` | Ja | Vaste audience van de Access-app die de planning beschermt |
| `CWS_ACCESS_AUTO_DISCOVERY` | `false` | Legacy configuratie; R06 vertrouwt uitsluitend expliciete issuer en audience |
| `CWS_ACCESS_LOGIN_METHODS` | Voor de publieke inlogpagina | Alleen daadwerkelijk geactiveerde Cloudflare-methoden; deze instelling activeert zelf geen identity provider |
| `CWS_BOOTSTRAP_ADMIN_EMAIL` | Ja bij eerste installatie | Enige identiteit die als eerste admin mag worden aangemaakt wanneer `app_users` nog leeg is |
| `CWS_PLATFORM_ADMIN_EMAILS` | Ja voor platformbeheer | Expliciete lijst platformbeheerders; een bedrijfsbeheerder krijgt deze rechten niet automatisch |
| `CWS_SIGNUP_ENABLED` | Naar keuze | Staat bedrijfsaanmaak door een al geauthenticeerde gebruiker toe; wijzigt geen Cloudflare Access-policy |
| `CWS_MAINTENANCE_TOKEN` | Ja voor onderhoud | Extra geheim voor het expliciete D1-cleanupendpoint |

`CWS_LOCAL_AUTH_BYPASS=true` mag uitsluitend lokaal worden gebruikt en hoort niet in productievariabelen thuis.

De [volledige variabelentabel](docs/R05_PLATFORM_HANDLEIDING.md#runtime-en-buildinstellingen) beschrijft ook website-origins, Mollie, de webhook, mail en optionele bestandsopslag. Geheimen horen in runtime-secretbindings.

## Gebruikersmodel

- Een geauthenticeerde nieuwe gebruiker kan bij ingeschakelde aanmelding een eigen bedrijf in de status `pending` aanmaken. Toegang tot planning vereist een actief bedrijf en een actief lidmaatschap.
- Alleen wanneer `app_users` leeg is, mag het exact geconfigureerde bootstrapadres de eerste admin worden.
- Bedrijfsbeheerders beheren `admin`, `planner`, `viewer` en `afdelingsplanner`; afdelingsrechten worden door de server gecontroleerd.
- Persoonlijke uitnodigingen zijn aan het geverifieerde e-mailadres gebonden. Zonder mailprovider geeft het portaal een deelbare link en meldt het geen verzending.
- De API en D1-triggers beschermen de laatste actieve admin per bedrijf. De oorspronkelijke interne gebruikers en planning blijven onder `internal` behouden.
- Browserherstelgegevens worden per geverifieerde identiteit en bedrijf opgeslagen. Een wissel in een ander tabblad blokkeert de oude context.

## Deployment

De R05-releaseprocedure staat in de [platformhandleiding](docs/R05_PLATFORM_HANDLEIDING.md#release-van-app-en-openbare-website). De ondersteunende documenten zijn:

- [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md)
- [`docs/OPERATIONS.md`](docs/OPERATIONS.md)
- [`docs/RECOVERY.md`](docs/RECOVERY.md)
- [`SECURITY.md`](SECURITY.md)
- [`RELEASE_NOTES.md`](RELEASE_NOTES.md)

Gebruik voor de release van beide projecten `scripts/build-release.mjs` en `scripts/deploy-release.mjs` via de bijbehorende npm-scripts. De omgeving is verplicht, de broncommit wordt vastgelegd en de publicatiestap vereist passend verificatiebewijs. De releasepakketten bevatten elk hun eigen configuratie, Functions en statische output. Preview gebruikt een afzonderlijke database.

Migraties en een gecontroleerde databaseback-up gaan vooraf aan productiepublicatie. `npm run deploy` is een alias voor de gecontroleerde publicatiestap en vereist ook een expliciete omgeving en passend releasebewijs. De meegeleverde configuraties zetten issuer en audience vast en gebruiken afzonderlijke databases voor preview en productie. Een geslaagde build is op zichzelf geen bewijs dat een versie gepubliceerd of live gekoppeld is.
