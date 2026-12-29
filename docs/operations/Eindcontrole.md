# CWS Planning vrijgeven

Controleer elke wijziging tegen de oorspronkelijke opdracht. Noteer de oude versie, de verwachte uitkomst en de test per gewijzigd onderdeel. Bewaar vóór de wijziging een herstelbare kopie van de bron en de bestaande publicatiegegevens. Controleer bij gegevenswijzigingen ook een passend databaseherstelpunt. Test herstel in een aparte omgeving.

## GitHub

De workflow **CWS Planning eindcontrole** draait op pushes naar ontwikkeltakken en main, pull requests en de merge queue. Alleen back-uptakken zijn van pushcontroles uitgezonderd. De twaalf groepen draaien onafhankelijk. Het laatste resultaat heet **CWS vrijgave**. Zoek in Actions op de volledige commit. Bekijk bij een fout de eerste mislukte stap, herstel de oorzaak en voer de controles op de nieuwe commit uit.

| Groep | Bewijs |
| --- | --- |
| source | Syntax, vaste beveiligingscontroles, unit-, statische en runtimetests, demo en inventaris |
| integration | Geïsoleerde bedrijfsgegevens, rollen, API, mail- en betaalcontracten, opslaan en versieconflicten |
| app-1 t/m app-8 | Volledige verdeelde Playwright-reeks met onder meer Gantt, Capaciteit, Planbord, delen, import, afdrukken, mobiel en prestaties |
| website | Interactieve voorbeelden en klantreferenties op een eigen webserver |
| extended | Losse keten- en moduleproeven, 4D, IFC, STEP, RVT, mobiele bediening met WebKit, visuele controle en videodecodering |

De controles gebruiken uitsluitend testdata. Een geslaagde simulatie levert geen bewijs voor een echte betaling, mailbezorging, fysieke iPhone of alle mogelijke klantbestanden. Controleer eventuele specifieke acceptatiebestanden en uitkomsten apart. Voeg regressieproeven toe voor gevonden fouten. Pas een ondergrens alleen aan bij een bewust gewijzigde testinventaris.

## Publiceren

Gebruik voor een opgedragen productiepublicatie een schone checkout van de actuele hoofdversie. Maak een release met `npm run build:release -- --environment=production`. De bestaande lokale volledige controle, bron- en pakkethashes blijven vereist. De aanvullende tests draaien in GitHub. Ze kunnen lokaal met `npm run test:extended` worden herhaald na de app- en websitebuild met de productie-origins, geïnstalleerde browsers, ffprobe en het gecontroleerde bestand uit de workflow in `RVT_FIXTURE`.

Voer de officiële uitrol met `npm run deploy:release -- --environment=production` pas uit na beoordeling van de acceptatiepunten. De Pages- en mailpublicatiescripts eisen voor elke productiepublicatie een groen GitHub-resultaat van de exacte push naar main. Ontbrekend bewijs, geen toegang tot GitHub, een andere commit of een overgeslagen groep stopt de publicatie. Een bestaande mislukte run kan na een tijdelijke storing op dezelfde commit opnieuw worden uitgevoerd. De tests voeren zelf geen publicatie of migratie uit.

Een afzonderlijke handmatige upload naar Cloudflare valt buiten deze scripts. Gebruik daarvoor geen losse Wrangler-opdrachten. Bij een onderbreking tussen doelen moet de beheerder elke publicatie afzonderlijk controleren. Het script verricht geen automatische terugzetactie.

## Na de publicatie

Vergelijk de actieve bronversies per Cloudflare-project met GitHub. Het Pages-script doet na de drie uploads een leescontrole en schrijft het resultaat naar `.release/live-review.json`. Een fout op dit moment betekent dat de publicatie al is uitgevoerd en nader onderzoek nodig is. Open ook de gebruikersroutes op desktop en mobiel, inclusief een oude app-link en een projectuitnodiging. Gebruik een afgescheiden testbedrijf voor opslaan, heropenen, delen en intrekken van rechten. Gebruik de testbetaalomgeving en een eigen testpostvak waar die proeven nodig zijn.

Rapporteer per functie de versie, omgeving, invoer, verwachting, waargenomen uitkomst en het bewijs. Gebruik **geslaagd**, **afgekeurd**, **gedeeltelijk getest** of **niet getest**. Benoem bij een gedeeltelijke test wat er nog ontbreekt. Geef bij een kritieke afwijking geen vrijgave.
