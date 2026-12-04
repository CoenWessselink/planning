# Dagplanning en middelen — release- en acceptatiebasis

## Bronnen en reikwijdte

De uitvoeringsbron is [CWS_Planning_Dagplanning_en_Middelen_Voorbeeldpaginas_R01.pdf](ui-references/CWS_Planning_Dagplanning_en_Middelen_Voorbeeldpaginas_R01.pdf), 17 pagina's, 4 december 2026. Het planbord is een verdieping van **Capaciteit** via `capaciteit-dagplanning`; klanten houden de vier bestaande hoofdmodules. Interne afdelingroutes kunnen hetzelfde bord gebruiken. De actuele R02-stijl (`r02.css`, `workflows-r02.css`, Open Sans en het bestaande CWS-logo) blijft de visuele bron.

Aanvullende gebruikersopdracht: mensen én vrij definieerbare middelen naar een projectwerkpakket kunnen slepen; werkpakketten delen via uitnodiging, met optionele bevestiging. De ontvanger krijgt uitsluitend toegang tot de expliciet gedeelde opdracht.

## B0: onafhankelijke rekenreferentie

`tests/release/helpers/dayplanning-fixture.mjs` bevat de fictieve R01-bronbasis voor maandag 7 december 2026. Verwachte uitkomsten zijn uit de PDF overgenomen, niet uit de implementatie berekend:

| Werkpakket | Tijd | Mensen | Benodigd | Ingepland | Middelen |
|---|---|---|---:|---:|---|
| N01 Samenstellen | 07.00–09.00 | Jan + Piet | 4 mensuren | 4 mensuren | Lasbank 1; 4 van 6 hijsklemmen |
| N02 Lassen liggers | 09.00–12.00 | Jan | 6 mensuren | 3 mensuren | Lasbank 1 |
| N03 Maatcontrole | 13.00–14.00 | Jan | 1 mensuur | 1 mensuur | Geen |
| Z01 Platen boren B1 | 07.30–09.30 | Ahmed | 2 mensuren | 2 mensuren | Boorlijn |
| Z02 Nabewerken B2 | 13.00–15.00 | Lisa | 2 mensuren | 2 mensuren | Afwerkplek A; B2 onbevestigd |

Totaal: 15 mensuren benodigd, 12 ingepland, 3 nog toe te wijzen. Vier beschikbare medewerkers hebben ieder 8 roosteruren, met pauze 12.00–12.30 en einde 15.30; Mark heeft verlof. Rooster: 32 beschikbaar, 20 vrij. Projectcapaciteit blijft afzonderlijk: Noord 12 + Zuid 4 = 16 uur; verschil met de werkbehoefte +1 uur. Machines zijn 7 uur gereserveerd; de werkplek 2 uur. De gedeelde lasbank wordt niet eenmaal per medewerker opgeteld.

## Acceptatiematrix

| PDF / gebruikerskeuze | Gedrag dat aantoonbaar moet werken |
|---|---|
| 1, 5–7 | Werk, Mensen en Middelen tonen dezelfde opdrachten, houden selectie vast en tellen uren niet dubbel |
| 2 | Dagoverzicht beslaat vier weken; dagen en ISO-weeknummers blijven leesbaar |
| 3 | Weekoverzicht beslaat zestien weken; W53 2026 en W01 2027 worden juist weergegeven |
| 4 | Maandoverzicht toont een jaar; schalen behouden exacte datums, selectie en filters |
| 8 | Eigen middeltypen; uniek, pool, verbruik en voorwaarde hebben verschillende telregels |
| 9 | Dropdown-alternatief met ingevulde projectcontext; Piet toevoegen aan N02 levert +3 mensuren |
| 10 | Mensen en middelen naar opdracht slepen; verplaatsen en resizen; Lasbank 2 onderhoud blokkeert ongeldige inzet |
| 11 | Kolomvolgorde, breedte, groepering en opgeslagen weergave wijzigen presentatie, niet bronfasen |
| 12 | Meervoudig selecteren; batchvoorstel; gezamenlijke verschuiving houdt tijdsafstand en koppelingen intact |
| 13 | Voorwaarden hebben status/herkomst; onbevestigde partij B2 blokkeert vrijgave |
| 14 | Projectcapaciteit, werkbehoefte, ingeplande mensuren, roosteruren en middelreserveringen blijven gescheiden |
| 15 | Werkelijk en resterend apart; scenario D: 10 werkelijk + 5 beoordeeld restwerk; restwerk houdt bronidentiteit |
| 16 | Mobiel: aantikken, selectievenster en dropdown; geen functie alleen via rechtermuisknop |
| 17 | Afdruk en CSV volgen selectie; project, tijd, inzet, waarschuwingen en bedrijfslogo zijn aanwezig |
| Nieuwe deelopdracht | Exact geauthenticeerde ontvanger; actuele opdracht; optionele bevestiging; wijzigingen maken bevestiging ongeldig |
| Rechten / opslag | Admin/planner/afdelingsplanner/viewer; servercontrole; reload uit D1; gelijktijdige wijziging wordt niet stil overschreven |

