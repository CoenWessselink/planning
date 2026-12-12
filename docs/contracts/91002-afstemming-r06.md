# 91002 • Functionaliteit R06 • 12 december 2026

Dit verslag vult het [overzicht van de 15 onderdelen](../evidence/91002-r05/README.md) aan. Gezamenlijke basis 29f0d492, met dezelfde programmabestanden als 7e886abe. Werkbranch vanaf 90b9bdbe. De [overdracht van 91001](91001-afstemming-91002-91003.md) is verwerkt. Geen productie-uitrol of cijfer voor gebruikskwaliteit.

## Werkwijze

1. Selecteer bewerkbare dagboekingen. **Herhalen** maakt één tot 52 nieuwe boekingen per bron, dagelijks, wekelijks, tweewekelijks of maandelijks. Controleer het voorbeeld en de waarschuwingen. De kopieën hebben eigen sleutels. Werkelijke uren en vrijgaven worden niet gekopieerd. Eisen starten onbevestigd. Controleer gekoppelde documenten en inspecties opnieuw. De bestaande hoofdplanning blijft staan.
2. Selecteer ten minste twee boekingen met tijdvakken op dezelfde dag. **Productievolgorde toepassen** sorteert op volgnummer en starttijd. Kies de nieuwe start en de tussenruimte. De duur per boeking blijft gelijk. De laatste boeking moet op die dag passen.
3. Groepeer een vrij bedrijfsbord via het kolommenu en kies een tweede kolom voor een subgroep. Open en sluit groepen met de knoppen. De indeling blijft opgeslagen, de ingeklapte toestand is lokaal. Vastgezette rijen vallen erbuiten. Bij samengevoegde cellen wordt de boom niet getoond. De grens van 5.000 regels en 256 kolommen blijft gelden.

## Afstemming met 91001 en 91003

- De bestaande status-, opslag- en toegangscontrole blijft leidend. Geen migratie. Een reeks beslaat maximaal 500 nieuwe rijen. De aparte simulatie voor verplaatsen behoudt de limiet van 100. Bewaak ook bij latere wijzigingen het verschil tussen een selectie en een volledige bordpublicatie. Filters en ingeklapte groepen schermen geen gegevens af voor ontvangers van een volledige versie.
- De gezamenlijke proeven dekken het koppelen en losmaken van een dagboeking zonder dubbele capaciteit, beperkte rechten, menuvolgorde, focus na Escape en undo, revisies en ontvangst. Bij alleen-lezen ontbreken de nieuwe mutatieknoppen. De bovenbalk, witte werkvlakken en CWS-kleuren blijven behouden.
- [Material R06](https://github.com/CoenWessselink/cws-materiaal/blob/2938be30e4de80de932c7a03bdc0f2c8f173510a/docs/contracts/91002-afstemming-r06.md) gebruikt de reserveringslinks van 91001 en de R03-interface van 91003. Transport en inhuur vereisen bevestiging. De zoekcomponent is gelijk in de drie applicaties. De lasinspectie opent via een projectgebonden link. Er is geen automatische vrijgave op basis van een externe inspectie.

## Controle

Chrome op Windows, Node 24, lokale testbedrijven en SQLite. De brede proef op de eerdere basis 2ccc857f met de R06-wijzigingen leverde 556 van 564 op. Acht proeven vergden de juiste databasepoort of expliciete bedrijfskeuze. De gezamenlijke versie gebruikt de bestaande bedrijfsfixture in de logo-, shell- en opstarttest. Op de bijgewerkte combinatie slaagden 531 unittests, 410 integratietests, 13 statische tests en de afzonderlijke beheertest tegen de Material-API. Twee overlappende browserreeksen slaagden met 31 van 31 en 41 van 41 inclusief alle acht eerdere mislukkingen. Er is geen volledige nieuwe run van alle tests op deze laatste combinatie geclaimd.

Gebruik de Playwright-configuratie met een lege lokale testdatabase. Bij afwijkende poort horen QA_PORT en het profiel qa-<poort> bij elkaar voor de logoproef. De gerichte bestanden staan in tests/release/e2e, met 91001, 91002 en 91003 in de naam, plus planboard-publication, company-logo-reports-r10, settings-complete-r02, shell-r03 en startup-r02. Live e-mail, betalingen, klantagenda’s en een externe productieacceptatie vallen buiten deze proef.

[Herhaalvoorbeeld](../evidence/91002-r06/herhalen.png) · [Groepen](../evidence/91002-r06/groepen.png)
