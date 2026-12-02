# Incident R06 — Cloudflare Access, 2 december 2026

**Status:** oorzaak en herstelcriteria vastgelegd. De release-uitkomst wordt toegevoegd na controle van de daadwerkelijke productieversie.

## Zichtbaar incident en te behouden gegevens

`GET /api/companies` gaf in productie HTTP 503 met de melding “Cloudflare Access certificaten konden niet worden opgehaald.” Daardoor werd de bedrijfsbootstrap niet geladen en kon de toepassing de bedrijfsgegevens niet beschikbaar maken.

De vastgelegde productie-uitgangsstand is **versie 3771 met 128 projecten**. De hotfix moet deze gegevens en bestaande functies behouden. Voor deze correctie zijn geen datamigraties nodig.

## Oorzaak en beperkte correctie

Het certificaatverzoek naar `https://dry-queen-2690.cloudflareaccess.com/cdn-cgi/access/certs` gebruikte `redirect: 'error'`. De bron configureert `compatibility_date = '2026-08-12'`, zonder `fetch_redirect_error`. Volgens de [officiële Cloudflare-compatibiliteitsdocumentatie](https://developers.cloudflare.com/workers/configuration/compatibility-flags/#reject-redirects-in-fetch) wordt deze redirectmodus bij die instelling met een `TypeError` afgewezen vóór verzending. Standaardondersteuning begint pas bij compatibiliteitsdatum 2026-12-22; eerdere datums vereisen de expliciete vlag. [Pages Functions gebruikt de Workers-runtime](https://developers.cloudflare.com/pages/functions/), dus deze beperking geldt hier ook.

De algemene foutafhandeling vertaalde de exception naar `ACCESS_JWKS_UNAVAILABLE` en HTTP 503. Bereikbaarheid van het certificaatadres vanuit een gewone browser bewijst daarom niet dat dit verzoek vanuit de Function werkt.

De gerichte correctie gebruikt `redirect: 'manual'` bij zowel de Access-JWKS-opvraag als de Mollie-koppeling, waar dezelfde onverenigbare optie voorkwam. [Workers retourneert daarmee een redirectrespons zonder deze te volgen](https://developers.cloudflare.com/workers/runtime-apis/fetch/). Niet-succesresponsen blijven afgewezen: de correctie blijft fail-closed. Er wordt geen alternatieve sleutelserver vertrouwd. Handtekening, algoritme, issuer, audience en geldigheidstijden blijven gecontroleerd volgens de [Access-validatievereisten](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/).

## Waarom eerdere controles dit misten

De 546 eerdere releasechecks bevatten geen uitvoering van dit authenticatiepad in de echte Workers-runtime. De authunit draaide onder Node met een volledig gemockte `global.fetch` en verwachtte zelfs `redirect === 'error'`. Integratie-, browser- en productiekopiecontroles gebruikten lokale auth-bypass. Functions werden gecompileerd, maar het certificaatverzoek werd niet in `workerd` uitgevoerd. De anonieme HTTP-controle eindigde bij de Access-redirect.

Cloudflare beschrijft expliciet dat [Node-tests anders kunnen werken dan uitvoering in workerd](https://developers.cloudflare.com/workers/testing/miniflare/writing-tests/). Een compilatie of gesimuleerde fetch dekt deze runtimebeperking niet.

## Nieuwe gate en definitie van geslaagd

De verplichte releaseopdracht `npm run verify` bevat nu `npm run test:runtime`, met een gepinde `workerd` en dezelfde compatibiliteitsinstellingen. De proef voert de echte authmodule uit met een tijdelijke RSA-sleutel, zonder lokale auth-bypass of internettoegang. Ze reproduceert de oorspronkelijke fout, controleert een geldige handtekening en weigert vervalste tokens en alle redirectstatussen. De vier controles zijn lokaal onder Linux geslaagd; de Windows-releasegate en productiecontrole moeten afzonderlijk slagen.

Het incident is pas opgelost wanneer een ingelogde gebruiker op de daadwerkelijke productieversie `/api/companies` succesvol gebruikt, de bedrijfsbootstrap en bestaande gegevens geladen ziet en de behouden productiegegevens zijn gecontroleerd. Een anonieme 200/302, groene Node-suite of geslaagde deployment alleen voldoet niet. Deploymentidentificatie en het resultaat van deze livecontrole volgen hier na uitvoering.