## API voor één werkpakket delen

Nieuwe additieve migratie: `0016_planning_shares.sql`. Zij maakt alleen deelregistraties en een transactionele autoriteitscontrole aan. Er worden geen bestaande bedrijfs- of planningsgegevens aangepast en geen nieuwe lidmaatschappen of projectrechten toegekend.

### Planner

- `GET /api/planning-share?assignmentId=ID`: deelregistraties, actuele fingerprint en `emailConfigured`.
- `POST /api/planning-share` met `action:"create"`, `assignmentId`, expliciet `email`, optioneel `displayName`, `requireConfirmation` (boolean), `expiresAt`, `sendEmail` (boolean; standaard false).
- Resultaat: `share`, `shareUrl`, `emailSent`, `deliveryStatus`, `emailConfigured`. Een nieuwe deelactie vervangt eerdere actieve links voor dezelfde ontvanger en opdracht.
- `POST` met `action:"revoke"`, `id` trekt de link in.
- Bevoegd: bedrijfsadmin/planner of afdelingsplanner voor de eigen afdeling. Viewer en projectgast kunnen geen nieuwe deelrechten uitgeven. De SQL-transactie controleert actuele rechten en planningsversie opnieuw.

### Ontvanger

- Route: `/planning-delen/?token=...`, beschermd door de bestaande authenticatie. De pagina initialiseert geen algemene bedrijfsomgeving.
- `GET /api/planning-share?token=...` vereist het exact geauthenticeerde ontvangstadres. Een token alleen is onvoldoende. Het antwoord bevat slechts een veilige opdrachtprojectie: projectnummer/-naam, titel, datum/tijd, namen van toegewezen mensen, middelen/hoeveelheden, benodigdheden en vrijgavestatus. Geen andere opdrachten, tarieven, bedrijfstabellen of rechtenstructuur.
- `POST` met `action:"respond"`, `token`, `response:"accepted"|"declined"`, optioneel `comment`, en verplicht `expectedFingerprint` van de laatst bekeken actuele opdracht.
- Veranderde tijd, mensen, middelen, hoeveelheden of voorwaarden maken een eerdere bevestiging ongeldig. GET meldt `stale`; een oude fingerprint geeft `409 PLANNING_SHARE_RECONFIRM_REQUIRED`. Na het opnieuw bekijken kan de ontvanger de actuele fingerprint expliciet bevestigen.
- Een verlopen/ingetrokken link, verwijderde opdracht, gedeactiveerde ontvanger, ingetrokken afzenderrechten of niet-beschikbare bedrijfsomgeving geeft geen opdrachttoegang.
- `grantsCompanyAccess:false` betekent dat deze handeling geen bredere rechten geeft; `hasCompanyAccess` beschrijft eventueel al bestaand lidmaatschap.

Alleen de tokenhash wordt opgeslagen. URL en raw token komen niet in de auditmetadata. Er is geen automatische e-mail bij aanmaken of reageren. `sendEmail:true` gebruikt het bestaande geconfigureerde Resend- of Cloudflare-transport. `sent` betekent dat de provider het bericht heeft geaccepteerd; het is geen bewijs van ontvangst in de inbox. Bij ontbrekende configuratie of mislukte verzending blijft de kopieerbare link beschikbaar. Geen automatische providerretry.

## Uitgevoerd backendbewijs

Gericht uitgevoerd in de werkboom tijdens implementatie:

