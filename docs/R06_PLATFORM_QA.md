# R06 — platform en bedrijfsbeheer

Datum: 1 december 2026. Gebouwd op de bestaande R05-bron, met additieve migratie `0008_platform_r06.sql`. Dit verslag beschrijft het lokaal uitgevoerde werk en gerichte bewijs; de integrale releasecontrole en eventuele productie-uitrol worden afzonderlijk vastgelegd.

## Uitgewerkte referentiepunten

| R04-punt | Werkend gedrag in R06 |
| --- | --- |
| P01–P02 | Bedrijvenzoeker, status- en pakketfilter, serverzoekactie, rijselectie en CSV-export. Dashboard met bedrijven, actieve bedrijven, open tickets en werkelijk documentgebruik. |
| P03 | Bedrijfsdossier met Overzicht, Gebruikers, Modules en abonnement, Gebruik, Support en Historie. Contactpersonen, interne notities, laatst opgeslagen planningsversie en opgeslagen activiteit. |
| P04–P07 | Vier stappen voor bedrijfsinrichting. Het concept en de afronding hervatten binnen dezelfde browsersessie. Een stabiel verzoek-ID voorkomt een dubbel bedrijf bij herhalen na een onderbreking. De platformroute maakt een persoonlijke uitnodiging voor de eerste eigenaar; lidmaatschap ontstaat pas na acceptatie met het juiste geverifieerde e-mailadres. Een kwijtgeraakte link kan opnieuw worden aangemaakt. |
| P08 | Afzonderlijke ingeschakelde/geplande/actieve/verlopen proefperiode met begin- en einddatum. Een proefperiode registreert geen betaling. Bestaande bedrijven zonder proefperiode houden hun eerdere toegangsregels. |
| P09 | Centrale gebruikerszoeker over alle bedrijven, rol- en statusfilter en paneel met alle lidmaatschappen van één persoon. De wijziging geldt uitsluitend voor het gekozen bedrijf. |
| P10–P11 | Supporttickets met bedrijf, behandelaar, status en reacties. Interne notities zijn alleen voor platformbeheer. Tijdelijke supportsessies vereisen expliciete bedrijfstoestemming en een reden, worden gelogd en tonen een banner. De server dwingt alleen-lezen af. |
| P12 | Werkelijk opslaggebruik, categorieën, aantal bestanden, laatste upload, CSV-export en waarschuwing vanaf 80 procent van het ingestelde bedrijfsquotum. |
| B02 | Afzonderlijke rapportweergavenaam, regio voor datums en getallen, bedrijfslogo/kleur en live rapportkopvoorbeeld. |
| B03–B04 | Gebruikerszoeken, rol-/statusfilter, afdeling en laatst vastgelegde activiteit, persoonlijk uitnodigingsbericht en uitleg per rol. |
| C09, interface | Factuurgegevens voor toekomstige betalingen beheren via de aparte billing-profile-API. Historische orders en facturen worden hierdoor niet herschreven. |

Documentenbeheer van de documentenimplementatie is via de afgesproken module aangesloten. Bedrijfs-JSON-export bevat ook de nieuwe documentmetadata: projectlabel, revisie, categorie, doelgroep, lezers en metadataversie.

## Grenzen die bewust gelden

