# Een strokenplanning uit een afbeelding importeren

CWS zoekt op je apparaat naar taakbalken, fasekoppen en tekst. Je vergelijkt het voorstel met het origineel. Pas bij **Importeren** in de laatste stap slaat CWS de gekozen gegevens op.

## Van afbeelding naar planning

1. Kies in **Slim importeren** voor **Bestanden toevoegen** of **Foto maken of kiezen**. Gebruik PNG, JPEG of WebP. Je kunt maximaal 10 afbeeldingen kiezen van elk maximaal 12 MB en 20 megapixels. Zet HEIC of HEIF eerst om naar JPEG of PNG.
2. Draai het beeld zo nodig en snijd de planning uit. Houd de taaknamen, kolomkoppen en tijdas in beeld. Controleer bij **Strokenplanning gevonden** de uitsnede en het aantal mogelijke taken. Laat **Balken en tekst herkennen** aan en kies **Deze afbeelding herkennen**.
3. Controleer de projectnaam en eventueel het projectnummer. Kies bij **Per kolom** dag, week of maand. Vul bij **Start eerste kolom** de datum met jaartal in die bij de verticale lijn hoort. Bij maanden kies je de eerste dag van de maand.
4. Tik op een regel in **Origineel** of **CWS Gantt**. Blauw toont de planning, groen de realisatie. Oranje markeert onzekere regels. Een rode balk bevat geen werkdag volgens de bedrijfskalender. Controleer dan de tijdas en de datums van die taak. Corrigeer namen, datums en **Gereed %**. Zet een fase op niveau 0 en de bijbehorende taken op niveau 1. Voeg ontbrekende regels toe met **+ Regel** of zet **Meenemen** uit.
5. Bevestig de controle en kies **Naar importvoorbeeld**. Herhaal de controle voor eventuele volgende afbeeldingen. Controleer de projectkoppeling, fasen en wijzigingen in het importvoorbeeld voordat je **Importeren** kiest.

## Waar je op moet letten

- Bij kleine tekst, reflecties of afgedekte balken kunnen waarden ontbreken. Vul de geplande start en einddatum van elke meegenomen taak in. **Lege taken nummeren** vult ontbrekende taaknamen in met een volgnummer. Pas die namen zo nodig aan.
- Een onderbroken balk kan één periode voorstellen. Controleer de tussenliggende dagen en de bedrijfskalender. Handmatig ingevulde datums blijven bij wijziging van de tijdas staan. Met **Datums opnieuw uit balk bepalen** herstel je de berekening voor die regel.
- Geen voorstel voor balken? Probeer een scherpere uitsnede. Handschrift, de vierhoekscorrectie en **Hele afbeelding lezen** gebruiken de gewone tekstherkenning. Je kunt ook **Balken en tekst herkennen** uitzetten.

## Test op computer en telefoon

Gebruik een fictieve planning met een fase en meerdere taken. Kies een week per kolom met 4 januari 2027 als eerste dag. Een balk over de eerste twee kolommen moet 4 tot en met 17 januari tonen. Probeer door te gaan met een einddatum vóór de startdatum of met een lege fase. CWS moet beide fouten melden. Wijzig daarna een naam en controleer dat je de controle opnieuw moet bevestigen. Annuleer in het importvoorbeeld en verifieer dat de planning ongewijzigd blijft.

Voer de automatische controles uit vanuit de projectmap.

```sh
node --test tests/release/unit/vision-*.test.mjs
```