```bash
node --test tests/release/integration/planning-share.test.mjs tests/release/integration/invitation-delivery.test.mjs
```

15 nieuwe sharing-integratietests en 12 bestaande uitnodigings-/bezorgtests slaagden. Zij omvatten exacte identiteit, veilige projectie, geen lidmaatschap, rol-/afdelingsgrenzen, twee bedrijven, staleness en herbevestiging, afwijzing, verloop/intrekking, uitgeschakelde accounts, concurrente planningswijziging, concurrente intrekking van afzenderrechten, ontbrekende migratie en echte providerresponssemantiek met afgevangen testverkeer. Er is tijdens deze proef geen echte mail verstuurd.

Dit bewijs betreft lokale API-handlers met de D1-compatibele SQLite-testadapter. Het is geen bewijs van productie-Access, echte Cloudflare D1, inboxbezorging of de definitieve releasecommit. Leg die controles apart vast.

## Uitgevoerd browserbewijs

De vier nieuwe browserbestanden bevatten samen **14 betekenisvolle scenario's**. Alle 14 zijn in gerichte lokale runs geslaagd met `/tmp/chromium`, de echte appbestanden, de echte API-handlers en een geïsoleerde lokale D1-database. Dit vervangt de volledige releasecontrole voor de uiteindelijke commit niet.

| Browserbestand | Gedrag dat lokaal is aangetoond |
|---|---|
| `tests/release/e2e/dayplanning.spec.mjs` — 6 scenario's | Dezelfde B0-uren in Werk/Mensen/Middelen; selectie behouden; Piet toevoegen via invoervenster en D1-reload; pool 6 accepteert totaal 6 en weigert 7; onbevestigde partij blokkeert vrijgave; werkelijk/resturen blijven bewaard; ISO W53/W01 en de vier schalen; zoeken/CSV/kolomvolgorde; afdruk van selectie met daadwerkelijk geüpload bedrijfslogo; mobiel 390/320; echte muisdrag van Piet en bedrijfsbus, verplaatsing en resize; exact geauthenticeerde externe ontvanger zonder bedrijfscontext, wijziging tijdens bevestigen en expliciete herbevestiging. |
| `tests/release/e2e/dayplanning-drag.spec.mjs` — 6 scenario's | Gezamenlijke muisverplaatsing van meerdere bestaande werkpakketten; vervanging van één persoon of machine via rijwisseling; conflictweigering en Escape; kolom naar groepering en herschikken; rechtstreeks openen van medewerker/middel; echte touch-events voor verplaatsen op tablet; eigen mensen- en middelenkopjes op telefoon en machines afzonderlijk filteren. |
| `tests/release/e2e/dayplanning-settings.spec.mjs` — 1 scenario | Instellingen → Machines maakt een machine; Instellingen → Middelen maakt eigen soort Spanmal met pool 6; het planbord opent en wijzigt exact dezelfde bron-ID naar pool 7; een tussentijds opgeslagen beschikbaarheidsvenster blijft behouden bij daarna opslaan van het oudere hoofdvenster; een direct gewijzigde medewerker komt met dezelfde ID en zonder duplicaat terug in de instellingentabel, ook na opnieuw laden. |
| `tests/release/e2e/dayplanning-print.spec.mjs` — 1 scenario | De afdruk behoudt alle inzetdetails, aantallen, voorwaarden, waarschuwingen en gescheiden uren; aanvullende afdrukfilters kunnen alleen de bij openen zichtbare selectie verkleinen; de maandweergave drukt standaard de volledige bordperiode van twaalf maanden af. |

De testbedrijven, medewerkers, adressen en werkpakketten zijn fictief. De browser gebruikt uitsluitend de lokale authenticatievoorziening. Het deelvenster maakt in deze E2E-tests expliciet een link; er is geen echte mail verstuurd. De providerintegratietests vangen uitgaand verkeer af.

Tijdens de gerichte controle zijn twee productdefecten gevonden en hersteld: de servermapping voor `planningAssignments` moet de vrijgegeven Capaciteit-module erkennen, en selectie mag de DOM/rijpositie niet vervangen tussen de twee klikken van een dubbelklik. De regressietests blijven deze twee uitkomsten bewaken.

Gericht opnieuw uitvoeren:

