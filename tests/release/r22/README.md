# CWS Planning R23 · 4D Gantt

Kies Gantt → 4D binnen een project. Op de telefoon staat 4D bij de projectkeuze. Deze weergave opent met het model boven en de Gantt onder. De horizontale greep verdeelt het scherm opnieuw, ook met de pijltoetsen. Dubbelklikken herstelt de verhouding. De knoppen boven het model herstellen de camera, tonen het bovenaanzicht, draaien het model, vergroten het beeld of sluiten 4D.

## Model

Bij meerdere horizontale stramienrasters kun je boven het model wisselen tussen de Z-hoogtes of alle niveaus tonen. Als alle niveaus exact hetzelfde raster en dezelfde labels hebben, opent het laagste niveau. Het aantal zichtbare assen en het totaal staan naast de schakelaar.

- Open IFC uit Tekla of Revit, of een STEP/STP-bestand. Optioneel kun je een CSV-stuklijst kiezen met GUID, Merknummer, Stramien, Fase, Materiaal, kg, Activiteit en Arbeidsuren. Gebruik unieke sleutels. De lezer meldt conflicten.
- Kies rechtstreeks een .rvt-bestand. De lezer werkt op het apparaat zonder Revit, abonnement bij Autodesk of upload van het model. Getest met projecten uit 2023, 2024 en 2025. Andere versies zijn experimenteel. Bij beperkte ruimte op een telefoon kun je een kleiner deelmodel gebruiken.
- RVT levert een reconstructie voor de planning. Controleer aansluitingen, gekromde delen, gekoppelde modellen, ontbrekende elementen en blokvormen in het bronmodel. Bekijk de aantallen bij de modelgegevens (⋯). Gebruik voor maatvoering en extra detail de bijbehorende IFC of de bestaande pyRevit-extensie met .cws4d.json. In de proeven weken vier aansluitende wanduiteinden 15 tot 115 mm af van de IFC-export.
- De aanvullende CSV accepteert GUID en bij RVT ook een uniek ElementId. Herhaalde elementnummers van wapening koppelen niet als één stuk. Bevestig merk en fase, vul ontbrekende uren aan en controleer de taakduur.
- Het model blijft lokaal. Met de bewaaroptie wordt een kopie in IndexedDB op dit apparaat bewaard voor dit account, bedrijf, project en deze revisie. Gebruik dat alleen op een vertrouwd apparaat. Via het menu met drie punten kan de lokale kopie worden gewist. In een andere browser kun je het bronbestand openen of een gedeelde versie kiezen via Projectmodellen.
- De limieten zijn 100 MiB voor RVT of IFC, 60 MiB voor STEP, 12 MiB voor CSV en 64 MiB voor Revit JSON. Splits grote modellen voor apparaten met weinig vrij geheugen. Maximaal 40.000 zichtbare objecten en 2 miljoen driehoeken per model.
- De stramienlijnen en labels komen uit IfcGrid, de herkende rechte modelassen per bouwlaag in RVT of de Revit-export. De coördinaten in het infovenster staan in meters in hetzelfde modelstelsel als de objecten. Een positiecode is geen aslijn. STEP zonder expliciete assen krijgt geen gegenereerd raster van bouwassen.

## Koppelen en plannen

1. Controleer in Koppelingen de gevonden fase, het merk, de ascode en het type. Kies per object of groep een andere taak of sla objecten over. Dubbele kandidaten blijven ter controle. Een object volgt één bepalende planningstaak.
2. Materiaal, massa, activiteit en uren komen uit bronvelden of de gekoppelde stuklijst. Vul desgewenst een norm in voor ontbrekende uren, per stuk of per ton met bekend gewicht. Een benadering krijgt ≈. Onbekende waarden krijgen een streep of vraagteken. Uren bij actieve onderdelen zijn hun volledige werklast.
3. Voor ontbrekende taken kan een planner een voorstel maken per fase of per fase en merk, met startdatum en ploeguren per werkdag. Het voorstel rekent opeenvolgende taken met de CWS-kalender en minimaal één werkdag. Het gebruikt de eerste afdeling. Controleer de duur en de afdeling. Bij onbekende uren worden alleen bekende uren overgenomen. Pas na bevestiging worden taken met namen, notities en uren aan de gedeelde projectplanning toegevoegd. Een voorbeeldhal kan zo ook taken toevoegen. Gebruik voor oefeningen een testproject.
4. Klik op een datum, balk of taak. De blauwe onderdelen lopen op de peildag. Een onderdeel is gepland gereed vanaf de dag na de inclusieve einddatum. De stand Geregistreerd toont de huidige taakpercentages en achterstanden op basis van de CWS-registratie. Een datum kiezen toont weer de planning. Er is geen meting van de bouwplaats of historische registratie per object.
5. Klik in het model om de taak te selecteren. Gebruik CSV voor de gefilterde lijst van onderdelen, taken, materialen en uren.

