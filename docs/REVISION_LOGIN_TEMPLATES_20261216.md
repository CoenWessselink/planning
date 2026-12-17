# CWS Planning — revisielinks, inlogiconen en Gantt-templates

Datum: 17 december 2026 (Europe/Amsterdam).
Bron: `CoenWessselink/planning`, basis `d02327313284a603515415badf301db63de8a156`.
Werkbranch: `codex/revision-login-gantt-library`.
Status: GEPUBLICEERD. Definitieve releasecontrole geslaagd; live versie en publieke inlogbestemmingen gecontroleerd.

## Probleem en gedrag

- Productie-revisiemails verwezen rechtstreeks naar `app.cws-planning.com/revisie/`. Zonder sessie geeft die host het Cloudflare Access-scherm terug.
- De publieke inlogroute accepteerde revisies en werkpakketten niet als terugkeerbestemming; deze vielen terug naar beheer.
- Gantt schreef een dropdownkeuze naar `UI.chosenTemplate`, maar las die bij het opnieuw tekenen niet terug.
- Vanuit de standaardtakenbibliotheek ontbrak een actie om de template naar het open Gantt-project terug te geven.

## Implementatie

Productielinks voor Gantt- en planbordrevisies, uitnodigingen, werkpakketten, bedrijfsbeheer en betaalstatus gaan via de publieke CWS-inlogpagina. De oorspronkelijke interne route staat in `#cws-open?next=...`. De fragmentgegevens gaan niet mee in het publieke HTTP-verzoek; ook de metadata-aanvraag voor inlogmethoden gebruikt voor deze links alleen het pad. De accountsite ontvangt alleen een willekeurige, tijdelijke nonce. Na terugkeer wordt de opgeslagen bestemming eenmaal gebruikt. Preview- en lokale testlinks blijven in hun eigen omgeving.

De bestaande servercontroles op identiteit, bedrijf, ontvanger, actuele rechten en vervaldatum blijven actief. De allowlist voor navigatie verleent geen toegang. De mailrenderer behoudt de actieknop en controleert het label tegen de bedoelde interne route. Ook gekopieerde uitnodigings- en werkpakketlinks krijgen dezelfde ingang.

De vier CWS-inlogkeuzes hebben lokale SVG-symbolen: passkey, e-mail, Google in de merkkleuren en code. De gewijzigde websitebestanden en scripts gebruiken een nieuwe cacheversie.

Gantt heeft een zichtbare knop **Template kiezen**, met zoeken, bedrijfstakfilter, fase-/taakvoorbeeld en toepassen. Bestaande projecttaken vervangen vraagt eerst bevestiging. Annuleren importeert geen catalogustemplate en verandert geen planning. De gekozen dropdown blijft behouden tijdens opnieuw tekenen, is projectgebonden en wordt na succesvol toepassen bij het project opgeslagen. Het standaardtakenvenster en de bibliotheek geven een selectie terug naar hetzelfde Gantt-project. Optionele fasewaarden worden alleen bij de nieuwe kopie gebruikt.

De bibliotheek omvat 73 templates in 12 bedrijfstakken. De 20 extra gedetailleerde templates omvatten staalbouw van engineering tot montage, werkplaatsproductie, montage van een bedrijfshal, trap/leuning, verzinken/coaten, ankerplan, renovatie/versterking, kwaliteitsdossier, woningbouw, dak/gevel, betonwerk, praktijkverbouwing, vier onderhoudsprocessen en vier engineeringprocessen. Zonder ingevulde uren wordt geen capaciteit gereserveerd.

## Gerichte controles vóór de definitieve release

- JavaScript-/HTML-syntaxcontrole en statische beveiligingscontrole: geslaagd.
- Statische build en dist-verificatie: geslaagd.
- 10 gerichte browserproeven: geslaagd. Inclusief vier inlogmethoden, NL/EN/DE-schermen, 320–1280 px inlogopmaak, revisie-/uitnodigings-/werkpakket-/beheer-/betaalroutes, nonce-terugkeer, ongeldige/verlopen bestemmingen en geblokkeerde browseropslag.
- Gantt-proeven omvatten voorbeeld, annuleren zonder wijzigingen, toepassen uit catalogus, herladen, dropdownbehoud na opnieuw tekenen en selectie via de standaardtakenbibliotheek met eigen fase-uren.
- 178 gerichte integratiecontroles op mail, revisies, uitnodigingen, werkpakketten en betaling: geslaagd, met lokale providerfixtures; geen echte berichten of betalingen verstuurd.
- 21 statische/runtimecontroles: geslaagd, inclusief JWT-validatie in workerd.
- Volledige eerste unitrun: 583/584 geslaagd. De enige fout is de bestaande verwachting van een Engelse homepagezin in `website-seo.test.mjs:327`. Dezelfde test faalt op de ongewijzigde basiscommit; dit is afzonderlijk bevestigd.
- Gerichte eindrun inclusief mail-, authenticatie-, catalogus- en websiteversietests: 40/41 geslaagd; dezelfde bestaande homepageverwachting is de enige fout.
- Volledige cataloguscontrole via de browser: 2/2 geslaagd. Alle 73 templates geactiveerd, bij afzonderlijke projecten geselecteerd, gegenereerd, opgeslagen en na herladen inclusief afhankelijkheden gecontroleerd; optionele fasewaarden afzonderlijk beproefd.

