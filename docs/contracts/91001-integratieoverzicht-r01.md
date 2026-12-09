# CWS Upgrade R01 · Integratie-overzicht

Dit overzicht koppelt de acceptatieproeven aan de geteste bronversies. De drie producten hebben een gezamenlijke testbranch met de naam `upgrade-910-integration-r01` in hun eigen repository.

| Product | Geteste bronversie | Uitkomst |
|---|---|---|
| Planning | [Backend 3d6c4cd](https://github.com/CoenWessselink/planning/commit/3d6c4cd58f3c1e09a3e29ed7cdb391f24c4324c0) | De gepubliceerde backend komt overeen met de lokaal opgeleverde bron. Alle 388 backend-integratietests slaagden bij herhaling. |
| Planning | [Integratie ba6a8f5](https://github.com/CoenWessselink/planning/commit/ba6a8f501032a9fa50ed44fed54c0d9c081d90a2) | `npm test` en `npm run test:runtime` omvatten 529 unit-, 394 integratie-, 13 statische en 8 Workers-tests. De build verifieerde 398 bestanden. |
| CWS Materiaal | [Integratie 183a5c8](https://github.com/CoenWessselink/cws-materiaal/commit/183a5c817873302650b95908a7310546426f8865) | Alle 282 tests van `npm run verify` slaagden. De build leverde 57 websitepagina’s en 13 afgeschermde routes voor de Nederlandstalige, Engelse en Duitse versie. |
| WeldInspectPro | [API-integratie 09af071](https://github.com/CoenWessselink/NEN10900-api/commit/09af07126fab9af9a48b68be6dbb4b917f25c336) | De acht lokale API-testgroepen telden 745 geslaagde tests. De optionele benchmark voor het projectoverzicht slaagde in een afzonderlijke uitvoering. Met frontend `c8e44f0` slaagden twaalf browserproeven en een afzonderlijke prestatieproef. |

## Planning in de browser

Op [5089707](https://github.com/CoenWessselink/planning/commit/508970789bd4af48ba710c216227d692985ea39d) doorliepen Chromium en WebKit elk zes revisie- en gastscenario’s. Een beheerder kon een bord delen en de toegang intrekken. Een ontvanger kon de bevroren revisie openen, de formule en tekeninglink raadplegen en de ontvangst bevestigen. Bij twee keer delen bleef het revisienummer behouden. De gedownloade Gantt-PDF kwam byte voor byte overeen met het origineel.

Op dezelfde versie slaagden 41 Chromium-proeven voor onder meer registratie, pakketkeuze, klantdossiers, uitnodigingen en alleen-lezen supporttoegang. De betaal- en mailproeven gebruikten testgegevens en gesimuleerde diensten.

Na de wijziging aan het aanmaken van bedrijfsborden op `ba6a8f5` zijn ook twaalf Chromium-proeven voor bedrijfsborden, revisies en navigatie samen uitgevoerd. Alle twaalf slaagden. De navigatieproef stelt nu vooraf de persoonlijke dagplanningsvoorkeur van de testgebruiker in. De proef voor het kopiëren van een revisielink wacht op de zichtbare bevestiging of het veld voor handmatig kopiëren. Die proef slaagde daarnaast vijf keer achter elkaar in Chromium en vijf keer in WebKit. [Geteste testcorrecties op de integratiebranch](https://github.com/CoenWessselink/planning/commit/29b5030fa1c2104cc1bdfbc881c65eb822c20d27)

## CWS Materiaal

De afdrukproef genereerde een picklijst, pakbon en werkbon in elk van de drie talen. De negen PDF’s telden samen 38 A4-pagina’s. Elk document bevatte 88 regels. De proef controleerde ook de aantallen, partijnummers, lange tekst, herhaalde kolomkoppen en paginanummers.

## WeldInspectPro

De API-testbranch combineert backend `f164c5b` met presentatie `664d67c` en de vier aangepaste mailtests uit de overdracht. De 613 bestanden van de applicatie, tests, migraties, scripts, workflows en geselecteerde configuratie zijn vergeleken met de lokaal geteste kandidaat. Alle gecontroleerde bestanden kwamen overeen. Beide broncommits zijn ouders van de integratiecommit. [API-overdracht en testopstelling](https://github.com/CoenWessselink/NEN10900-api/blob/09af07126fab9af9a48b68be6dbb4b917f25c336/docs/integration/weld-91001-91003.md)

Na publicatie van de testbranch slaagden alle 168 herhaalde controles op de factuur- en accountmails, documenttaal, betaalbevestiging en de UTC-tijd van de bestelling. De lokale PostgreSQL-sessie gebruikte de tijdzone Europe/Amsterdam. De proeven gebruikten gesimuleerde mail.

## Productievrijgave

De Planning-migraties zijn in twee volgordes op herstelde databasekopieën uitgevoerd. Beide leverden 59 tabellen op, met behoud van de aantallen in de oorspronkelijke 49 tabellen en zonder fouten in de verwijzingen. [Verslag van de hersteloefening](91001-production-restore-2026-12-09.md)

Voor de live keten staan een aanmelding met een echte gebruiker, ontvangst van een bericht in een testpostvak en een nieuwe transactie met Mollie in testmodus open. De hier vastgelegde bronversies en controles betreffen de ontwikkel- en testbranches.