- Een supportsessie geeft de bestaande rol **Lezer** binnen precies één bedrijf. Admin-only documenten, gebruikersbeheer, bedrijfs-exports en audit-API zijn daardoor niet toegankelijk. Beheergeschiedenis is voor de platformbeheerder beschikbaar in het dossier buiten de supportsessie. Er is geen tijdelijke beheerdersrol of verborgen wijzigingsmogelijkheid.
- Toestemming vervalt uiterlijk na 24 uur; iedere supportsessie duurt maximaal 30 minuten en nooit langer dan de toestemming. Intrekken, verlopen, verwijderen/deactiveren van de toestemmende beheerder of verlies van platformbevoegdheid blokkeert vervolgaanvragen. Een verlopen cookie kan altijd via de beëindigactie worden verwijderd.
- Een concept wordt in de browsersessie bewaard onder het geverifieerde account. Hervatten op een ander apparaat of na het verwijderen van browsergegevens is niet geïmplementeerd. Ruwe uitnodigingstokens worden niet in het concept opgeslagen.
- Regio-instelling is geen vertaling van de gehele applicatie. De interface blijft Nederlands.
- Onbevestigde pakketprijzen worden niet als aanbod getoond. Ook het voorbeeldlimiet van tien gebruikers wordt dan niet als vastgesteld aanbod weergegeven. Werkelijke bedrijfsquota en reeds ingestelde pakketten blijven zichtbaar.
- De gerichte proeven gebruiken lokale D1-opslag en geverifieerde lokale testidentiteiten. Er zijn geen externe uitnodigingsmails of echte betalingen verzonden. Productiegegevens zijn in deze deelopdracht niet gewijzigd.

## Uitgevoerde integratieproeven

Op de definitieve backendbron leverde dit commando **40 geslaagde, 0 mislukte** tests op:

```sh
node --test --test-concurrency=1 tests/release/integration/platform-r06.test.mjs tests/release/integration/multicompany.test.mjs
```

Daarvan zijn dertien nieuwe R06-proeven. Ze behandelen dossierdata en filters; verificatie van de eerste eigenaar; bedrijfsspecifieke lidmaatschappen; proefperiodes; tickettoegang en interne notities; de serverblokkade van supportsessies; onmiddellijke intrekking; weergavenaam/regio/uitnodigingsbericht; hervatten en opnieuw uitgeven van een eigenaarlink; gelijktijdige provisioning; profiel-/logoraces; gelijktijdige commerciële wijzigingen en supportstatuswijzigingen; en export van documentmetadata plus ongeldige proefdatums.

De 27 bestaande multicompany-proeven bleven werken. De bestaande migratieproef is uitgebreid naar alle migraties vanaf 0005. Ze vergelijkt de legacyplanning, chunks, commits, revisies, gebruikers en auditregels inhoudelijk vóór en na de migraties.

### Bevindingen uit de afzonderlijke bronreview

| Bevinding | Correctie en bewijs |
| --- | --- |
| Een herhaalde eigen bedrijfsaanvraag met gewijzigd contact kon stil oude gegevens retourneren. | Zelfde aanvraag-ID met andere bedrijfsnaam/contact geeft nu 409; een correcte herhaling bewaart dezelfde bedrijfs-ID, daadwerkelijke planning, commits, revisies, audit en profiel. |
| Een profielwijziging kon een tussentijdse profielwijziging overschrijven. | De UPDATE vergelijkt de gelezen profielwaarden. Bij een gewijzigde bron volgt 409 en blijft de nieuwere wijziging behouden. |
| Tussen logo-validatie en opslaan kon de documenttoegang veranderen. | Het profielstatement controleert het logo opnieuw atomisch bij schrijven. De documentenimplementatie controleert omgekeerd bij afschermen/verwijderen of het bestand intussen als logo is ingesteld. Beide richtingen hebben injectieproeven voor die gelijktijdigheid. |
| Opslaan van interne notities schreef ook oude pakket- en limietwaarden terug. | Platform-PATCH schrijft alleen expliciet aangeleverde velden. Een geïnjecteerde gelijktijdige pakketwijziging blijft behouden. |
| Een klantreactie kon oude ticketstatus/eigenaar terugschrijven. | Alleen expliciet gewijzigde behandelvelden worden bijgewerkt. Een gelijktijdige toewijzing/statuswijziging blijft behouden terwijl de reactie wordt toegevoegd. |
| Ongeldige kalenderdatums konden via JavaScript worden doorgeschoven. | Proefdatums controleren ook de werkelijke kalenderdag; ongeldige datums en niet-booleaanse proefstatus veranderen de toegang niet. |

