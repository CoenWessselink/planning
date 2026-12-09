# CWS Upgrade R01 · Vormgeving en presentatie

Stand van 9 december 2026. De nieuwe schermen en afdrukken staan op de ontwikkeltak `upgrade-91003-presentation-r01`. De gezamenlijke productiepublicatie staat open.

## Bronversies voor integratie

| Repository | Herstelbranch | Laatste geteste bronwijziging |
|---|---|---|
| [Planning](https://github.com/CoenWessselink/planning/tree/upgrade-91003-presentation-r01) | backup-91003-r01-b5c6a1ad | 95632977 |
| [Material](https://github.com/CoenWessselink/cws-materiaal/tree/upgrade-91003-presentation-r01) | backup-91003-r01-99031a46 | 3a03d5d4 |
| [WeldInspectPro app](https://github.com/CoenWessselink/nen-1090-app/tree/upgrade-91003-presentation-r01) | backup-91003-r01-07742e16 | c043ad42 |
| [WeldInspectPro website](https://github.com/CoenWessselink/NEN1090-marketing/tree/upgrade-91003-presentation-r01) | backup-91003-r01-e3a0682c | bbdfe30d |

## Wat werkt en wat nog openstaat

| Onderdeel | Uitgevoerd en gecontroleerd | Open voor de gezamenlijke oplevering |
|---|---|---|
| Websites en SEO | Planning gebruikt andere beroepsfoto’s, herziene metadata en minder persoonlijke contactinformatie. De taalschakelaar en publieke routes zijn met gebruikerstests gecontroleerd. De Weld-website laat echte screenshots op originele resolutie bekijken. | Werkelijke contactontvangst, actuele Core Web Vitals per domein en volledige productspecifieke controle op mobiele apparaten. |
| Voorwaarden | Het gezamenlijke Nederlandse concept vergelijkt de bestaande producten en markeert keuzes over aansprakelijkheid, export en looptijd. Zie [het concept](91003-voorwaarden-concept.md). | Juridische toets, productbijlagen, vertalingen en versiegebonden publicatie bij de bestelling. |
| Inloggen en mail | De drie logintitels en contactadressen zijn aangepast. Planning toont de beschikbare methoden in de afgesproken volgorde. Uitnodigingen, welkom, delen en factuurmail in Planning en verificatie en herstel via de gedeelde identity-worker zijn aangepast. | Rechtstreekse providerkeuze per knop, vier werkende routes per programma, volledige dekking van alle 18 soorten mail over drie producten en werkelijk ontvangen berichten in Outlook en Gmail. |
| Planbord | Tijdlijn, klassieke week, lijst en kalender openen de overeenkomende afdruk. In de gecombineerde desktopversie blijven Mensen, Middelen, Machines en Projecten bereikbaar terwijl het planbord scrolt. De PDF neemt de gekozen periode, kolommen en geselecteerde zichtbare regels over. | Alle vrije velden, kleur- en groepsinstellingen tot in de uitvoer, twee borden naast elkaar, werkplaatsmonitor en de volledige bewerk- en sleepbediening op alle apparaten. |
| Gantt, delen en revisies | Afdruk van huidig project en historische revisie in de browser getest, met de originele Stationskwartier-PDF als referentie. De nieuwe ontvangerpagina gebruikt de toegelaten revisie, toont de opgeslagen werkzaamheden en de beschikbare originele PDF, en bevestigt uitsluitend op verzoek. Een revisie met een vast volgnummer toont geen verwijderactie. | De complete afzenderroute van periode en ontvangers naar één nieuwe revisie met vastgelegde PDF, revisievergelijking, verzendoverzicht en een proef met echte organisaties. |
| CWS Work | Mobiele werkpakketpagina met project, tijd, mensen, middelen, benodigdheden en expliciete bevestiging. De bestaande, per ontvanger begrensde toegang blijft leidend. Werkpakket op 320 en 390 pixels gecontroleerd. | Compleet persoonlijk dag- en weekoverzicht, werkbonnen, uren, documenten, QR-scanning en storingsmeldingen vanuit de medewerkersomgeving. |
| Material | Individuele en gefilterde bulklabels, QR en Code 128, zichtbaarheid van bewerkacties bij alleen-lezen toegang en vijf managementrapporten. De rapporten lezen de gegevens van het geselecteerde bedrijf. Demo-afdrukken dragen een demomarkering. | Resterende bezettings-, productiviteits-, leverbetrouwbaarheids- en gereedheidsrapporten, en volledige visuele controle van de overige procesdocumenten. |
| WeldInspectPro | Inlogscherm met origineel logo. Rapportbijlagen worden gelijktijdig voorbereid. Bij gelijktijdige gereedmeldingen opent één printvenster. | Doorlooptijd met een groot inspectiedossier, ledenbeheer, uitnodigingen, mail en alleen-lezen gebruik in de gezamenlijke versie. |

## Verificatie

- De eigen Planning-bron doorliep 467 unittests, 359 integratietests, 13 statische tests en de distributiebouw. Nadien zijn ook de gewijzigde revisie-, print- en uitnodigingsroutes afzonderlijk getest.
- In een afzonderlijke werkmap zijn de Planning-versies van 91001, 91002 en 91003 gecombineerd. Voor de vier schermweergaven op 1600 × 1000 pixels zijn zowel de vier onderlijsten als de juiste standaardafdruk met browsercontroles geverifieerd. De screenshotnamen verwijzen naar de vier keuzes in het programma.
- Op Planning-backend 63bec9c3 met functionaliteit b3221f62 en de 91003-wijzigingen doorliep de lokale combinatie 468 unittests, 367 integratietests en 13 statische tests. Alle 848 slaagden, evenals de distributiebouw. Twee oudere revisietests zijn afgestemd op het nieuwe onveranderbare opslagcontract. De gerichte backendtest vergeleek de originele PDF-bytes en controleerde actuele ontvangerstoegang.
- Material heeft de volledige GitHub-controle doorlopen. 273 applicatietests en 12 identity-tests slaagden. Alle 17 QR-codes en alle 17 Code 128-codes zijn bij 180 dpi uit drie A4-pagina's teruggelezen. Voor Code 128 gebruikt de eigen cameraweergave de formaatondersteuning van het apparaat. QR en handmatige invoer blijven beschikbaar.
- De Weld-app doorliep 507 tests, TypeScript, lint en de productiebuild. De marketingwebsite doorliep 40 tests, met één overgeslagen test. De SEO-validatie controleerde 424 canonical routes en 261 indexeerbare pagina’s.
- De schermafbeeldingen en vier PDF’s bevatten demonstratie- of testgegevens. De e-mailafbeeldingen tonen gegenereerde HTML in Chromium. De productiewebsites en openbare inlogingangen zijn afzonderlijk van deze ontwikkelversie bekeken.

## Websites en beheer

| Product | Website | Beheer met de juiste rol |
|---|---|---|
| Planning | [cws-planning.nl](https://www.cws-planning.nl/) | [Bedrijfsbeheer](https://app.cws-planning.com/beheer/) |
| Material | [cws-material.nl](https://www.cws-material.nl/) | [Platformbeheer](https://www.cws-material.nl/app/#platform) |
| WeldInspectPro | [weldinspectpro.com](https://weldinspectpro.com/) | [Klantbeheer](https://app.weldinspectpro.com/superadmin/klanten) |
