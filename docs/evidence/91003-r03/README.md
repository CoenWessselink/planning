# 91003 · Werkende ontwikkelversie R03

12 december 2026 · CWS Planning, CWS Material en WeldInspectPro

De vier onderstaande versies horen bij elkaar. De tests zijn uitgevoerd met demonstratiegegevens en lokale diensten. De gecombineerde wijzigingen staan op `upgrade-91003-presentation-r03`. Deze overdracht wijzigt geen productieomgeving of gezamenlijke integratiebranch.

## Geteste bronversies

| Onderdeel | Geteste commit |
| --- | --- |
| planning | [440d4937939d619f08895dd73fdf59e9810934e5](https://github.com/CoenWessselink/planning/commit/440d4937939d619f08895dd73fdf59e9810934e5) |
| NEN1090-marketing | [c0058ea69fa7586f2885fba239315ccad80e95b5](https://github.com/CoenWessselink/NEN1090-marketing/commit/c0058ea69fa7586f2885fba239315ccad80e95b5) |
| nen-1090-app | [c56ec9dde0199a05eb031e759b80a4526aee02c8](https://github.com/CoenWessselink/nen-1090-app/commit/c56ec9dde0199a05eb031e759b80a4526aee02c8) |
| cws-materiaal | [e9054c3457c0460b87fa8c5f07e86beaeef8cfd6](https://github.com/CoenWessselink/cws-materiaal/commit/e9054c3457c0460b87fa8c5f07e86beaeef8cfd6) |

## Afstemming

- **91001** levert de controle op identiteit, projectrechten, beschikbaarheid, gekoppelde afspraken, reserveringen en revisies. De bediening respecteert de autorisatie van de server. Een voorstel om meer dan 100 boekingen te verplaatsen moet als één geheel worden afgewezen. Stilzwijgend opdelen kan een half verplaatste planning opleveren.
- **91002** levert onder meer de projectkeuze, de vier bordweergaven, groepen en selectie. De geteste combinatie bevat de R06-wijzigingen uit Planning `0a981b6b`, Material `2938be30` en WeldInspectPro `86766dac`. Series, productievolgorde en geneste groepen zijn samen met de presentatie gecontroleerd.
- **91003** beheert de bovennavigatie, bediening per rol, website, visuele aanmeldstappen, mailsjablonen en afdrukken. Behoud bij samenvoegen de gebruikersrechten en de feature-instellingen van het ontvangende product. Vergelijk bij een volgende integratie de nieuwe bronversies met de bovenstaande referenties.

## Werk per onderdeel

| Nr. | Resultaat en grens van de controle |
| --- | --- |
| 01 | De bronversies staan per product vast. De technische afstemming is gebaseerd op de gezamenlijke code en de tests van de overdracht tussen de onderdelen. |
| 02 | Productwebsites met productspecifieke beelden en schermvoorbeelden. De oude portretfoto is ook in het laatste deel van de Planning-film vervangen. Controleer echte formulierontvangst apart. |
| 03 | Taalroutes voor Nederlands, Engels en Duits, metadata en technische zoekmachinecontroles. De voorvertoning van Planning sluit indexering uit. Praktijkmetingen van bezoekers en zoekposities vallen buiten de lokale proef. |
| 04 | [Nederlandse voorwaarden](../../91003-voorwaarden-concept.md) en [Engelse en Duitse teksten](../../91003-voorwaarden-en-de.md) blijven concept tot juridische toetsing. |
| 05 | De aanmeldpagina gebruikt de productnaam en de geconfigureerde methoden in de volgorde passkey, mail, Google en code. Activeer een methode pas nadat de echte route en het herstelpad werken. |
| 06 | Engelstalige sjablonen met 18 berichtsoorten per product. Voorbeelden bewijzen de opmaak. Afzender, verzending, bezorging en alle automatische aanleidingen vereisen een aparte controle. |
| 07 | Hoofdnavigatie boven de witte werkruimte, ook bij bedrijfsbeheer. Controle van toetsenbordfocus, menu’s, kleine schermen en leesrollen. |
| 08 | Tijdlijn, klassieke verticale week, lijst en kalender. Het vrije bedrijfsbord ondersteunt eigen velden, opmaak, groepen en twee vensters. Onderlijsten in de volgorde Mensen, Middelen, Machines en Projecten. De werkplaatsmonitor is in beide thema’s geopend en met de muis bediend. |
| 09 | De Gantt-weergave en liggende A3-afdruk volgen de vijf vaste kolommen en dubbele tijdas van de aangeleverde referentie. De proef bevat een testproject van twaalf regels. |
| 10 | De vier afdrukken van dezelfde dagplanning en de afdruk van het vrije bedrijfsbord zijn als PDF gecontroleerd. De onderlijsten blijven buiten de standaardafdruk. Een fysieke printer en alle combinaties van schaal, taal, periode en papier zijn nog niet afgetekend. |
| 11 | De gebruiker kiest periode, ontvangers en toelichting. De download van de ontvanger bleef na een wijziging byte voor byte gelijk aan de oorspronkelijke bijlage. Lees de beperking hieronder. |
| 12 | CWS Work gebruikt de eigen planning, werkbon en rechten. De mobiele proef bevat een QR-bestand, urenregistratie van 90 minuten, herladen en ontvangstbevestiging. Camera en echte telefoons blijven open. |
| 13 | Material omvat voorraad, materieelplanning, inhuur, labels, uitgifte, retour en rapporten. In de tekortproef had annuleren geen gevolg en leverde opslaan één huurregistratie op. |
| 14 | Twaalf rapporten zijn met testgegevens geopend. Materieelbenutting gebruikt reserveringsuren. Dit cijfer meet geen werkelijke draaiuren. |
| 15 | WeldInspectPro heeft een gedeelde projectkiezer, een mobiele inspectieweergave en compactere afdrukken. De proeven met gesimuleerde serverantwoorden dekken de live uitnodigingsroute niet af. |
| 16 | De onderliggende schermbeelden, oorspronkelijke afdrukken en meetgegevens staan in het afzonderlijke controlepakket. Er is geen definitieve productscore toegekend. |

## Belangrijk bij delen

De periode van een volledige bordrevisie is een aanduiding. De ontvanger krijgt de volledige vastgelegde bordinhoud, inclusief verborgen rijen, kolommen en opmerkingen. Deel deze revisie alleen met ontvangers die dat hele bord mogen zien. Voor gedeeltelijke toegang is eerst een afgebakende selectie aan de serverkant nodig. De vaste bijlage is na publicatie ongewijzigd teruggelezen. Een handmatig gekozen PDF wordt bij het kiezen niet inhoudelijk met de bordgegevens vergeleken.

## Controle

- Planning doorliep 536 unittests, 410 integratietests, 13 statische tests en 8 runtimecontroles. De bouwcontrole verifieerde 407 bestanden. Het afzonderlijke Chromium-traject slaagde 49 van 49 keer. Een eerdere poging tijdens gelijktijdig bouwen liep bij de portaalnavigatie vast op de tijdslimiet. In een schone, afzonderlijke uitvoering trad dit niet op.
- Op een Windows-testkopie slaagden de 21 geselecteerde scenario’s in Chrome 159 en in Edge 158. De eerdere afdrukreeks omvatte 26 geslaagde controles. Deze reeksen overlappen.
- Material doorliep 304 applicatietests en 26 identiteitstests. Zie ook de [controle in GitHub](https://github.com/CoenWessselink/cws-materiaal/actions/runs/48959927166).
- WeldInspectPro doorliep 514 unittests, 56 basiscontroles en 14 navigatieproeven. Alle 39 pagina’s van de drie taalversies bevatten projectnummer en paginanummer. De website doorliep 42 tests en 101 taal- en browsercontroles.
- Het synthetische dossier van 400 lassen en 40 testbeelden ging van 445 naar 206 pagina’s. De mediaan van drie PDF-metingen daalde van 5,648 naar 5,231 seconden. De schermopbouw duurde langer, van 0,775 naar 0,928 seconden. Alle 400 lasdetails bleven aanwezig. Een dossier met veel foto’s en ingevulde inspecties kan andere resultaten geven.

### Planning opnieuw testen

Voer deze opdrachten achter elkaar uit in een schone lokale kopie van de geteste Planning-versie. De browserproef gebruikt de lokale testserver met eigen testgegevens. Laat geen andere taak gelijktijdig de testomgeving opbouwen.

```sh
npm ci
npm test
npm run test:runtime
npx playwright install chromium
npx playwright test board-compare-r03 board-period-r03 board-alignment-91003 board-assignment-91001 board-gestures-91002 board-sharing-91002 board-sort-filter-91002 board-sources-r03 company-planboard-91002 planboard-access-focus-91003 planboard-fields-91002 planboard-publication dayplanning-drag dayplanning-print gantt-viewer-91003 mobile-ticket-r03 portal-top-r03 shell-r03 project-picker-91002 recurring-production-91002 --reporter=line
```

De selectie voor de afzonderlijke Windows-proeven was `board-sources-r03 board-compare-r03 board-alignment-91003 board-assignment-91001 dayplanning-print gantt-viewer-91003 shell-r03 mobile-ticket-r03 portal-top-r03 board-period-r03 recurring-production-91002 board-gestures-91002 project-picker-91002`. Gebruik daarvoor telkens één browser via de ingestelde `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`.

## Voor gezamenlijke vrijgave

1. Controleer met 91001 de echte authenticatie, rechten en ontvangst. Passkey en Google voor Material en WeldInspectPro zijn nog niet van begin tot eind bevestigd. De eigen coderoute is niet aangezet in productie. De projectuitnodiging bij WeldInspectPro vereist een werkende serverroute.
2. Herstel de publieke mailafbeeldingen en controleer de certificaatketen van Material. Bij de netwerkproef gaf Planning een 404, gaf WeldInspectPro HTML terug voor een afbeelding en vertrouwde de Windows-werkplek het Material-certificaat niet. Beveiligingscontroles bleven ingeschakeld.
3. Test Outlook, Gmail en mobiel met echte ontvangst. Controleer ook de automatische triggers bij wachtwoordwijziging, proefperiode, herinneringen, betaling, betaalfout, abonnement, opzegging en rechtenwijziging voor elk product.
4. Toets met 91002 de volledige gegevensketen van reservering tot vrijgave en de rechten per gast, beheerder en medewerker. Bevestig de gewenste afbakening van revisies vóór delen met beperkt bevoegde gebruikers.
5. Test op iOS en Android met een fysieke camera en printer. Laat de voorwaarden beoordelen en voer na samenvoegen de regressieproef opnieuw uit op de beoogde versie.
