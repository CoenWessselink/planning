# R02 — vrije planborden en Excel

Bron: Planning main bd27b27a, werkbranch upgrade-910-r02-completion-20261213. Uitvoering en controles: 13 december 2026.

## Werkende route

Bedrijfsplanborden is beschikbaar vanuit Gantt, projecten en afdelingsplanning. Selecteer of maak een bord. **Excel importeren** leest een gewoon `.xlsx`-bestand lokaal, biedt de werkbladkeuze, instelbare koprij en een voorbeeld. **Bordinhoud vervangen** maakt een omkeerbare wijziging; **Opslaan** schrijft de versie via de bestaande bedrijfsgebonden API. Ongedaan, versieconflicten, blokkering en gastrechten blijven gelden.

**Excel exporteren** levert een echte OOXML-werkmap met workbook, worksheet, styles, relations en ZIP-directory. Geen CSV onder een andere extensie. Ondersteund zijn tekst/getallen/datums, rekenkolommen, lettertype/grootte, horizontale en verticale uitlijning, kleur, opmerkingen, HTTP(S)-links, rijhoogte/kolombreedte, verborgen rijen, samenvoegen, vastgezette kolommen/rijen en vergelijkingsregels. Het eerste werkblad bevat de huidige bordinhoud; gekoppelde boekingsidentiteiten worden niet naar Excel overgedragen.

Lettergrootte (8–72 pt) en verticale uitlijning staan in het contextmenu. Voorwaardelijke opmaak ondersteunt gelijk/ongelijk, tekst bevat, numerieke grenzen, leeg/niet-leeg en datums vóór een vaste datum of vandaag. Regels kunnen alle regels van gekozen kolommen of alleen geselecteerde rijen betreffen. De eerste passende regel bepaalt de opmaak. Scherm, vergelijkingsvenster en afdrukvoorbeeld gebruiken dezelfde evaluator.

## Interchange en grenzen

- Import/export heeft geen extra runtime-package of externe CDN nodig. ZIP-writer gebruikt standaard opgeslagen ZIP-delen; gecomprimeerde import gebruikt de browser-API DecompressionStream.
- Maximaal 8 MiB bronbestand, 16 MiB uitgepakt, 512 archiefdelen, 5000 bordrijen en 256 kolommen. Het bestaande API-requestmaximum van 512 kB en complexiteitslimieten blijven gelden. Een te groot importresultaat wordt vóór vervangen afgewezen.
- Macrobestanden, binaire workbookdelen, versleutelde ZIP-bestanden, DTD/entities en ongeldige/te grote ZIP-onderdelen worden afgewezen. Geen externe relaties worden opgehaald.
- Een consistente rekenkolom met uitsluitend veilige rekenkundige verwijzingen binnen dezelfde rij blijft een formule. Andere Excel-formules worden niet uitgevoerd en worden met hun opgeslagen waarde overgenomen. Ontbreekt die waarde, dan verschijnt `#FORMULA!`; het voorbeeld meldt hoeveel formules zo zijn overgenomen.
- Niet-ondersteunde conditionele opmaak, grafieken, afbeeldingen en draaitabellen worden met een melding overgeslagen. Verborgen Excel-kolommen worden zichtbaar geïmporteerd met een melding. Onveilige/interne hyperlinks worden weggelaten met een melding.
- XLSX is een gegevensuitwisseling, geen volledige Excel-kloon. De bedrijfsplanning wordt niet uit celtekst afgeleid en de import wijzigt geen boekingen of capaciteit.

## Controles

- Nieuwe unit- en echte D1/SQLite-integratietests: 3 geslaagd. Opmaak/regeldata worden bewaard; onbekende rijen/kolommen, ongeldige stijlen, datums, operatoren en uitvoerbare expressies worden geweigerd.
- Bestaande planboard-revisions integratiesuite: 15 geslaagd, inclusief beperkte selectie, metadata-afscherming, concurrentie, publicatie en intrekken.
- Chromium 158, lokaal profiel e2e-8794: Excel invoer → werkbladkeuze → opmaak/regelbewerking → opslaan → opnieuw laden → berekening → afdrukvoorbeeld → echte XLSX-download: geslaagd. Overmatige decompressiegrootte en beschadigde ZIP-invoer: geslaagd.
- Bestaande afdrukcontroles: A2 in beide richtingen met werkelijk PDF-papierformaat en uitgestelde logo-ophaling; smalle rapporten met geselecteerde gegevens en vertaalde kop: geslaagd.
- Onafhankelijke openpyxl 3.1.5 bronfixture en lezer: geëxporteerd bestand opent en bewaart waarden, formules, berekende cache, echte datums, fontgrootte, uitlijning, kleuren, hyperlinks, opmerkingen, letterlijke `=HYPERLINK(...)`-tekst, samenvoegingen, freeze-panes, afmetingen en native conditionele regels.

Deze controles betreffen de genoemde lokale werkbranch. Zij zijn geen bewering dat R02 al naar productie is gepubliceerd.
