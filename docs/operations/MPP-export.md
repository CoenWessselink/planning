# Microsoft Project-bestand maken in Gantt

Open Gantt, kies **Exporteren** in de werkbalk of het mobiele menu, kies één project en **Microsoft Project · MPP**. Maak het bestand en download het. Controleer vóór delen de bestandsnaam, de projectnaam en alle fase- en taaknamen. Ook daarin kunnen bijvoorbeeld namen van personen staan.

De browser genereert zelf een MPP14-bestand. Een afzonderlijke installatie van Microsoft Project of conversiedienst is voor export niet nodig. CWS controleert het resultaat vóór de download met een aparte lezer. De bestaande exportrechten en projectselectie blijven gelden.

## Wat de ontvanger krijgt

De planning bevat fasen en taken, datums, mijlpalen, werkuren zonder medewerkerstoewijzing, voortgang in hele procenten en koppelingen tussen taken. Eén werkdag telt acht uur. Controleer de datums na het openen, vooral bij afwijkende werkdagen, vakanties en afhankelijkheden. Een ander programma kan de planning herberekenen.

Projectnummer en projectnaam kunnen voorkomen in de zichtbare bestandsnaam. Het projectnummer kan ook de titel zijn bij een leeg naamveld. De uitvoer bevat geen gebruikersprofiel, bestandspad, auteur, bewerkingsgeschiedenis, medewerkerslijst, afdelingsgegevens, vrije notities, oorspronkelijke interne sleutels of bijlagen. De optie voor notities vervalt bij MPP. Controleer wijzigingen ook na opnieuw opslaan in een ander programma.

Er zijn maximaal 4.999 regels, 30.000 relaties en 10 MB per bestand mogelijk. Plan iedere taak, vul lege fasen en vermijd dubbele of cirkelvormige koppelingen. Koppel afzonderlijke taken. Gebruik namen van maximaal 255 tekens en datums van 2 januari 1984 tot en met 31 december 2149. Kies zo nodig Project XML. Het bestand is geen volledige CWS-back-up. Bij opnieuw inlezen kan hetzelfde tabblad de vier laatste ongewijzigde downloads herkennen via een tijdelijke koppeling in het geheugen. Controleer buiten dit tabblad de taakherkenning.

## Technische controle

De basis wordt opgebouwd met scripts/build-mpp-prototypes.mjs uit lege records en getallen. De uitvoer gebruikt 41 gegevensstromen. De twee documenteigenschappen bevatten alleen de tekencodering. De worker krijgt uitsluitend de zichtbare planning met lokale volgnummers. Bij een afwijkende structuur of inconsistentie in de teruggelezen taken of relaties stopt de download.

Voer onderstaande controles uit vanuit de repository. De browsertest schrijft een voorbeeld met fictieve gegevens en de verwachte zichtbare velden in dezelfde testmap. De laatste controle draait lokaal met Python 3 op die twee bestanden. Gebruik daarnaast een onafhankelijke MPP-lezer voor controles op uitwisseling. Een geslaagde leesproef is geen bewijs van compatibiliteit met alle desktopversies.

```sh
node --test tests/release/unit/mpp-export.test.mjs
npx playwright test --output=playwright-artifacts/e2e export-flow.spec.mjs -g 'MPP|nl mpp'
python3 -B scripts/mpp-audit/cws_check.py --expected playwright-artifacts/e2e/*/projection.json playwright-artifacts/e2e/*/CWS-Planning-Demo.mpp
```
