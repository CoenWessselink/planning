# R02 — implementatie en ingebruikname

## Resultaat

De bestaande applicatie is aangepast aan `CWS_Planning_Compleet_Nieuw_Voorstel_R02(1).pdf` (129 pagina's). De gedeelde navigatie, Projecten, Gantt, Capaciteit en Instellingen gebruiken de compacte R02-indeling: lokale Open Sans-lettertypen, een lage donkere navigatiebalk, witte titelbalk, lichte achtergrond, compacte knoppen en tabellen over de werkbreedte. Alle 19 modules blijven bereikbaar via Apps; de bestaande instellingstabellen blijven beschikbaar. Het referentiedocument bevat voorbeeldgegevens; bestaande gebruikersgegevens worden niet vervangen door die voorbeelden.

Projecten kunnen afzonderlijk of als selectie worden verwijderd. De bevestiging toont de gevolgen. Gekoppelde planning, urenregels, toewijzingen, transport, projectnotities en revisies worden samen gearchiveerd en kunnen via **Verwijderde projecten** worden hersteld. Herstellen weigert een conflicterend projectnummer of gewijzigde koppeling. De beveiliging tegen onbedoeld massaal gegevensverlies accepteert alleen aantoonbaar gearchiveerde verwijderingen.

De normale gebruikersschermen spreken over opslaan, verbinding en herstel. Technische opslagcodes blijven intern. De shell verschijnt vóór het laden van de planning; opstarten gebruikt één aanvraag voor de volledige gedeelde planning. Navigatie en filterkeuzes schrijven geen planning. Een getoonde bevestiging betekent dat de gedeelde opslag de wijziging heeft bevestigd. Bij een onderbroken verbinding blijft de wijziging lokaal bewaard, ook na opnieuw openen; verschillen worden gecontroleerd voordat ze worden samengevoegd.

### Functionele wijzigingen

- **Gantt:** werkdagen en uitzonderingen, FS/SS/FF/SF met positieve en negatieve vertraging, kritiek pad en speling, mijlpalen, baselines, fase-inklappen, revisies alleen-lezen, CSV-scope, A3 en behoud van project/filter/scrollcontext.
- **Capaciteit:** dezelfde rekenbasis voor matrix, KPI's, WHY, CSV en actuele afdruk; echte dag/week/maand/jaarperioden; leeg en nul blijven verschillend; persoonlijke werkweek, bedrijfssluiting en dagcorrecties; verplaatste bronuren worden eenmaal geteld. De afzonderlijke vaste A3-rapportage blijft beschikbaar, inclusief ongekoppelde bronuren en lege afdelingen met capaciteit.
- **Afdelingsplanning, Planbord en Mijn werk:** juiste dag/periode, geen afgekapt taken- of resourceaanbod, behoud van taakidentiteit bij verplaatsen, expliciete medewerkeridentiteit en kloppende afdrukscope.
- **Transport en rapporten:** werkelijke tijdsoverlap; export volgt de zichtbare dag/tabel; Live en scenario A/B blijven gescheiden.
- **Instellingen:** werkelijk bedrijfs- en voorkeurenbeheer, centrale afdelingen, werkweek/kalender en templates met expliciete projectselectie. Alleen een template bekijken verandert de standaard niet. Een lege medewerkerlijst blijft leeg.
- **Import / Export:** bestaande Excel-importer bereikbaar naast CSV; begrijpelijke herstel- en diagnosebediening. Uitnodigingen zijn eerlijk aangeduid als geregistreerd en niet verzonden; er is tijdens verificatie geen e-mail verstuurd.

## Gezamenlijke verificatie

Op 1 december 2026 is `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/tmp/chromium npm run verify` volledig geslaagd:

| Controle | Geslaagd |
|---|---:|
| Unit | 61 |
| API-integratie | 23 |
| Statische controles | 13 |
| Playwright | 78 |
| **Totaal** | **175** |

Syntax, securitycontrole en buildverificatie zijn eveneens geslaagd. De build bevat 90 publiceerbare bestanden; back-ups, interne documentatie en testbestanden worden niet gepubliceerd. De runtimebestanden en meetresultaten zijn vastgelegd in `docs/r02-verification.json`.

De controles omvatten de volledige flow verwijderen → opslaan → opnieuw openen → ander project wijzigen → herstellen, gelijktijdige wijzigingen van twee gebruikers, opslagconflicten, volle lokale opslag met herstelkopie in IndexedDB, een onderbroken opslag gevolgd door opnieuw openen, afdelingsrechten aan de serverkant, werkelijke Gantt-muisacties en scrollgedrag, Excel-afdelingsvalidatie, afdruktotalen en bereikbaarheid op een mobiel scherm.

Een geïsoleerde planning met 76 projecten en 40 Gantt-rijen gebruikte bij beide opstartmetingen één state-aanvraag en nul automatische opslagaanvragen. In lokale Chromium-tests was de shell na circa 41/103 ms zichtbaar en de state na circa 71/129 ms gereed. Dit zijn lokale metingen zonder netwerk- of CPU-vertraging; ze voorspellen niet de reactietijd van de productieverbinding. De zichtbare projectlijst is daarnaast op alle 76 rijen gecontroleerd. De schermen Projecten, Gantt en Instellingen zijn ook handmatig visueel gecontroleerd.

## Live overstap — nog niet uitgevoerd

De nieuwe versie is afzonderlijk voorbereid. Er is geen wijziging aan de live database, geen migratie en geen productiepublicatie uitgevoerd.

1. Vernieuw de bestaande Cloudflare-aanmelding op de Windows-computer met `Set-Location C:\Planning` en `wrangler.cmd login`. De aangetroffen installatie is Wrangler 4.64.0; de opdracht gebruikt de bestaande OAuth-aanmelding.
2. Controleer het juiste Cloudflare-account, de binding en het Pages-project. De live URL is `https://planning-cop.pages.dev/`; het bestaande `npm run deploy` noemt `cws-planning-intern`. Gebruik die deploymentopdracht daarom pas nadat het werkelijke doel is bevestigd.
3. Maak en controleer een productie-export. Stel daarnaast eventuele nog niet gesynchroniseerde gegevens uit de reeds geopende planningtab veilig vóór herladen. Een database-export bevat die browserwijzigingen niet.
4. Pas migratie 0004 toe na de gecontroleerde back-up, publiceer naar het bevestigde doel en voer vervolgens de live opslag-, herlaad-, rechten- en verwijder/herstelcontrole uit met een herkenbaar testproject.

Bij een oude import met alleen `ganttV2` en uitsluitend lokaal afgeleide bronregels kan een afdelingsplanner de eerste bronverplaatsing nog niet opslaan: de server vereist de echte oorspronkelijke occurrence in opgeslagen `gantt.sourcesByDay`. Een reguliere planner/beheerder moet die planning eerst opslaan. Handmatige afdelingsplanning en capaciteitscorrecties werken direct. Deze grens voorkomt dat een gebruiker een zelfbedachte bron als toegestane wijziging kan aanbieden.

## Rechten en afdelingstoegang

R02 voegt de serverrol `afdelingsplanner` toe. De bestaande rollen `admin`, `planner` en `viewer` behouden hun serverrechten. De nieuwe rol krijgt uitsluitend wijzigingen aan planningregels, weektoewijzingen en dagcapaciteit binnen expliciet toegewezen actieve afdelingen. Projecten, Gantt-brontaken, gebruikers, rolbeschrijvingen, instellingen, vrije planbordnotities, projectplanningtabellen, scenario-snapshots en transport blijven voor deze rol alleen leesbaar.

De toewijzingen staan in `app_user_departments` en worden bij iedere API-aanvraag bij het account gelezen. Waarden uit `state.user`, een afdelingsfilter of een inkomende header zijn nooit autorisatie. De backend controleert zowel oude als nieuwe regels, projectkoppelingen, resources en de oorspronkelijke bron bij het verplaatsen van een afgeleide Gantt-taak. Een bronregel kan slechts eenmaal worden vervangen; bronuren en oorspronkelijke identiteit blijven gelijk. Intrekking werkt bij de volgende aanvraag. De bestaande CAS-versiecontrole en bescherming tegen grote gegevensverwijdering blijven actief.

Een beheerder beheert echte accounts op **Instellingen → Gebruikers / Rollen & rechten → Accounts en afdelingstoegang**. Een afdelingsplanner heeft minimaal één bestaande actieve afdeling nodig. Het aanmaken van een account verstuurt geen bericht. De oudere rechtenmatrix blijft beschikbaar als rolbeschrijving en werkafspraak; een extra beschrijving geeft geen servertoegang. Alleen beheerders kunnen accounts toewijzen of deactiveren; de laatste actieve beheerder blijft beschermd.

### Migratie

`migrations/0004_department_planner_scopes.sql` voegt uitsluitend de scope-tabel met samengestelde primaire sleutel toe. Er worden geen bestaande gebruikers of planningen aangepast en geen scopes automatisch toegekend. Pas deze migratie via de bestaande migratieroute toe vóór de nieuwe API wordt gepubliceerd. De runtime voert geen DDL uit. Als de tabel ontbreekt, stopt de schemacontrole met een concrete migratiefout. Dit voorkomt dat de nieuwe rol zonder beveiliging actief wordt.

**De migratie is tijdens deze werkzaamheden uitsluitend in geïsoleerde lokale testdatabases uitgevoerd. Er is geen migratie op de productiedatabase gedaan.** De bestaande Cloudflare-aanmelding kon niet vernieuwd worden; een productie-export of verificatie van de live gegevens kon daardoor nog niet worden afgerond.

### Controle

De serverintegratietests behandelen eigen-afdelingsmutaties, mutaties buiten scope, resource- en afdelingsspoofing, project-/instellingen-/rollenwijzigingen, de identiteit en uren van bronverplaatsingen, dubbele bronvervanging, ingetrokken scopes, beheerderstoegang en deactivering van de laatste beheerder. De browserflow verifieert het accountformulier, alleen-lezen velden en het opslaan/herladen van eigen planning en capaciteit.

## Back-up voor aanpassingen

De oude Windows-installatie is vóór bronwijzigingen volledig gekopieerd naar `C:\CWS_Backups\Planning\20261201_114131_voor_R02\CWS_Planning_Windows_volledig.zip`, inclusief lokale bron, `.git`, afhankelijkheden en bestaande distributie. Alle 469 bestanden zijn door vergelijking van SHA-256 per archiefbestand gecontroleerd. De ZIP heeft SHA-256 `9B61129BD9A9A10B0DF269F4BE20F2AC9D63ABB668A2B0F0EF779416DFD639E8`. Een bronmanifest en herstelnotitie staan ernaast. De bestaande bronmap is intact.

Daarnaast zijn het actuele GitHub-commit `62695ce46b37d2ab7cc913b1902af5706f70f61c`, de bron-ZIP en een git-bundle veiliggesteld. De Windows-map betrof een oudere versie. De geopende browser is niet herladen of gewijzigd. Niet-gesynchroniseerde browsergegevens en de productiedatabase vallen niet onder de geverifieerde bronback-ups; daarvoor is nog geldige toegang tot de live omgeving nodig.