## Bediening in R23

- Het menu naast Bouwstand geeft toegang tot de gereedschappen. Draai het model, kies een zijde van de kubus, dubbelklik om een draaipunt te kiezen en zet dit punt desgewenst vast. Rechtsklikken of lang indrukken opent de selectieacties.
- Gebruik Ctrl, ⌘ of een kader om te combineren. Zoom op de selectie, isoleer of verberg onderdelen. De spatiebalk herstelt het beeld. Met Los onderdeel kiezen inspecteer je leden binnen een samenstelling. Koppelingen blijven op de hele samenstelling staan.
- Zoek op fase, merk, GUID, staalsoort, profiel en onderdeeltype. Filter tussen twee evenwijdige modelassen. De toets gebruikt het midden van de omhullende maat. Bouten en sparingen zijn afzonderlijk schakelbaar als het model ze als object bevat. Een gat in een bestaand vlak blijft een gat.
- Toon labels, doorsneden, materiaal, technisch beeld of bronfasen. Doorloop fasen los of cumulatief. Bewaar aanzichten en koppel lokale PDF’s aan het model, een fase of een selectie. Meten geeft een indicatief resultaat op de getoonde geometrie in mm.
- Schakel tussen bouwstand, productie, conservering, transport en montage. Oranje betekent een geplande start binnen zeven dagen. Bewerkingen hebben elk een eigen koppeling. Via Werkvolgorde plannen bevestig je nieuwe taken met uren en werkdagen. De keuze Montage bepaalt de bouwstand stuurt de algemene koppeling.
- Vergelijk een ander bronbestand of een opgeslagen projectversie. Controleer onzekere overeenkomsten en de lijst vervallen onderdelen. Exporteer de vergelijking of onderdelenlijst als CSV. Je kunt ook een afbeelding, een stille video in ondersteunde browsers of zelfstandige HTML met optioneel PDF’s opslaan. Deel HTML uitsluitend met bevoegde ontvangers. Het bestand bevat ook verborgen onderdelen.

## Eerdere montageviewers

De bediening combineert de montagefuncties van Powerspex V01 en Tubbergen V06. Open het onderdeelregister bij de eigenschappen van een samenstelling. Je kunt extra IFC-bronvelden in de labels opnemen, selectiecontouren en een metrisch hulpraster aanzetten en rond het midden zoomen. Het model gebruikt parallelprojectie. Het hulpraster is onafhankelijk van de ingelezen stramienen. Bronwaarden blijven ongewijzigd.

Eigen controle is een lokale aantekening per samenstelling. De status en opmerking veranderen de gedeelde taakvoortgang niet. Bewaar ze op een vertrouwd apparaat, exporteer ze afzonderlijk als CSV of selecteer ze expliciet voor een offline HTML. Projectspecifieke oude documenten en technische conclusies zijn niet overgenomen.

## Projectmodellen

Nieuwe versies worden alleen bewaard na expliciete bevestiging. De originele bron, eventuele CSV, koppelingen, norm en camera’s worden dan toegankelijk voor bedrijfsleden met volledige Gantt-toegang, inclusief lezers. Losse projectgasten, support en demo krijgen geen toegang. Lokaal aangebrachte fasegroepen en PDF’s blijven op het apparaat.

Pas vóór uitrol na een herstelpunt alleen migratie 9125_models_4d.sql toe op de Planning-database. Controleer de twee tabellen, de opslagweergave en de zes triggers. Bij terugkeer naar de voorgaande appversie kunnen de tabellen blijven staan. Controleer voor een nieuwe uitrol de opslaglimiet van het bedrijf. Er geldt een maximum van 100 versies per project. Onvoltooide uploads verlopen na twee uur en worden bij een volgende upload binnen het bedrijf opgeruimd. Versies van verwijderde projecten blijven meetellen totdat het project is hersteld en de versies zijn verwijderd.

## Controle

Gebruik Node 22 of hoger, Python 3, Chromium en de afhankelijkheden uit de lockfile. Draai npm ci --ignore-scripts en npm run build. Voer npm run test:4d uit. Met npm run test:4d:studio controleer je de bediening, projectopslag, revisies en exports met Chromium, Python en ffprobe op een tijdelijke lokale testomgeving. CHROMIUM_BIN kan naar een lokale Chromium verwijzen. Met R22_DIST=dist draait de lezer tegen de distributiebestanden. Voor de renderproef gebruik je python3 tests/release/r22/viewer.py met Playwright en Pillow.

Gebruik voor tests/release/r22/gantt.mjs uitsluitend een geïsoleerde lokale testdatabase. Het script vervangt de lokale planning door testdata. Start node scripts/local-pages-server.mjs --profile=e2e-8917 --port=8917 --reset en voer in een tweede terminal node tests/release/r22/gantt.mjs uit. De test controleert de weergaven, kalender, tijdlijn, planning, stramienen, schermverdeling, lokale opslag en mobiel draaien. De Revit-contracttest gebruikt een gesimuleerde API. Een echte installatie blijft nodig voor een volledige RVT-proef.