```bash
PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/tmp/chromium npx playwright test \
  tests/release/e2e/dayplanning.spec.mjs \
  tests/release/e2e/dayplanning-drag.spec.mjs \
  tests/release/e2e/dayplanning-settings.spec.mjs \
  tests/release/e2e/dayplanning-print.spec.mjs
```

## Bestaande publicatieroute

De bronroute is `scripts/build-release.mjs` / `scripts/deploy-release.mjs`. Gebruik de bestaande omgeving, geen nieuw Sites-project.

| Doel | Bestaand Pages-project | Productie-origin uit bron |
|---|---|---|
| App | `planning` | `https://planning-cop.pages.dev` |
| Website | `cws-planning` | `https://www.cws-planning.com` |
| Demo | `cws-planning-demo` | `https://cws-planning-demo.pages.dev` |

De herstelroute voor `app.cws-planning.com` is afzonderlijk vastgelegd in `recovery/access-origin-20261204/`. De actuele providerroute moet vóór publicatie worden gelezen; deze modulewijziging activeert of verwijdert geen route.

Releasevolgorde:

1. Integreer wijzigingen en behoud gelijktijdig werk. Maak de definitieve kandidaatcommit en een schone werkboom.
2. Controleer en maak het herstelpunt voor de bestaande productie-D1. Pas de additieve migratie toe in de juiste database; de release-deployer voert zelf geen migraties uit.
3. Voer de bestaande `build:release` voor die exacte SHA uit. Zonder exact passend verificatierapport voert dit `npm run verify` uit en maakt pakketten/manifest voor alle drie bestaande doelen.
4. `deploy:release` controleert dezelfde bron, configuratie, verificatie en pakkethashes. Publicatievolgorde is demo, app, website.
5. Toets de werkelijk gedeployde SHA: Access-aanmelding, correcte bedrijfscontext, D1 save/reload, capaciteit → dagplanning, slepen én dropdown, afdruklogo, deel-link op exact ontvangstadres, bevestigen na wijziging. Echte mail uitsluitend na expliciete verzending door de gebruiker.

Cloudflare-accounttoegang/Wrangler-authenticatie is nodig voor migratie en deployment. Tokens of accountgeheimen horen niet in logs of dit document. De lokale E2E-browser kan `/tmp/chromium` gebruiken via `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`.

## Bestaande regressies bewust afstemmen

De vroegere maandkalender/dagkolommen op interne afdelingroutes zijn in `workflows-r03.spec.js`, `other-r02.spec.js` en `router-canonical-navigation.spec.mjs` afgestemd op het goedgekeurde nieuwe planbord. Datumoverdracht, alle medewerkers, exacte halve-uurpositie, verschillende horizons, historische uren, route-identiteit en het ontbreken van ongewenste schrijfacties blijven gecontroleerd. `customer-modules.spec.mjs` blijft de vier hoofdmodules bewaken. De nieuwe `capaciteit-dagplanning` is een verdieping van Capaciteit. Serverimports van nieuwe gedeelde modellen zijn opgenomen in de private packaging-allowlist.

De bestaande kalenderafdruk in `other-module-print-r08.spec.mjs` blijft beschikbaar via de expliciete keuze maand/kalender. De standaard is de huidige bordperiode/selectie. Afdeling, datum en lijst/kalender werken via het bestaande afdrukvenster en kunnen geen bij openen onzichtbaar werk toevoegen. Het afdrukvoorbeeld behoudt het bedrijfslogo, alle middelenaantallen, benodigdheden, vrijgave en waarschuwingen.

## Laatste integratiebesluiten

