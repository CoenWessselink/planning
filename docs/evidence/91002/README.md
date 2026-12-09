# 91002 · Planning & Functionality

## Geteste inrichting

De wijzigingen staan op `upgrade-91002-functionality-r01` van Planning, Materiaal en WeldInspectPro. De controles gebruikten fictieve projecten en lokale databases. Productiepublicatie valt onder de gezamenlijke release.

| Onderdeel | Uitgevoerde controle |
|---|---|
| Planning | `npm test` controleert de JavaScript-syntaxis, de statische beveiligingsregels, 469 unittests, 360 integratietests, 13 statische tests en de productiebuild. |
| Planning met 91001 | 81 gecombineerde browsertests slaagden. Een planner verplaatste gekoppelde taken, doorliep de projectcockpit, testte de dagplanning en vergeleek de officiële capaciteit met een scenario. Het vrije bedrijfsbord werd bewerkt, vergrendeld, herladen en door een tweede browser geopend. Losse bordtekst boekte geen capaciteit. De personeelscontrole weigerde de vrijgave bij een verlopen certificaat en accepteerde een certificaat tot en met de werkdatum. |
| Archief | Eén projectrevisie met een eigen project-PDF is tweemaal aan dezelfde bevoegde testontvanger gedeeld. De database behield het oorspronkelijke revisienummer en de ontvangerslijst. Het gedownloade bestand kwam byte voor byte overeen. De test gebruikte delen zonder e-mail. |
| Materiaal | `npm run verify` slaagde met 273 tests. In een afzonderlijke browserproef met de server en migraties van 91001 bleven reserveringen gelijk bij voorvertoning en annulering. Bevestigen maakte één reservering. Een persoonlijke bordweergave bleef na herladen bewaard. |
| WeldInspectPro | De gedeelde projectzoeker is aangesloten op de projectkeuze. Typecontrole, productiebuild en 506 tests in 57 suites slaagden. Een aangemelde browsersessie in de productie-app is niet beproefd. |
| Windows-werkplek | Node 24.14 voerde 25 tests uit op de gepubliceerde Planning-code van commit `bbe349a4`. Planning en WeldInspectPro gaven HTTP 200. Voor zowel `www.cws-material.nl` als `app.cws-material.nl` gaf het netwerk een certificaat met de naam **Fortiguard SDNS Blocked Page** terug. De HTTPS-verificatie bleef actief. |

## Integratieproef Planning

De lokale combinatie van Backend `1fef7d4e`, Functionaliteit `bbe349a4` plus de laatste wijzigingen aan het vrije bord, en Presentatie `cb4186e7` doorstond drie gerichte browsertests. Die bestreken vastgezette rijen en kolommen, PDF en herhaald delen, en documenten en revisies openen vanuit het juiste project. Ook de vijf integratietests van de materiaalkoppeling slaagden.

Voor de gezamenlijke merge is in `layers/laag4_gantt.html` de revisieregel van 91002 gebruikt. Een bevoegde gebruiker kan een kopie live zetten. De opgeslagen revisie heeft geen verwijderactie. De test van de materiaalkoppeling schuift een weekenddatum door naar maandag. Beide branches gebruiken daarvoor dezelfde fixture. De integratieproef is geen publicatie op main.

## Dekking en open punten

De 53 projectsjablonen zijn verdeeld over 12 sectoren. Twaalf voorbeelden komen uit de eerdere projectinstructies. De 41 aanvullende sjablonen gebruiken bewerkbare startwaarden van één dag en nul uur. De 13 vrije bordindelingen zijn afzonderlijke sjablonen voor de presentatie van werkzaamheden.

Verdere productacceptatie omvat de gastrechten voor afzonderlijke vrije bedrijfsborden, het gelijkwaardige vrije bedrijfsbord in Materiaal, de doorlopende koppeling met inspecties uit WeldInspectPro en de praktijktest van e-mailaflevering. De beschikbare Gantt-revisie kan een reeds geüploade project-PDF van de auteur bevatten. De concrete uitwerking per project en sector, waaronder inzet van vaste ploegen en nachtdiensten, vraagt nog een aparte praktijkproef.

[Weekbord](91002-classic.webp) · [Kalender](91002-calendar.webp) · [Vrij bedrijfsbord](91002-company-board.webp)
