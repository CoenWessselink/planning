# Afdelingsplanning — scenarioherstel 6 december 2026

## Aanleiding en bron

Opdracht: afdelingsplanning, materialen en planning in verschillende scenario's
testen en herstellen, met een logische bediening vanuit project, medewerker en
middel. Vertrekpunt is `main` op
`b5c6a1ad7d7b18d125713a1580a6af5bfc34f3c8`.

## Hersteld gedrag

- Een medewerker of middel dat vanuit zijn eigen rij wordt gekozen blijft
  geselecteerd wanneer daarna een Ganttactiviteit wordt gekozen. Ook expliciet
  aangepaste mensen, middelen, hoeveelheden en tijden na de eerste activiteitkeuze
  blijven behouden bij een volgende activiteitkeuze. De activiteit krijgt haar
  eigen bronidentiteit en uren; bestaand ander werk wordt niet overschreven.
- Dubbelklikken in vrije ruimte van een projectrij neemt project en afdeling over.
  Dit kiest niet stilzwijgend de eerste activiteit van een project.
- Annuleren bewaart de bronregistratie en geeft de actieve inzet vrij. De
  oorspronkelijke Ganttregel keert niet opnieuw terug in de dagplanning,
  capaciteitsberekening of dagelijkse Gantturen. Het projectbudget blijft intact.
- Het filter **Geannuleerd** toont bewaarde boekingen met hun oorspronkelijke
  bron, medewerkers en middelen. Heropenen gaat bewust via **Bewerken → Status →
  Gepland** en toetst opnieuw op conflicten. Slepen, splitsen, restwerk en delen
  starten geannuleerd werk niet onbedoeld opnieuw. Ook een verouderd formulier
  kan geannuleerd bronwerk niet alsnog splitsen.
- Statuswissels wissen de selectie, zodat acties geen verborgen boekingen raken.
  Actieve filters blijven benoemd als het filtervenster is dichtgeklapt.
- Een expliciete extra werkdag gaat vóór het gewone weekpatroon. Browser en server
  lezen dezelfde oudere werkweek- en medewerkerkalenders. Kalenderwijzigingen
  worden opnieuw tegen bestaande inzet gecontroleerd.

## Gerichte functionele controle

De bestaande B0-referentie blijft leidend: 15 benodigde mensuren, 12 ingepland,
3 toe te wijzen, 32 roosteruren en 16 afzonderlijke projectcapaciteitsuren.
Dezelfde boeking in de weergaven Werk, Mensen en Middelen telt één keer mee.

Vooraf zijn 62 bestaande relevante browserproeven geslaagd. Vier nieuwe
bedieningsproeven reproduceerden afzonderlijk het verloren gaan van keuzes en
rijcontext. Na herstel slagen deze vier proeven plus annuleren/herladen/heropenen
op 1600px en 390px. Model- en API-regressies toetsen annuleren, herbezetting,
geweigerde heropening bij een conflict, kalenderafwijkingen en verouderde
formulieren.

```sh
PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/tmp/chromium npx playwright test dayplanning-workflow-scenarios
node --test tests/release/unit/dayplanning-model.test.mjs tests/release/unit/dayplanning-locale.test.mjs tests/release/integration/dayplanning-state.test.mjs
PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/tmp/chromium npm run verify
```

De volledige releasecontrole wordt op de commit met dit document uitgevoerd;
de procesuitkomst en externe deploymentstatus zijn afzonderlijk bewijs. Tests
gebruiken geïsoleerde lokale D1-gegevens en echte browserbediening. Geen
productieplanning of externe berichten zijn voor deze controles gewijzigd.

## Grens van dit bewijs

Een geslaagde bron-, API- of browserproef bewijst geen ingelogde productietest,
mailbezorging of geactiveerde bedrijfskoppeling met CWS Materiaal. Controleer
de gedeployde commit en de ingelogde opslagroute afzonderlijk. De technische
Material-koppeling houdt Material als bron van reserveringen en voorraad.
