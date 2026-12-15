# CWS Planning – Gebruiksgemak R03

Basis is main 5a645a7. De oplevering staat op gebruiksgemak-r03. Voor deze wijziging is geen databasemigratie nodig.

| Onderdeel | Al aanwezig bij integratie | Aanvullingen in R03 |
| --- | --- | --- |
| Gantt | Nieuw project op desktop en mobiel, Vandaag, zoomvoorkeuren, versiegeschiedenis | Dubbelklik op lege regel, Ctrl+D, Ctrl+Z/Y, naam, einddatum en duur tijdens slepen, filters wissen |
| Planbord | Week kopiëren in klassieke weekweergave, vrije regels, kolombreedtes, direct typen, selectie wissen, klembord en contextmenu in het tabelbord | Kolom met waarden dupliceren, beschikbare mensen eerst tenzij de gebruiker zelf een volgorde kiest, markering van vandaag op de tijdas |
| Capaciteit | Beschikbaar, benodigd en verschil per periode, negatieve afwijkingen, bronregels | Bezettingspercentage, tekort in uren, projectnamen bij aanwijzen, overzicht van overbelaste weken per afdeling in de gekozen periode, doorklikken naar Gantt-taken |
| Algemeen | Automatisch opslaan, Ctrl+K, bestaande voorkeuren en Escape | Handmatig opslaan en Ctrl+S, foutmelding, tijd laatste bevestigde opslag, favorieten en recente projecten, volledig scherm waar ondersteund, F1 en Enter in de projectdialoog |
| Eerste gebruik | Lege omgeving of basisdemo met fictief project, bestaande bedrijfsgebonden betaalroute | Rondleiding in vijf stappen, resterende dagen, abonnementslink voor beheerders van een proefbedrijf, voorbeeldproject naar prullenbak |
| Vormgeving | Witte basis en blauwe primaire knoppen | Gedeelde lijniconen voor standaardacties, uitleg bij aanwijzen en aanraakbediening |

## Aandachtspunten voor beheer

- Favorieten en recente projecten staan per gebruiker en bedrijf in de huidige browser. Alleen projecten uit de toegankelijke projectlijst worden getoond.
- In het klassieke weekbord bevat de kopie de zichtbare, bewerkbare boekingen. Controleer filters voordat je kopieert.
- De weekanalyse gebruikt de gekozen periode en filters. Bij een gedeeltelijke eerste of laatste week telt alleen het geselecteerde deel mee.
- Een open dialoog met eigen validatie bevestig je eerst. Het vrije tabelbord behoudt zijn eigen opslagfunctie. Ctrl+S omzeilt geen rechten of versieconflicten.
- Het verwijderen van het voorbeeldproject vraagt bevestiging en omvat wijzigingen in dat project. Alleen in een verder lege planning kan een beheerder daarbij ongebruikte, als voorbeeld gemarkeerde stamgegevens deactiveren. Die blijven beschikbaar voor herstel.
- De abonnementslink gebruikt het bestaande bedrijfs-ID. De tests gebruiken fictieve gegevens en een gesimuleerde betaalprovider. Er is geen echte betaling gedaan.

## Controle

Gebruik de unit-, static- en integratiesuites, de syntax- en beveiligingscontrole, en de Playwright-tests voor Gantt, capaciteit, planbord, zoeken en proefregistratie. De nieuwe quick-r03-test controleert de proeflink, favorieten, de rondleiding, opslaan met een gesimuleerde fout en herstel, sneltoetsen en het verwijderen van het voorbeeldproject na herladen.
