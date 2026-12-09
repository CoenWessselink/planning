# 91002 · Planning & Functionality

## Eindcontrole van de gezamenlijke testversie

Op 9 december 2026 is de Planning-versie [2373dbb6](https://github.com/CoenWessselink/planning/commit/2373dbb6cb1300edbce8fe4e570edbd9b08d1d56) met fictieve bedrijfsgegevens gecontroleerd. De versie omvat ook de wijzigingen van 91001 en 91003. In Materiaal is de [gezamenlijke versie 3ad64049](https://github.com/CoenWessselink/cws-materiaal/commit/3ad64049886309131f6290bd073796a8a64265bf) gecontroleerd.

| Controle | Uitkomst |
| --- | --- |
| Planning, gezamenlijke bron | 529 unittests, 394 integratietests en 13 statische tests geslaagd. Alle acht Workers-runtimetests slaagden. De build verifieerde 398 bestanden. |
| Planning, Windows-browser | 98 van 98 gerichte browserproeven geslaagd in één run van 165,9 seconden, zonder overgeslagen tests of herhalingen. Het GitHub-bronarchief draaide met Node 24.14.0, Chrome 158.0.8127.108 en een nieuwe lokale SQLite-database. |
| Materiaal, gezamenlijke bron | 282 tests geslaagd. Een afzonderlijke browserproef bevestigde versieopslag, formules, tekeninglinks, afdrukvoorbeeld en leesrechten. |
| Productie | De oplevering staat op de werk- en testbranches. Deze controles zijn uitgevoerd op testgegevens. |

Een afzonderlijke 99e Windows-proef op dezelfde bronversie vergeleek de gedeelde vector-PDF voor de gekozen Gantt-periode byte voor byte met de originele download. Deze proef slaagde in 3,7 seconden.

[Uitslag en looptijd per Windows-proef](windows-2373dbb6.json)

Tijdens de eerste Windows-reeks bleken een sleepdoel en de gekozen personenweergave gevoelig voor hertekenen en direct herladen. Na de correctie bleven de oorspronkelijk gekozen rij en de medewerkersweergave behouden. De eindcontrole doorliep ook de 4 eerder mislukte gevallen, gelijktijdige bewerking, intrekken van gastrechten, delen van een bevroren bord, de originele Gantt-PDF en de nachtploeg.

## Vrije bedrijfsplanborden op 9 december

De controles gebruikten fictieve bedrijven. Twee afzonderlijke browsers openden hetzelfde opgeslagen Planning-bord. Een vertraagd antwoord van de server viel samen met het typen in een cel. Het concept bleef zichtbaar. Bij opslaan kreeg de tweede browser een versieconflict. Annuleren behield het concept en na bewust herladen was de opgeslagen wijziging van de andere planner weer zichtbaar. De historie bevatte de drie verwachte versies.

Een bedrijfsbeheerder kon één vrij bord delen met een bestaande projectgast. De andere bedrijfsborden bleven afgeschermd. De proeven omvatten het intrekken van leesrechten en het opnieuw openen van het bord. De bijbehorende API en migratie voor gastrechten staan op de gezamenlijke testbranch.

Een berekende kolom combineerde het aantal onderdelen en de uren per onderdeel. De berekening werkte na herladen, bij kopiëren en in het afdrukvoorbeeld. Een tekeninglink opende via de ingevoerde URL. Vrije bordcellen veranderden de planningcapaciteit niet.

CWS Materiaal bewaart vrije borden in zijn eigen bedrijfsdatabase. De browserproef omvatte bewerken, opslaan, ongedaan maken, opnieuw uitvoeren, vergrendelen, herladen, de berekende waarde, tekeninglink en afdrukvoorbeeld. Een tweede gebruiker had leesrechten. Het testbord bleef voor een ander bedrijf afgeschermd en de bestaande reserveringen bleven gelijk. De 91002-werkversie is `63679673` in de Materiaal-repository.

[Tweede browser met versiehistorie](bedrijf-planbord-tweede-browser.png) · [Berekende uren en tekening](91002-calculated-hours-and-drawing.png)

## Eerdere controles op de werkbranches

De wijzigingen staan op `upgrade-91002-functionality-r01` van Planning, Materiaal en WeldInspectPro. De controles gebruikten fictieve projecten en lokale databases. Productiepublicatie valt onder de gezamenlijke release.

| Onderdeel | Uitgevoerde controle |
|---|---|
| Planning | `npm test` controleert de JavaScript-syntaxis, de statische beveiligingsregels, 469 unittests, 360 integratietests, 13 statische tests en de productiebuild. |
| Planning met 91001 | 81 gecombineerde browsertests slaagden. Een planner verplaatste gekoppelde taken, doorliep de projectcockpit, testte de dagplanning en vergeleek de officiële capaciteit met een scenario. Het vrije bedrijfsbord werd bewerkt, vergrendeld, herladen en door een tweede browser geopend. Losse bordtekst boekte geen capaciteit. De personeelscontrole weigerde de vrijgave bij een verlopen certificaat en accepteerde een certificaat tot en met de werkdatum. |
| Archief | Eén projectrevisie met een eigen project-PDF is tweemaal aan dezelfde bevoegde testontvanger gedeeld. De database behield het oorspronkelijke revisienummer en de ontvangerslijst. Het gedownloade bestand kwam byte voor byte overeen. De test gebruikte delen zonder e-mail. |
| Materiaal | `npm run verify` slaagde met 273 tests. In een afzonderlijke browserproef met de server en migraties van 91001 bleven reserveringen gelijk bij voorvertoning en annulering. Bevestigen maakte één reservering. Een persoonlijke bordweergave bleef na herladen bewaard. |
| WeldInspectPro | De gedeelde projectzoeker is aangesloten op de projectkeuze. Typecontrole, productiebuild en 506 tests in 57 suites slaagden. Een aangemelde browsersessie in de productie-app is niet beproefd. |
| Windows-werkplek | Node 24.14 voerde 25 tests uit op de gepubliceerde Planning-code van commit `bbe349a4`. Planning en WeldInspectPro gaven HTTP 200. Voor zowel `www.cws-material.nl` als `app.cws-material.nl` gaf het netwerk een certificaat met de naam **Fortiguard SDNS Blocked Page** terug. De HTTPS-verificatie bleef actief. |

## Eerdere integratieproef Planning

De lokale combinatie van Backend `1fef7d4e`, Functionaliteit `bbe349a4` plus de laatste wijzigingen aan het vrije bord, en Presentatie `cb4186e7` doorstond drie gerichte browsertests. Die bestreken vastgezette rijen en kolommen, PDF en herhaald delen, en documenten en revisies openen vanuit het juiste project. Ook de vijf integratietests van de materiaalkoppeling slaagden.

Voor de gezamenlijke merge is in `layers/laag4_gantt.html` de revisieregel van 91002 gebruikt. Een bevoegde gebruiker kan een kopie live zetten. De opgeslagen revisie heeft geen verwijderactie. De test van de materiaalkoppeling schuift een weekenddatum door naar maandag. Beide branches gebruiken daarvoor dezelfde fixture. De integratieproef is geen publicatie op main.

## Dekking en open punten

De 53 projectsjablonen zijn verdeeld over 12 sectoren. Twaalf voorbeelden komen uit de eerdere projectinstructies. De 41 aanvullende sjablonen gebruiken bewerkbare startwaarden van één dag en nul uur. De 13 vrije bordindelingen zijn afzonderlijke sjablonen voor de presentatie van werkzaamheden.

De automatische terugmelding van de inspectiestatus uit WeldInspectPro en de praktijktest van e-mailaflevering zijn open. De beschikbare Gantt-revisie kan een reeds geüploade project-PDF van de auteur bevatten.

[Weekbord](91002-classic.webp) · [Kalender](91002-calendar.webp) · [Vrij bedrijfsbord](91002-company-board.webp)


## Lasinspecties per werkpakket

Een planner kan een lasinspectie in WeldInspectPro als voorwaarde aan een werkpakket koppelen. De projectcockpit toont de inspecties per werkpakket en opent de vastgelegde bron via de oorspronkelijke project- en las-ID. De bron gebruikt de aanmelding bij WeldInspectPro. De status in Planning is een handmatige bevestiging. Een kritieke open inspectie blokkeert de vrijgave.

De browserproef gebruikte twee lokale fictieve projecten. Na het opslaan en het opnieuw openen van de projectpagina wees de link voor Hal Noord naar de gekozen las. Hal Zuid bevatte die inspectie niet. De proef verifieerde ook dat een open kritieke inspectie de vrijgave blokkeerde. Een tweede proef opende de bron vanuit de Planning-cockpit. Het gepubliceerde domein werd uitsluitend voor deze browserproef naar de lokale WeldInspectPro-app geleid. Weld vroeg om aanmelding. Na het aanmelden van de testinspecteur opende het dossier van **E2E-L001**. De lokale Weld-API las het gekozen project, de las en diens inspectie uit PostgreSQL (alle drie HTTP 200). De proef gebruikte Weld-frontend `a0f8fd57`. Automatische terugkoppeling van een later gewijzigde inspectiestatus naar Planning blijft open.

[Inspecties vanuit de projectcockpit](91002-project-inspections.webp) · [Geopende lasinspectie na aanmelding](91002-native-weld-inspection.webp)

## Praktijkproef met ploegen en sectorsjablonen

In een fictief staalbouwproject legde de planner in Instellingen één montageploeg met twee medewerkers vast. In de dagplanning boekte de planner de ploeg op maandag van 22.00 uur tot dinsdag 06.00 uur. Na herladen stonden vier mensuren op maandag en twaalf op dinsdag. De planner registreerde op maandag 3,5 gewerkte mensuren en wees de ploeg opnieuw toe door de hele ploeg naar de boeking te slepen. De Gantt-behoefte bleef 15 uur en de twee projectbudgetten bleven 12 en 4 uur. Een afzonderlijke modeltest controleert afwezigheid op de tweede dag, behoud van de bronkoppeling en eenmalige afboeking van verbruiksmiddelen.

Voor zes fictieve projecten activeerde de planner de sjablonen Aanbouw, Bedrijfshal, Bordes, Ventilatie-installatie, Assemblage en Preventief onderhoud. Na aanmaak en het genereren van de Gantt bestond elk project uit drie fasen met vijf taken. Na herladen kwamen de taaknamen en de vier opeenvolgende afhankelijkheden per project overeen met het gekozen sjabloon. De planner kan vervolgens zelf de benodigde inzet vastleggen.

[Nachtploeg op dinsdag](91002-nachtploeg.webp)
