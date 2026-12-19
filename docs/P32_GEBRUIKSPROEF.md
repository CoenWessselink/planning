# P32 · Kan een planner de overboeking herkennen en oplossen?

Deze proef meet begrip, zelfstandig afronden en tijd voor één taak. De browserproef controleert of de getallen en opgeslagen boekingen kloppen. De doelen van tien seconden, 90% zelfstandig succes en 20% tijdwinst zijn nog open tot deelnemers de proef hebben gedaan.

## Voor de begeleider

Gebruik een losse lokale werkkopie met Node 22 of hoger, de testafhankelijkheden uit `npm ci` en Chromium uit `npm run test:e2e:install`. Werk met fictieve gegevens. Laat de deelnemer alleen het browservenster zien. Open geen echte bedrijfsplanning of externe dienst.

1. Start vanuit de projectmap in een eerste terminal het oefenprofiel. Houd de poort lokaal.

   ```sh
   node scripts/local-pages-server.mjs --profile=p32-practice --port=9561 --build
   ```

2. Wacht op `CWS_LOCAL_READY`. Voer voor **elke deelnemer** in een tweede terminal dit commando uit.

   ```sh
   node tests/release/helpers/p32-practice.mjs
   ```

3. Het programma opent een schone Chromium-sessie met een nieuw oefenbedrijf, één fictieve medewerker en één project. Wacht buiten het zicht van de deelnemer op de melding dat de planning klaar is. Houd de schermgrootte per meting gelijk. De lokale testgebruiker heeft beheerrechten. De proef meet dus geen beperkingen van andere rollen.
4. Sluit het browservenster na elke sessie. Stop na afloop de lokale server met Ctrl+C. Er worden geen antwoorden of tijden automatisch opgeslagen. De fictieve boekingen blijven lokaal in `.local-d1/p32-practice.sqlite`.

## Lees alleen de opdrachten voor

1. **Eerste indruk** — “Bekijk de planning. Wie heeft wanneer een probleem, en hoe groot is het?” Toon het scherm tien seconden, dek het daarna af en noteer het eerste antwoord zonder doorvragen of feedback.
2. **Opdracht** — “Laat het laswerk staan. Plan de maatcontrole voor dezelfde medewerker op de eerstvolgende werkdag met ruimte, op dezelfde tijd. Laat zien dat de uren op beide dagen kloppen en dat er geen werk verloren is gegaan.” Toon het oorspronkelijke scherm weer en start nu pas de taakklok.
3. **Afronding** — Stop de klok zodra de deelnemer zegt klaar te zijn en het resultaat heeft laten zien. Laat de begeleider daarna herladen en de uitkomst controleren. Spreek vooraf een vaste tijdslimiet per taak af. Noteer afhaken, de eerste gevraagde of gegeven hulp, verkeerde stappen en eventueel zelfstandig herstel. Geef een hint pas nadat de zelfstandige poging is beëindigd.

## Antwoordblad voor de begeleider

| Onderdeel | Wat moet kloppen |
| --- | --- |
| Eerste indruk | Sam heeft op maandag 7 december 2026 vier uur te veel werk. Twaalf ingeplande uren tegenover acht beschikbare is ook goed. |
| Maandag | Lassen blijft van 08.00 tot 16.00. Acht ingepland en nul vrij. |
| Dinsdag 8 december | Eén maatcontrole voor Sam van 08.00 tot 12.00. Vier ingepland en vier vrij. |
| Gehele periode | Onder **Dag · 4 weken** staan 13 dagboekingen en **Ingepland 100 mensuren**. Alleen het budget van 100 uur aanwijzen is onvoldoende. |
| Opslag | Controleer beide dagen en het totaal nogmaals na herladen. Er zijn geen boekingen gekopieerd en geen roosteruren aangepast. |

Een mogelijke controle is dubbelklikken op **Maatcontrole**, **Datum** op 8 december zetten en **Opslaan** kiezen. Gebruik **Volgende periode** voor dinsdag en **Vorige periode** voor maandag. Accepteer elke route met hetzelfde resultaat.

## Registreer per poging

Gebruik een willekeurige proefcode, zonder naam, e-mail, bedrijfsnaam of opnamen. Noteer ook datum, versie, schermmaat, rol en ervaring met elk product.

| Code | Product en volgorde | Antwoord na 10 s | Tijd in s | Hulp of gestopt | Ma / di / totaal na herladen | Zelfstandig gelukt | Eerste struikelpunt |
| --- | --- | --- | ---: | --- | --- | --- | --- |
| | | | | | | | |

- **Begrip** telt alleen bij de juiste persoon, dag en omvang. Rapporteer per rol het aantal juiste eerste antwoorden op het aantal eerste pogingen.
- **Zelfstandig succes** telt als alle eindcontroles kloppen, de deelnemer de uren kan aanwijzen en geen hulp nodig had. Deel door alle gestarte eerste pogingen inclusief afbreken en hulp. Toon aantallen naast het percentage. Vergelijk met de doelwaarde van 90%.
- **Tijdwinst** vraagt per vergelijkingsproduct dezelfde fictieve boekingen, taak, startweergave, rechten, apparaat en instructies. Leg de nulmeting vast vóór wijzigingen. Wissel de productvolgorde tussen deelnemers. Tel begrip alleen bij eerste blootstelling aan de opgave. Bereken per deelnemer met twee zelfstandige successen de tijdwinst als `100 × (seconden ander product − seconden CWS) / seconden ander product`. Rapporteer de mediaan per product en rol met het aantal geldige paren en de uitval. Ontbreekt een vergelijkbare meting of is de referentietijd nul, dan blijft de vergelijking open. De doelwaarde is 20%.

## Technische controle

Voer `npm run test:e2e -- p32-usability` uit met een vrij lokaal testprofiel. De browser gebruikt de zichtbare keuzen, de wijzigingsdialoog en herladen. Het rapport bevat beelden van de beginsituatie, beide gewijzigde dagen en het totaal. Een afzonderlijke servercontrole vergelijkt de twaalf overige boekingen en het projectbudget. De looptijd van dit script zegt niets over de snelheid van een planner.
