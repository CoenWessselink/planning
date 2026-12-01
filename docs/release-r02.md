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

## Live overstap — doel bevestigd

De Cloudflare-aanmelding op de Windows-computer is op 1 december 2026 geslaagd. De actuele Pages-projectlijst bevestigt deze mapping:

| Onderdeel | Bevestigde waarde |
|---|---|
| Pages-projectnaam voor Wrangler | `planning` |
| Productiedomein | `https://planning-cop.pages.dev/` |
| Productiebranch | `main` |
| D1-database / binding | `cws-planning-intern` / `DB` |
| Bestaande productiedeployment voor rollback | `5b06d59d-debe-4a31-83bc-87cb3087dea1` |
| Broncommit van die deployment | `62695ce` |

`wrangler.toml` en `npm run deploy` gebruiken nu beide Pages-project `planning`. De D1-naam, database-ID, binding en Cloudflare-variabelen zijn behouden. Productieplacement staat expliciet op `off` onder `[env.production.placement]`, overeenkomstig de aangetroffen productie-instelling. De [Pages-configuratiedocumentatie](https://developers.cloudflare.com/pages/functions/wrangler-configuration/) beschrijft de projectnaam, productieomgeving en branchkeuze; de domeinnaam hoeft niet gelijk te zijn aan de CLI-projectnaam.

Op Windows is de SQL-export van **276.292.985 bytes** teruggelezen in een aparte SQLite-database. `integrity_check` is `ok`, de foreign-keycontrole heeft nul fouten en de actuele commit- en chunkchecksums kloppen. De SQL-export heeft SHA-256 `991527432276291679E8CD532530F984B31B4DCD95B8760347654B020C81D87E`.

De bestaande browser is vóór herladen via **Export huidige state** veiliggesteld. De JSON-export bevat versie 3714, 128 projecten, 92 Gantt-modellen en 993 Gantt-rijen; alle planningssecties komen exact overeen met de database-export. De browser meldt geen nog op te slaan wijzigingen. De JSON heeft SHA-256 `1A02D70A977F611410441DA5B9FBB802AB8B48948BDA1B924EA127C93BE9EFED`. Beide volledige kopieën en hun verificatieverslagen staan naast de oorspronkelijke programmaback-up.

1. De SQL-export en de browserexport zijn geverifieerd; migratie 0004 is daarna succesvol op productie uitgevoerd. De oorspronkelijke planningsversie blijft 3714.
2. Publiceer de geverifieerde release met expliciete productiebranch: `npx --yes wrangler@4.120.0 pages deploy dist --project-name=planning --branch=main`. Het reguliere `npm run deploy` voert eerst de volledige verificatie uit; zonder expliciete branch volgt Wrangler de huidige Git-branch.
3. Controleer live opslaan, herladen, rechten en verwijderen/herstellen met een herkenbaar testproject. Leg de nieuwe deployment-ID en uitkomst vast. De hierboven vermelde bestaande deployment is het terugkeerpunt voor de applicatie; de SQL-export is de afzonderlijke herstelbron voor gegevens.

Bij een oude import met alleen `ganttV2` en uitsluitend lokaal afgeleide bronregels kan een afdelingsplanner de eerste bronverplaatsing nog niet opslaan: de server vereist de echte oorspronkelijke occurrence in opgeslagen `gantt.sourcesByDay`. Een reguliere planner/beheerder moet die planning eerst opslaan. Handmatige afdelingsplanning en capaciteitscorrecties werken direct. Deze grens voorkomt dat een gebruiker een zelfbedachte bron als toegestane wijziging kan aanbieden.

## Rechten en afdelingstoegang

R02 voegt de serverrol `afdelingsplanner` toe. De bestaande rollen `admin`, `planner` en `viewer` behouden hun serverrechten. De nieuwe rol krijgt uitsluitend wijzigingen aan planningregels, weektoewijzingen en dagcapaciteit binnen expliciet toegewezen actieve afdelingen. Projecten, Gantt-brontaken, gebruikers, rolbeschrijvingen, instellingen, vrije planbordnotities, projectplanningtabellen, scenario-snapshots en transport blijven voor deze rol alleen leesbaar.

De toewijzingen staan in `app_user_departments` en worden bij iedere API-aanvraag bij het account gelezen. Waarden uit `state.user`, een afdelingsfilter of een inkomende header zijn nooit autorisatie. De backend controleert zowel oude als nieuwe regels, projectkoppelingen, resources en de oorspronkelijke bron bij het verplaatsen van een afgeleide Gantt-taak. Een bronregel kan slechts eenmaal worden vervangen; bronuren en oorspronkelijke identiteit blijven gelijk. Intrekking werkt bij de volgende aanvraag. De bestaande CAS-versiecontrole en bescherming tegen grote gegevensverwijdering blijven actief.

Een beheerder beheert echte accounts op **Instellingen → Gebruikers / Rollen & rechten → Accounts en afdelingstoegang**. Een afdelingsplanner heeft minimaal één bestaande actieve afdeling nodig. Het aanmaken van een account verstuurt geen bericht. De oudere rechtenmatrix blijft beschikbaar als rolbeschrijving en werkafspraak; een extra beschrijving geeft geen servertoegang. Alleen beheerders kunnen accounts toewijzen of deactiveren; de laatste actieve beheerder blijft beschermd.

### Migratie

`migrations/0004_department_planner_scopes.sql` voegt uitsluitend de scope-tabel met samengestelde primaire sleutel toe. Er worden geen bestaande gebruikers of planningen aangepast en geen scopes automatisch toegekend. Pas deze migratie via de bestaande migratieroute toe vóór de nieuwe API wordt gepubliceerd. De runtime voert geen DDL uit. Als de tabel ontbreekt, stopt de schemacontrole met een concrete migratiefout. Dit voorkomt dat de nieuwe rol zonder beveiliging actief wordt.

De migratie is in geïsoleerde lokale testdatabases geverifieerd en op 1 december 2026 na de gecontroleerde productieback-up ook live uitgevoerd. Het migratiejournaal, de tabelcontrole en de behouden stateversie zijn naast de back-up vastgelegd.

### Controle

De serverintegratietests behandelen eigen-afdelingsmutaties, mutaties buiten scope, resource- en afdelingsspoofing, project-/instellingen-/rollenwijzigingen, de identiteit en uren van bronverplaatsingen, dubbele bronvervanging, ingetrokken scopes, beheerderstoegang en deactivering van de laatste beheerder. De browserflow verifieert het accountformulier, alleen-lezen velden en het opslaan/herladen van eigen planning en capaciteit.

## Back-up voor aanpassingen

De oude Windows-installatie is vóór bronwijzigingen volledig gekopieerd naar `C:\CWS_Backups\Planning\20261201_114131_voor_R02\CWS_Planning_Windows_volledig.zip`, inclusief lokale bron, `.git`, afhankelijkheden en bestaande distributie. Alle 469 bestanden zijn door vergelijking van SHA-256 per archiefbestand gecontroleerd. De ZIP heeft SHA-256 `9B61129BD9A9A10B0DF269F4BE20F2AC9D63ABB668A2B0F0EF779416DFD639E8`. Een bronmanifest en herstelnotitie staan ernaast. De bestaande bronmap is intact.

Daarnaast zijn het actuele GitHub-commit `62695ce46b37d2ab7cc913b1902af5706f70f61c`, de bron-ZIP en een git-bundle veiliggesteld. De Windows-map betrof een oudere versie. Tijdens het maken van deze bronback-ups is de geopende browser niet herladen. De afzonderlijke browser- en database-export zijn inmiddels ook geverifieerd, zoals hierboven beschreven.
