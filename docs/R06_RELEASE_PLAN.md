# CWS Planning R06 — release, herstel en bewijs

## Uitgangspunt

R06 bouwt voort op de samengevoegde R05-bron `364658a1351bd3a1c0eb31d665e6d12aef2c97a2` en de bewaarde projectreferentie van 1 december 2026. De inhoudelijke bronnen blijven R02 (129 pagina's) en het website-, betaal- en platformvoorstel R04 (104 pagina's). De laatste correcties in de projectreferentie gaan vóór oudere voorbeelden.

De negentien modules, bestaande interne planning, gebruikers en historie blijven behouden. De release voegt functies toe en herstelt bewezen fouten; er wordt geen productieplanning gevuld, gewist of door testdata vervangen.

## Eén gecontroleerde release

App en openbare website krijgen dezelfde broncommit, verificatie en release-manifest. De scripts vereisen een schone Git-versie of een expliciet benoemd bronarchief met volledige commit-SHA. Zowel de verificatielog als bron- en pakketbestanden zijn met SHA-256 aan het manifest verbonden. Er is geen overslaan- of force-optie.

1. Commit de complete kandidaat en voer `npm run verify` uit via `scripts/build-release.mjs --environment=preview`.
2. Bewaar en controleer databaseback-ups voordat nieuwe migraties op de betreffende omgeving worden toegepast.
3. Pas de additieve migraties toe op staging, publiceer beide previewpakketten en controleer routes, bindings en gedrag.
4. Bouw productie uit exact dezelfde bron en gebruik alleen het bij die bron horende verificatiebewijs.
5. Pas de migraties toe op productie, publiceer beide productieonderdelen en controleer gegevensintegriteit, de publieke website en de toegangsgrens.

Een `npm run build` of lokale browsertest is geen bewijs van een succesvolle publicatie. Deployment-ID's, runtimecontroles en eventuele eindgebruikersproeven horen afzonderlijk in de uiteindelijke oplevering.

## Omgevingen

| Onderdeel | Productie | Staging |
|---|---|---|
| App | `https://planning-cop.pages.dev` | `https://r05-staging.planning-cop.pages.dev` |
| Website | `https://cws-planning.pages.dev` | `https://r05-staging.cws-planning.pages.dev` |
| D1 | `cws-planning-intern` | `cws-planning-staging` |
| Pages-projecten | `planning` en `cws-planning` | De previewomgevingen van dezelfde twee projecten |

De naam van de bestaande stagingbranch blijft behouden. Deze omgeving deelt geen productiedatabase. Testidentiteiten en de lokale authenticatiebypass worden nooit naar Cloudflare overgenomen.

## Migraties

| Migratie | Toevoeging |
|---|---|
| `0008_platform_r06.sql` | Bedrijfsdossier, proefperiode, activiteit en supporttoestemmingen/-sessies |
| `0009_billing_resume_r06.sql` | Betaalpogingen bij dezelfde bestelling en toekomstig factuurprofiel |
| `0010_documents_r06.sql` | Documentcategorie, revisie, toegangsbereik, lezers en metadataversie |
| `0011_recovery_r06.sql` | Tijdelijke bewijsregistratie van een actuele export vóór herstel |

De schema-controle vereist de nieuwe tabellen en kolommen voordat R06-functionaliteit wordt uitgevoerd. De migraties verwijderen geen project-, plannings-, gebruiker- of factuurgegevens.

## Bedrijfsherstel

De laatste acht automatisch vastgelegde planningsversies worden aangeboden. De interface belooft geen dagelijkse of onbeperkte bewaartermijn. Elke versie bevat de volledige gedeelde planning: projecten, taken, resources, toewijzingen en planninginstellingen. Gebruikersrechten, documenten, bedrijfsabonnementen en uitgegeven facturen blijven afzonderlijke gegevensbronnen.

Een beheerder bekijkt eerst de gevolgen en oude/nieuwe veldwaarden. Daarna downloadt die een actuele export, bevestigt de controle en typt `HERSTEL <VOLLEDIGE BEDRIJFSNAAM>`. Het exportbewijs is gebonden aan bedrijf, gebruiker, versie en checksum en vervalt na dertig minuten. Een nieuwe opslagactie maakt het bewijs onbruikbaar.

Uitgestelde lokale wijzigingen worden voor vergelijken, exporteren en herstellen normaal opgeslagen, zonder destructieve herstelbevoegdheid. Serverherstel gebruikt een voorwaardelijke versiewijziging. De planningscommit, het verbruiken van het exportbewijs en de herstelhistorie staan in één D1-transactie. Een fout in een van die onderdelen draait alle onderdelen terug. Gelijktijdige wijzigingen of late browserreacties kunnen de gekozen versie niet stil vervangen.

Verschiloverzichten zijn begrensd en tonen expliciet wanneer regels of lange waarden zijn ingekort. De actuele JSON-export bevat de volledige planning. De bestaande lokale herstel- en importmogelijkheden blijven beschikbaar.

## Geverifieerde productieback-up vóór R06

Op 1 december 2026 is een export gemaakt en in een afzonderlijke lokale SQLite-database teruggelezen. `PRAGMA integrity_check` retourneerde `ok`.

- Exportgrootte: 276.339.984 bytes.
- SHA-256: `90355da412ff4ddf09a3243aa52972f345a3bce5d8adb4ea5c8699806577b6e2`.
- Vastgelegde planningsversie: 3771, tenant `internal`.
- Twee gebruikers, acht commits, 144 chunks, vijftig revisies en 8.193 auditregels.
- De begincontrole bewaart fingerprints van planning, gebruikers, commits, bedrijfslidmaatschappen en documenten. De eindcontrole vergelijkt deze opnieuw; normale nieuwe auditactiviteit wordt afzonderlijk verklaard.

Dit is bewijs van deze back-upcontrole, niet van een nog uit te voeren productiepublicatie.

## Externe activering en grenzen

Cloudflare Access blijft verantwoordelijk voor authenticatie. CWS controleert daarna de ondertekende identiteit, het bedrijf, lidmaatschap en de rol. De publieke inlogpagina toont uitsluitend bevestigde methoden. Providerondersteuning in broncode of metadata is geen provideractivering en geen bewezen persoonlijke login.

Mollie-integratietests simuleren providerreacties, waaronder een mislukte poging, hervatten, callbacks en gelijktijdige verwerking. Werkelijke betaling, terugbetaling, incasso, e-mailaflevering en Wero-beschikbaarheid vereisen de echte providerconfiguratie en praktijkproeven. Zonder vastgestelde tarieven/verkopergegevens en gekoppelde betaalomgeving worden geen commerciële voorbeeldbedragen als aanbod getoond.

Responsive en toegankelijkheidscontroles zijn browser- en markupmetingen. Een lokale laboratoriummeting is geen p75-veldmeting. Search Console, eventuele nieuwe domeinkeuze en indexeringsresultaten worden niet uit een geslaagde build afgeleid.