## Definitieve releasecontrole en correcties

Releasecommit: `a82aba84203301945d5af85789755099a86b88dd` op main, inclusief feature-PR #68.
Het volledige productie-releaseproces `scripts/build-release.mjs --environment=production --commit=...` is afgerond met exitcode 0. Het onveranderde verificatiecommando `npm run verify` is volledig uitgevoerd op die bronversie: 584 unittests, 491 integratietests, 21 statische/runtimecontroles en alle 858 browsercontroles geslaagd. De release bevat het bronarchief, bronvingerafdrukken en het release-manifest.

Tijdens deze controle zijn verouderde homepage- en deelnemersdialoogtests bijgewerkt naar de actuele gebruikersinterface, zonder controles over te slaan. De website-review gebruikte nog oude cacheversies; die verwijzen nu naar de definitieve assets. Drie vernieuwde SEO-paginatitels kregen ontbrekende Engelse en Duitse catalogusvertalingen. Eén echte weergavefout is hersteld: de planbordheader mag op lage schermen krimpen, zodat de onderste bronnenlijsten binnen het scherm blijven. De bestaande strikte viewportcontrole slaagt nu.

## Publicatie en bewijs

Gepubliceerd op 17 december 2026, circa 08:46–08:48 CET, in volgorde website → private mail-Worker → app/API → demo. Geen databasemigratie vereist. Providercontrole van 08:48 CET bevestigt:

| Doel | Productieversie | Deployment |
| --- | --- | --- |
| App, project planning | a82aba84203301945d5af85789755099a86b88dd | 7da4bfd2-fbc0-4f97-9b9c-9619acc88a7b |
| Website, project cws-planning | a82aba84203301945d5af85789755099a86b88dd | e68c8e7a-c8e6-4bf7-8cd6-796347ea48b2 |
| Demo, project cws-planning-demo | a82aba84203301945d5af85789755099a86b88dd | 10a0a8d5-a1b0-44f6-aa2d-48a192bfb825 |
| Private cws-planning-mail | Worker-versie 6ac75912-1b45-4bd5-87cd-c1350aa7ea22, 100% | 3a1e4aa9-40c0-4b5f-a7f9-cd84db5fa1b5 |

De app heeft de correcte CWS_MAILER-servicebinding. De Worker heeft de verwachte afzenderbeperking, geen openbare routes, geen workers.dev en geen preview-URL's. De bestaande compatibiliteitsroute voor app.cws-planning.com is behouden.

Live publieke controle geslaagd: /inloggen/ levert HTTP 200 met de nieuwe cacheversie; de werkelijk geleverde site.js heeft exact SHA-256 `67ec0092f3891c776b1eab324dca649121b39fc7cbd1391b6e3079e105950cc6`, gelijk aan de geteste bron. De echte auth-metadata accepteert /revisie/ en /planning-delen/ als bestemmingen en meldt de CWS-coderoute beschikbaar.

Bewijsbestanden op de geautoriseerde remote-pc staan onder `C:\\CWS-Releases\\Planning-RevisieTemplates-20261217`: build-release-a82.log, publication-result.json, provider-prepublication.json, provider-after.json en public-verification.json. Het eerste publicatieverzoek stopte vóór iedere mutatie door een verlopen OAuth-sessie; na vernieuwing van de bestaande sessie zijn alle vier doelen gepubliceerd met exitcode 0.

## Grenzen

Werkelijke ontvangst van een nieuwe revisiemail en de volledige echte providerlogin tot een gedeelde revisie zijn niet opnieuw doorlopen. De browserproeven gebruiken geïsoleerde accountfixtures; er zijn geen testmails aan derden of echte betalingen verricht. Reeds bezorgde mails worden niet aangepast; hun oude rechtstreekse link kan het oude Access-scherm blijven tonen. Er is geen Access-policy of klantrecht gewijzigd.
