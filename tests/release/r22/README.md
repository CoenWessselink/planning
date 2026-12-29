# CWS Planning R22 · 4D Gantt

Kies Gantt → 4D binnen een project. Op de telefoon staat 4D bij de projectkeuze. Deze weergave opent met het model boven en de Gantt onder. De horizontale greep verdeelt het scherm opnieuw, ook met de pijltoetsen. Dubbelklikken herstelt de verhouding. De knoppen boven het model herstellen de camera, tonen het bovenaanzicht, draaien het model, vergroten het beeld of sluiten 4D.

## Model

Bij meerdere horizontale stramienrasters kun je boven het model wisselen tussen de Z-hoogtes of alle niveaus tonen. Als alle niveaus exact hetzelfde raster en dezelfde labels hebben, opent het laagste niveau. Het aantal zichtbare assen en het totaal staan naast de schakelaar.

- Open IFC uit Tekla of Revit, of een STEP/STP-bestand. Optioneel kun je een CSV-stuklijst kiezen met GUID, Merknummer, Stramien, Fase, Materiaal, kg, Activiteit en Arbeidsuren. Gebruik unieke sleutels. De lezer meldt conflicten.
- Voor RVT open je het model in Revit. Exporteer naar IFC met de stramienen, of download de pyRevit-extensie vanuit de modeldialoog en volg LEESMIJ.txt. Open de resulterende .cws4d.json in dezelfde dialoog.
- Het model blijft lokaal. Met de bewaaroptie wordt een kopie in IndexedDB op dit apparaat bewaard voor dit account, bedrijf, project en deze revisie. Gebruik dat alleen op een vertrouwd apparaat. Via het menu met drie punten kan de lokale kopie worden gewist. Een andere browser moet het model opnieuw openen.
- De limieten zijn 100 MiB voor IFC, 60 MiB voor STEP, 12 MiB voor CSV en 64 MiB voor Revit JSON. Splits grote modellen voor apparaten met weinig vrij geheugen. Maximaal 40.000 zichtbare objecten en 2 miljoen driehoeken per model.
- De stramienlijnen en labels komen uit IfcGrid of de Revit-export. De coördinaten in het infovenster staan in meters in hetzelfde modelstelsel als de objecten. Een positiecode is geen aslijn. STEP zonder expliciete assen krijgt geen gegenereerd raster van bouwassen.

## Koppelen en plannen

1. Controleer in Koppelingen de gevonden fase, het merk, de ascode en het type. Kies per object of groep een andere taak of sla objecten over. Dubbele kandidaten blijven ter controle. Een object volgt één bepalende planningstaak.
2. Materiaal, massa, activiteit en uren komen uit bronvelden of de gekoppelde stuklijst. Vul desgewenst een norm in voor ontbrekende uren, per stuk of per ton met bekend gewicht. Een benadering krijgt ≈. Onbekende waarden krijgen een streep of vraagteken. Uren bij actieve onderdelen zijn hun volledige werklast.
3. Voor ontbrekende taken kan een planner een voorstel maken per fase of per fase en merk, met startdatum en ploeguren per werkdag. Het voorstel rekent opeenvolgende taken met de CWS-kalender en minimaal één werkdag. Het gebruikt de eerste afdeling. Controleer de duur en de afdeling. Bij onbekende uren worden alleen bekende uren overgenomen. Pas na bevestiging worden taken met namen, notities en uren aan de gedeelde projectplanning toegevoegd. Een voorbeeldhal kan zo ook taken toevoegen. Gebruik voor oefeningen een testproject.
4. Klik op een datum, balk of taak. De blauwe onderdelen lopen op de peildag. Een onderdeel is gepland gereed vanaf de dag na de inclusieve einddatum. De stand Geregistreerd toont de huidige taakpercentages en achterstanden op basis van de CWS-registratie. Een datum kiezen toont weer de planning. Er is geen meting van de bouwplaats of historische registratie per object.
5. Klik in het model om de taak te selecteren. Gebruik CSV voor de gefilterde lijst van onderdelen, taken, materialen en uren.

## Controle

Gebruik Node 22 of hoger, Python 3, Chromium en de afhankelijkheden uit de lockfile. Draai npm ci --ignore-scripts en npm run build. Voer npm run test:4d uit. CHROMIUM_BIN kan naar een lokale Chromium verwijzen. Met R22_DIST=dist draait de lezer tegen de distributiebestanden. Voor de renderproef gebruik je python3 tests/release/r22/viewer.py met Playwright en Pillow.

Gebruik voor tests/release/r22/gantt.mjs uitsluitend een geïsoleerde lokale testdatabase. Het script vervangt de lokale planning door testdata. Start node scripts/local-pages-server.mjs --profile=e2e-8917 --port=8917 --reset en voer in een tweede terminal node tests/release/r22/gantt.mjs uit. De test controleert de weergaven, kalender, tijdlijn, planning, stramienen, schermverdeling, lokale opslag en mobiel draaien. De Revit-contracttest gebruikt een gesimuleerde API. Een echte installatie blijft nodig voor een volledige RVT-proef.

De lokale lezers gebruiken web-ifc (MPL-2.0) en occt-import-js / Open Cascade. De distributie bevat hun licentieteksten in assets/4d/vendor. De statische OCCT-aanpassing staat in scripts/occt-static.mjs. De oorspronkelijke bronnen zijn beschikbaar via https://github.com/ThatOpen/engine_web-ifc en https://github.com/kovacsv/occt-import-js.