- Instellingen bevat afzonderlijke ingangen voor Middelen en Machines. Het planbord opent dezelfde centrale medewerker- en middel-ID's; beschikbaarheid uit een genest venster blijft behouden bij daarna opslaan van het stamrecord.
- Mensen en Middelen hebben ook op een telefoon eigen resourcekopjes en directe toegang tot de eigenschappen. De mensuren blijven gebaseerd op unieke werkpakketten, ook wanneer dezelfde opdracht onder meerdere personen zichtbaar is.
- Een beschikbaarheidswijziging wordt vóór lokale mutatie en nogmaals op de server gecontroleerd tegen bestaande dagboekingen. Een harde botsing moet eerst in de planning worden opgelost. Dit geldt ook voor historische dagboekingen; er is geen stilzwijgende uitzondering voor deactivering.
- Alleen het type `machine` telt mee bij machine-uren. Generiek materieel en eigen middeltypen houden hun eigen reserveringen. De ontvanger ziet vertaalde ingebouwde typen of de exacte eigen soortnaam.
- Delen gebruikt dezelfde actuele medewerkerstamgegevens als Instellingen en het planbord. Een aanvullende integratietest controleert die naamvoorrang en de beperkte veilige projectie van eigen middeltypen.
- De interne maand-, week- en dagroutes openen expliciet de gevraagde schaal. Capaciteit → Dagplanning bewaart de overige weergavevoorkeuren en neemt afdeling en datum mee.
- Afdrukken volgt de actuele periode of selectie, vermeldt gekoppelde inzet en waarschuwingen en gebruikt de bestaande bedrijfslogo-afdrukroute. De bestaande workflowregressies zijn op dit nieuwe planbord aangepast met behoud van controle op vrije dagen, afdrukscope en broncontext.

De definitieve release wordt geverifieerd met `npm run verify` op de schone kandidaatcommit. Alleen het door `build-release.mjs` geproduceerde bewijs en manifest gelden voor publicatie; de hierboven genoemde gerichte proeven zijn implementatiebewijs.

### Dagplanning zichtbaar voor gebruikers

Dagplanning heeft een eigen, doorzoekbare ingang in het Apps-menu onder Planning, naast Capaciteit. De vier hoofdmodules blijven Projecten, Gantt, Capaciteit en Instellingen; de nieuwe ingang gebruikt de bestaande Capaciteit-rechten en opent hetzelfde planbord als de tab binnen Capaciteit. Op mobiel blijft Capaciteit actief wanneer dit bord geopend is.

Gebruikers met projecttoegang kunnen deze Capaciteit-verdieping eveneens openen. De bestaande serverfiltering bepaalt welke projecten, afdelingen, werkpakketten en middelen zij zien; de navigatie-ingang verandert hun bewerkrechten niet. De klant- en uitnodigingsbrowserproeven controleren de zichtbare ingang, gewone bedrijfsgebruikers, alleen-lezen projecttoegang en mobiele navigatie. De demoproef controleert dezelfde ingang binnen de afgeschermde demo.

### Gantt en centrale afdeling als laatste regressie

De server controleert bronverplaatsingen tegen de echte oude en nieuwe Gantt-taak met dezelfde bestaande bronallocator als projectscope. Een native Gantt-verplaatsing, afdelingswijziging of resize mag de afleidbare brondag, bronafdeling en bronuren aanpassen. Het uitgewerkte werkpakket behoudt zijn eigen identiteit, expliciete uitvoeringsdatum/tijden, benodigde uren, toegewezen mensen/middelen en actual/rest. Willekeurige bronwijzigingen of een vervalste uren-cache worden geweigerd. Echte store → API → D1-proeven controleren beide kanten.

De klassieke medewerkersinstelling `dept` heeft voorrang boven achtergebleven afdelingsaliassen. De nieuwe medewerker- en middeleneditors schrijven de afdelingsvelden consistent, inclusief een bewust lege afdeling.

### Geïntegreerde private mailbezorging

De gelijktijdige native mailrelease is behouden in deze samengevoegde bouw. Werkpakketuitnodigingen, bestaande uitnodigingen en welkomstmails gebruiken dezelfde serveradapter en de private `CWS_MAILER`-service. De bestaande worker ontvangt uitsluitend één ontvanger, onderwerp en platte tekst; de afzender en providerrechten worden niet door de planner bepaald.

Bij expliciet verzenden registreert de deelactie eerst atomair `sending`. Alleen echte provideracceptatie wordt `sent`; een onzekere uitkomst blijft `sending`, ook wanneer de afsluitende statusregistratie onderbroken wordt. De planner ziet de juiste uitkomst en houdt de kopieerbare link. Er wordt niet automatisch opnieuw verstuurd. De aanvullende API/D1-proeven voor de native route gebruiken gecontroleerde providerfixtures; er is geen echte mail verstuurd. Publiceer de private mailworker volgens `scripts/deploy-mail-relay.mjs` vóór de productie-appbinding.