## Browserproeven en beeldcontrole

Met `/tmp/chromium` als echte Chromium-binary zijn de vijf bestaande R05-platformproeven en vijf nieuwe R06-platformproeven uitgevoerd: **10 geslaagd, 0 mislukt**. Na de laatste visuele aanpassingen zijn de vijf R06-proeven opnieuw uitgevoerd: **5 geslaagd, 0 mislukt**. Dit zijn vijf herhalingen, geen vijf extra unieke scenario's.

```sh
PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/tmp/chromium npx playwright test tests/release/e2e/r06-platform.spec.mjs tests/release/e2e/r05-platform.spec.mjs --reporter=list
```

De nieuwe browserflows gebruiken echte lokale API-mutaties en herladen de pagina om opslag te controleren. Bewezen zijn de serverzoekactie en CSV-download, contactpersonen en notities, alle negentien modules in het dossier, hervatten vóór én na bedrijfsaanmaak zonder tokenopslag, acceptatie door de juiste eerste eigenaar, wijzigen van precies één van twee lidmaatschappen, supporttoestemming/banner/weigering van een echte PUT/beëindigen, rapportkopinstellingen en toekomstige factuurgegevens. Het 390-pixelbeeld heeft geen horizontale pagina-overloop.

Zes schermafbeeldingen staan bij de lokale QA-evidence: `tmp/r06-platform-qa/`. De logbestanden staan daar eveneens. Visueel gecontroleerd zijn het platformoverzicht, het dossier, de alleen-lezen-banner, mobiele onboarding, het mobiele abonnements-/factuurformulier en het rapportkopvoorbeeld. De skiplink is buiten toetsenbordfocus verborgen, de inhoud begint consequent bovenaan, paneelkolommen lijnen uit en de kleurkiezer toont een bruikbaar kleurvlak. Schermafbeeldingen wachten totdat lettertypen en de korte verschijnanimatie gereed zijn.

## Aanvullende C09-controle — betaalafspraken

Het aparte paneel **Betaalafspraken** toont eenmalig jaar vooruitbetalen of maandelijkse SEPA-/kaartbetaling, het opgeslagen bedrag inclusief en exclusief btw, frequentie en volgende vastgelegde datum. Voor een terugkerend abonnement toont het de toestemmingsdatum, gebruiker en voorwaardenversie uit de eerste bestelling, plus het eventueel opgeslagen mandaatkenmerk. Het vermeldt uitdrukkelijk dat de actuele mandaatgeldigheid hier niet wordt gecontroleerd. Zonder betaalde afspraak worden geen bedragen ingevuld. Er is geen nieuwe betaal- of mandaatwijzigingsactie toegevoegd.

De backend leest historische bestelgegevens onafhankelijk van de actuele prijscatalogus en de limiet van 100 zichtbare betaalregels. Een opgezegd maandabonnement krijgt geen volgende incassodatum; na een latere eenmalige jaarbetaling toont het portaal het nieuwe jaarpakket.

Bewijs: `billing-r05.test.mjs` **40/40 geslaagd**, met drie nieuwe C09-scenario's voor prijsbehoud/bedrijfs- en modusscheiding, toestemming buiten de betaalpaginering en opzeggen gevolgd door jaarbetaling. `r06-payment-agreements.spec.mjs` **2/2 geslaagd**: jaarlijks op desktop en maandelijks op 390 px, inclusief bedrag, frequentie, toestemming, mandaatbeperking en geen horizontale pagina-overloop. Deze twee browserproeven gebruiken expliciete API-fixtures; de drie integratieproeven doorlopen checkout en webhook met een lokale providerstub. Er is hiermee geen live Mollie-transactie bewezen.

Logs en visueel gecontroleerde beelden: `tmp/r06-platform-qa/c09-billing-integration.log`, `c09-payment-agreements-browser.log`, `annual-payment-agreement.png` en `monthly-payment-agreement-mobile.png`. De lokale server is na de proeven gesloten.