De lokale lezers gebruiken web-ifc (MPL-2.0) en occt-import-js / Open Cascade. De distributie bevat hun licentieteksten in assets/4d/vendor. De statische OCCT-aanpassing staat in scripts/occt-static.mjs. De oorspronkelijke bronnen zijn beschikbaar via https://github.com/ThatOpen/engine_web-ifc en https://github.com/kovacsv/occt-import-js.

## Directe RVT-import verifiëren

De WebAssembly-lezer komt uit [rvt-rs](https://github.com/DrunkOnJava/rvt-rs), Apache-2.0, Copyright 2026 Griffin Long. De build gebruikt de lokaal vastgelegde bestanden in scripts/rvt. De licentietekst en kennisgeving gaan mee in assets/4d/vendor. De SHA-256-controle in scripts/build-4d.mjs beschermt beide bestanden tegen onverwachte wijzigingen. Er wordt tijdens de build geen vervangende versie gedownload.

De bron van de module is [de viewer](https://drunkonjava.github.io/rvt-rs/assets/rvt_bg-Dkxf4wQI.wasm). De bijbehorende JavaScript-koppeling is overgenomen uit de ingesloten worker van index-CjQtvPeQ.js (SHA-256 5ec02f062ef578cc165f7921b9bac42b05b47b0e6234c04c6bc8994042253af0). De CWS-bewerking verwijdert de viewer, ongebruikte functies, het loggen van brongegevens en de automatische bestandskeuze. De aanroep gebruikt uitsluitend een vast, eigen adres. Het ongewijzigde binaire bestand is gecomprimeerd opgeslagen.

Gebruik na de build de test tests/release/r22/rvt-gantt.mjs met CWS_RVT_FIXTURE naar het in die test genoemde publieke 2025-model. De test verifieert het bronbestand, start een afzonderlijke tijdelijke database en beproeft de tijdlijn, de stuklijst en het herstel na een ongeldig bestand. Met R22_TOUCH=webkit of R22_TOUCH=chromium wordt aanraking en rotatie getest. Een geïnstalleerde Playwright-browser is vereist. Testprojecten worden niet gepubliceerd.

## Planning uit het 3D-model

Open in een bewerkbaar project Gantt → 4D. Kies op mobiel eerst Bewerken. Selecteer een IFC-model of de voorbeeldhal en kies onder Na het openen voor Planning genereren. De knop Planning genereren blijft in het 4D-scherm beschikbaar. Kies via het gereedschapsmenu een 3D-selectie om een deel te plannen.

1. Kies een nieuwe planning, alleen openstaande onderdelen, bestaande koppelingen of een revisie van een eerdere reeks. Een nieuwe reeks voegt taken toe. Controleer bij een revisie de modelversie en eerdere reeks. De koppelingen van een deelplanning moeten bewaard zijn.
2. Controleer de voorgestelde sector, fasen, volgorde en ploeg. Staalbouw, woningbouw, utiliteitsbouw, betonbouw, houtbouw en installatietechniek hebben elk een eigen takenvolgorde en aanpasbare normen. Een werkdag telt mee als deze in de gekozen week én in de bedrijfskalender beschikbaar is. De richting bepaalt of de gekozen datum de start of oplevering is.
3. De lezer benut aanwezige ruimtestructuur, bronhoeveelheden en taken. Brondatums zijn zichtbaar in de details en worden niet als arbeidsuren gebruikt. Modeluren gaan desgewenst voor bij de uitvoering. De normen zijn voorbeelden per ploeg per acht uur. Controleer terugval op stuks, montagevolgorde, vrijgaven en levertijden. De uitkomst is een planningsvoorstel. Voor maximaal 500 taken per voorstel kun je de indeling aanpassen of met een 3D-selectie werken.
4. Bewerk naam, uren, werkdagen en afdeling per taak en kies Herberekenen. Controleer eventuele capaciteitsmeldingen en bevestig het voorstel. Lopende, geboekte of vergrendelde taken blijven beschermd. Vervallen taken worden niet automatisch verwijderd. Bij recht om partners te beheren kun je na bevestiging een uitnodiging voorbereiden voor de geselecteerde taken.
5. Bewaar koppelingen samen met de modelversie. Beheerders van instellingen kunnen normen opslaan per sector. Bij afgeronde taken levert een volledige registratie of het veld Werkelijke mensuren (4D) een voorstel voor de volgende norm op. De planner beslist over toepassing.

De assistent gebruikt de bestaande Gantt- en bedrijfsopslag. Er zijn geen extra diensten of omgevingsvariabelen nodig. Controleer met npm run test:4d en na npm run build met npm run test:4d:assistant. De tweede test gebruikt alleen een tijdelijke lokale database. Met IFC_WEBKIT=1 wordt de mobiele route in WebKit getest.
