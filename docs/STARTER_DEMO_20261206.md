# Nieuwe bedrijven en basisdemo — 6 december 2026

## Bron en werking

Gebouwd op `07873c3bad7671f46a1bf5b7b0098315aa939e22` uit `CoenWessselink/planning`.

Platformbeheer heeft een bestaande route **Beheer → Platformbeheer → Bedrijf toevoegen**. De eerste beheerder accepteert een persoonlijke uitnodiging met het bedoelde, geverifieerde account. De keuze **Actief · handmatig verleende toegang** verleent daarna direct toegang; er wordt geen betaalstatus, factuur of Mollie-betaling aangemaakt. Een afzonderlijke proefperiode met begin- en einddatum kan in het bedrijfsdossier onder **Toegang en pakket beheren** worden ingesteld. Zelfregistratie blijft `pending` tot toegestane activering; de basisdemo verandert het commerciële toegangsbeleid niet.

Nieuwe bedrijven krijgen voortaan standaard een basisdemo. In de wizard kan bewust voor een lege omgeving worden gekozen. Dit geldt voor zelfregistratie, de platformwizard met eigenaaruitnodiging en de bestaande directe platform-API. De API-optie is `starterDemo: false` voor een lege start; een weggelaten optie betekent basisdemo.

De kleine set bestaat uit:

- Eén herkenbaar voorbeeldproject, `DEMO-001`.
- Drie fasen en drie taken plus een eindmijlpaal.
- Drie afdelingen met 16, 24 en 16 uur projectbudget, in totaal 56 uur.
- Drie fictieve medewerkers, één machine en één bedrijfsbus.
- Planning vanaf de actuele maandag volgens Europe/Amsterdam.
- Nederlandse, Engelse of Duitse voorbeeldnamen, volgens de gekozen taal.

De gegevens gebruiken dezelfde project-, Gantt-, afdeling- en resourcestructuur als de huidige app en sectordemo's. Ze zijn gemarkeerd met `isDemo` en een demoversie; het project en de personen heten expliciet voorbeeld/demo. De echte bedrijfsnaam en branding blijven leidend. De fictieve medewerkers hebben geen e-mailadressen. De set bevat geen uitnodigingen, herinneringen, betaalgegevens, facturen of externe reserveringen.

## Behoud van bestaande gegevens

De demo wordt uitsluitend binnen de transactie voor een nieuw bedrijf opgeslagen. Er is geen migratie en geen aanvulling bij inloggen of het toevoegen van een extra gebruiker. Herhaalde of gelijktijdige aanmaakverzoeken gebruiken de bestaande aanvraag-ID en overschrijven geen eerder opgeslagen planning. De demo wordt eenmaal per bedrijf aangelegd, niet eenmaal per medewerker.

De aanmaakmetadata in `settings_json._starterDemo` zijn gereserveerd. De gewone profiel-API kan deze sleutel niet overschrijven. De klantweergave krijgt alleen de afzonderlijke `starterDemo`-samenvatting; deze metadata verlenen geen rechten.

## Uitgevoerde verificatie

Op de gewijzigde werkboom zijn de volgende controles uitgevoerd:

1. `node --test --test-concurrency=1 tests/release/integration/starter-demo.test.mjs tests/release/integration/customer-onboarding-access.test.mjs tests/release/integration/platform-r06.test.mjs tests/release/integration/multicompany.test.mjs`: **55 geslaagd**. Omvat de echte handlers met SQLite/D1-adapter, geverifieerde-JWT-regressies, autorisatie, uitnodigingsacceptatie, tenantisolatie, herhaalde/concurrente aanmaak, rollback en het ontbreken van financiële records.
2. `npm run lint`: syntaxcontrole en beveiligingscontrole geslaagd.
3. Appbouw en dist-verificatie: geslaagd, 373 uit te leveren bestanden.
4. `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/tmp/chromium npx playwright test starter-demo.spec.mjs portal-languages.spec.mjs --reporter=list`: **5 geslaagd**. Dit doorloopt met de echte lokale API de platformwizard, standaard demo-optie, handmatige activering, eigenaaracceptatie, openen van het voorbeeldproject en herladen zonder duplicatie. Nederlands op 1440 px, Engels en Duits op 390 px. Daarnaast zijn de bestaande bedrijfs- en platformschermen in EN/DE op ontbrekende vertalingen gecontroleerd.
5. De vastgelegde mobiele wizard en het geopende desktopproject zijn visueel bekeken: velden, uitleg, knoppen, voorbeeldnaam en afdelingsuren zijn zichtbaar en leesbaar.

Screenshots:

- `docs/evidence/starter-demo-en-mobile.png`
- `docs/evidence/starter-demo-nl-desktop.png`
- `docs/evidence/starter-demo-de-mobile.png`

De browserproeven gebruiken uitsluitend lokale testaccounts met `example.test`-adressen en de bestaande lokale authenticatiefixture. Er zijn geen externe e-mails of productiebedrijven aangemaakt. Deze controles bewijzen de gewijzigde lokale workflow; ze bewijzen geen productiepublicatie, echte mailbezorging of de live CWS-accountprovider. De releaseverantwoordelijke moet de definitieve commit en productieversie afzonderlijk vastleggen.

## Aanvullende volledige releasecontrole

De bestaande `build:release`-procedure is vervolgens volledig uitgevoerd op de eerste reviewcommit. De 846 unit-, integratie-, static- en runtimeproeven slaagden. Van de 522 browserproeven slaagden er 520. De twee resterende controles legden een verouderde lege testfixture en een echte fout bij een Projecten-only pakket bloot.

De basisdemo is daarom gecanonicaliseerd: afdelingen bevatten expliciet `code: ''` en de Gantt-taken/mijlpaal bevatten `hoursSource: 'manual'`. Deze velden werden anders tijdens gewoon openen door de bestaande clientnormalisatie toegevoegd, waardoor een gewone project-save als verboden wijziging van beschermde gegevens werd gezien. De moduleguard blijft ongewijzigd. De bestaande isolatieproef kiest nu expliciet een lege omgeving; de beperkte-moduleproef behoudt de standaarddemo.

De gerichte hercontrole slaagt: 33 integratietests en 8 browserproeven, inclusief beide eerder mislukte proeven. Een extra regressie doorloopt de echte clientnormalisatie en project-save in NL/EN/DE en bevestigt dat echte wijzigingen van beschermde gegevens geweigerd blijven. De volledige releasegate moet op de definitieve correctiecommit opnieuw slagen voordat Planning gepubliceerd wordt.
