# R04 — leesbare Gantt-tekst en vrije afhankelijkheidslijnen

## Aanleiding

De gebruiker meldde na de live R03-controle dat tekst vóór en achter taakbalken niet altijd leesbaar was, een wit wolkachtig vlak had en soms door afhankelijkheidslijnen werd doorkruist. Deze correctie volgt die concrete aanvullende instructie.

## Wijzigingen

De halftransparante achtergronden, randjes, schaduwen en tekstschaduwen rond de externe labels zijn verwijderd. De schermtekst gebruikt een donkere kleur, 11 px en gewicht 600. De vaste beperking van 132 px is vervangen door de werkelijk beschikbare ruimte. Alleen aan de buitenrand van de tijdlijn kan een te lang label nog worden ingekort; de volledige taakgegevens blijven in tabel en taakdetails beschikbaar.

Labels houden een vrije aansluitruimte naast iedere balk. De router behandelt hun gemeten tekstvakken als obstakels, ook de labels van de bron- en doeltaak zelf. Dat geldt voor FS, SS, FF en SF, mijlpalen, fasen en negatieve verschuivingen. De A3-afdruk meet en begrenst zijn tekst afzonderlijk in de SVG-coördinaten en past dezelfde obstakelregel toe.

Na vertraagd laden van het lettertype worden de tekstvakken en routes opnieuw gemeten. Een gerichte proef vond vóór deze correctie maximaal 3 px verschil tussen zichtbare tekst en routercache; dezelfde proef geeft na herstel 0 px. Tijdens slepen bewegen de labels mee. Alleen betrokken of doorkruiste verbindingen worden opnieuw berekend; bestaande SVG-elementen blijven in gebruik. Ook een label van een niet-gekoppelde taak kan een route laten uitwijken. Een gevonden focusfout bij slepen is hersteld: Escape annuleert daadwerkelijk en bewaart de oorspronkelijke planning.

De bestaande 34 px rijhoogte, 18 px taakbalken, donkerder gesloten dagen, dag-/weeklijnen, twee kalenderstroken, veertien dagen marge en één lege slotrij blijven behouden.

## Gerichte controles

Twee nieuwe pure regressies toetsen tekstobstakels naast de acht bestaande routertests. Gerichte browserflows toetsen leesbaarheid en echte DOM-/SVG-tekstgrenzen, bewegende labels, een niet-gekoppeld tekstobstakel, Escape, late lettertypelading en A3-uitvoer. De definitieve volledige controle is geslaagd met exitcode 0: **94 unitchecks, 24 API-checks, 13 statische checks en 158 browsergevallen, samen 289/289**. Syntax, beveiligingscontrole en de build van 93 publieke bestanden zijn eveneens groen. De exacte runtime en controles staan in `r04-verification.json`.

Met labels ingeschakeld halen lokale Chromium-proeven bij 100 en 300 taken een p95-frametijd van 16,8 ms. De router-p95 per dragupdate is respectievelijk 0,2 en 0,5 ms; maximaal twee lijnen worden per update opnieuw gerouteerd. Dit zijn lokale metingen, geen garantie voor ieder apparaat of netwerk.

## R03 daadwerkelijk live gecontroleerd

PR 42 is gepubliceerd als commit `e10c6e85c57bbff3e63a709168614e76404159d7`, Pages-deployment `1a58f206-19a9-4fdd-bbda-307a5fa16a9b`. De ingelogde Windows-browser kreeg van `/api/health` `ok: true`, `schemaOk: true` en `migrationRequired: false`. Eén opstartmeting meldde 613 ms, 128 projecten en 1005 Gantt-regels.

Het herkenbare project `QA-R03-20261201` is via de echte interface aangemaakt, gepland, op Gereed gezet, verwijderd en hersteld. De opgeslagen statussen bleven na herladen behouden; Gereed verdween uit Alle en was onder Gereed beschikbaar. Na de controle is het testproject opnieuw verwijderd uit de actieve planning. Alleen zijn herstelkopie blijft in Verwijderde projecten.

Een eerste lokale testpoging botste met gelijktijdige gebruikerswijzigingen. De opslagbeveiliging hield die poging apart; de actuele serverversie is geladen voordat de test opnieuw werd uitgevoerd. De gebruiker veranderde ondertussen zelf afdelingskleuren, weekendplanbaarheid en een niet-werkbare datum. Die gebruikerswijzigingen zijn behouden. De afzonderlijke Windows-overdracht en datavergelijking onderscheiden dit werk van de QA-bewerkingen.

## Terugkeer en publicatie

De volledig geverifieerde R03-bron en distributie staan in `C:\CWS_Releases\Planning\e10c6e85c57bbff3e63a709168614e76404159d7`. Het verse checkpoint na de livecontrole staat in `C:\CWS_Backups\Planning\20261201_151031_na_rooktest` (versie 3770; 3.209.583 bytes; SHA256 `e7f7f88db0c0d94eb09c353acdf14efb66e74bee6d26243638ca5d1678f2cb37`). Alle 128 oorspronkelijke projectrecords en alle 93 oorspronkelijke Ganttmodellen zijn in die vergelijking exact behouden. Dit is het herstelpunt vóór de R04-tekstcorrectie.

R04 wijzigt geen databaseconfiguratie of schema en past geen productieplanning toe. De nieuwe versie van de assetverwijzingen voorkomt dat de browser de oude labelstijl uit zijn cache gebruikt.
