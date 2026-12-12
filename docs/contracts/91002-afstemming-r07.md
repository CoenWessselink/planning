# 91002 • Eindcontrole functionaliteit • 12 december 2026

**Ontwikkelversie R07** voor de gezamenlijke testbranch. Dit overzicht werkt de bevindingen van [R05](../evidence/91002-r05/README.md) en [R06](91002-afstemming-r06.md) bij. De laatste kolom beschrijft de grenzen van de proef. Een productiebesluit en een gebruikersscore zijn afzonderlijke beslissingen.

## Uitslag van de eindcontrole

**De volledige browserreeks is opnieuw uitgevoerd na de laatste samenvoeging. Alle 617 proeven zijn geslaagd** op [Planning d8401ba8](https://github.com/CoenWessselink/planning/commit/d8401ba85372c491744eef6bdc11b0fc2a330999). De vijf browsergroepen telden 146, 102, 123, 123 en 120 tests. De overige drie proeven controleerden de navigatie in het afzonderlijke routerprofiel. Geen automatische herhalingen. De opbouw van de distributiemap was afgerond vóór de browserproeven begonnen.

| Controle op de definitieve combinatie | Geslaagd |
|---|---:|
| Unittests Planning | 538 van 538 |
| Integratietests Planning, inclusief twee upgrades van bestaande databases | 443 van 443 |
| Statische tests Planning | 13 van 13 |
| Browserproeven Planning | 617 van 617 |
| Geselecteerde Node-tests Material op ac8f027a | 145 van 145 |
| Afzonderlijke API-proeven voor lasinspecties op ca3a8ab2 | 3 van 3 |

De 34 gewijzigde bestanden van de gezamenlijke Planning-commit zijn na het plaatsen teruggelezen. De code komt overeen met de geteste versie. Deze laatste wijziging betreft uitsluitend dit verslag.

De uitkomst is technisch getoetst op de ontwikkelversies. De grenzen per planbord, de externe praktijkproef en het ontbreken van een productie-uitrol staan hieronder apart benoemd.

## De vijftien onderdelen

| Onderdeel | Wat werkt en is gecontroleerd | Grens van de controle |
|---|---|---|
| 1. Basis en afstemming | Afzonderlijke werkbranches, back-ups vóór wijzigingen en een vergelijking met de gewijzigde bestanden van 91001 en 91003. | Geen publicatie op main of wijziging in een klantomgeving. |
| 2. Gantt | Taken samen selecteren en verschuiven, afhankelijkheden, undo en redo. De browserproef omvat 100, 300 en 1.000 taken. De taalverwerking herhaalt geen documentbrede bewerking voor elke rij meer. | Synthetische projecten op Windows. De duur van openen is een lokale meting. |
| 3. Capaciteit | Alleen Ingepland telt in de actuele bezetting. Afzonderlijke prognose, daguren, vier schalen en afdrukken. De jaarproef vergelijkt totalen over 366 dagen voor 36 medewerkers, met sluiting, extra zaterdag, inactieve medewerkers en gesplitste inzet. | Geen nacalculatie op de eigen loon- en urenadministratie. |
| 4. Projectcockpit | Documenten, revisies en inspecties blijven aan hetzelfde project gekoppeld. De lasinspectie kan een gecontroleerde status teruggeven bij handmatige terugkeer of eenmalig na opslaan. | De status is een advies. Het oorspronkelijke planningsvenster moet openblijven in hetzelfde browserprofiel. Geen vrijgave door een statusbericht. |
| 5. Dagplanning | Per dag en ploeg boeken, verplaatsen, splitsen, herhalen en werkelijke uren bewaren. In de klassieke week kopieert de planner de zichtbare bewerkbare boekingen via een controlevenster. | Kopieën krijgen nieuwe sleutels en starten als concept. Gewerkte uren en vrijgaven worden niet overgenomen. |
| 6. Planborden | Tijdlijn, lijst, klassieke week en kalender. Onderlijsten Mensen, Middelen, Machines en Projecten. Persoonlijke kaartgrootte, ondertitel, kleuraccent en tijdlijnzoom. Vrije borden met groepering, berekeningen, koppelingen en vervolgblad. | Maximaal 5.000 regels en 256 kolommen per vrij bord, met een afzonderlijke grens van ongeveer 512 kB per opslag. Een vervolgblad is een nieuw bord met eigen rechten. |
| 7. Bediening | Rechtsklik, toetsenbord, blokselectie, vullen, plakken en verplaatsen van zichtbare cellen. Uitgefilterde regels blijven intact. Ctrl+D dupliceert bij één actieve cel de regel en vult bij een geselecteerd bereik omlaag. Per pagina worden maximaal 250 regels getoond. | Beveiligde en deels samengevoegde bereiken blokkeren onveilige bewerkingen. Geen volledige Excel-compatibiliteit. |
| 8. Personeel | Functie, competenties, voorkeur, inhuur en reis- en omsteltijd. Planner dient in, een andere bevoegde beheerder beoordeelt. Historie per boeking. Gewijzigde inzet maakt de eerdere beslissing ongeldig. | Goedkeuring maakt geen boeking, externe aanvraag of arbeidsovereenkomst. |
| 9. Material | Voorraad, partijen, uitgifte, retour, inhuur- en transportvoorstellen, leveranciersfilter en bevestigde telcorrectie met reden. Kalibratie vereist bewijs en een volgende datum. | Lokale magazijnproeven. De gebruiker beoordeelt het middel na onderhoud. Geen fysieke telling of bestelling bij leveranciers. |
| 10. Uitvoeringscontrole | Criteria kopiëren binnen het project, kritieke tekorten, certificaatdatum en herbeoordeling. Onbevestigde eisen blijven open. | Geen externe verklaring van een keuringsinstantie. |
| 11. Rechten en delen | Project- en afdelingsrechten, delen met gasten, intrekken, alleen-lezen en bedrijfswissels. Onderscheid tussen een heel bord en de zichtbaar geselecteerde gegevens. | Controleer de publicatiekeuze. Bij de keuze voor een volledig bord blijven ook uitgefilterde regels onderdeel van de publicatie. |
| 12. Revisies | Vergelijken van opgeslagen Gantt- en bordrevisies, groepen en unieke ontvangers, oorspronkelijke PDF en ontvangstbevestiging. De vergelijking controleert selecties op hun opgeslagen controlesom en gebruikt alleen de gepubliceerde cellen. | De vergelijking gebruikt gegevens van maximaal 250 recent opgehaalde Gantt-revisies. De oorspronkelijke PDF blijft apart beschikbaar. Een providerbevestiging bewijst geen ontvangst in de inbox. |
| 13. Sjablonen | 53 sjablonen in 12 sectoren via de editor gegenereerd, opgeslagen en herladen met controle van onderlinge afhankelijkheden. | De proef gebruikt voorbeeldprojecten. |
| 14. Instellingen en zoeken | Persoonlijke indeling van Gantt en capaciteit per bedrijf en gebruiker, herstellen in een andere sessie en de gemeenschappelijke projectzoeker. | De gebruikersproef met eigen profielen blijft afzonderlijk. |
| 15. Controle | Testresultaten, bronversies en bekende beperkingen hieronder. | Geen beoordelingscijfer zonder een gebruikerstest met vastgelegde criteria. |

## Gezamenlijke versie

Planning vertrekt vanaf 77b77d18 op de werkbranch en **20d4460f** op de gezamenlijke branch. De integratie combineert de broncontrole, selectie- en deelrechten van 91001 met de leesmodus, mobiele aanpassingen, inspectieterugmelding en servicemail van 91003. De gelijktijdige wijzigingen in de bedrijfskeuze voor tests zijn maar één keer aangebracht. De extra vergelijkings- en publicatietests gebruiken de gezamenlijke API.

Pas de migraties in volgorde toe op de doelomgeving. Op de gezamenlijke branch is 0035_service_mail.sql van 91003 behouden en maakt **0036_staff_requests.sql** de beslisgeschiedenis voor personeelsaanvragen aan. Voor afgeschermde selecties is ook 0037_planboard_selection.sql van belang. De tests voeren de migraties uitsluitend uit in tijdelijke databases.

- [Material met delen, voorraad en kalibratie](https://github.com/CoenWessselink/cws-materiaal/tree/ac8f027a43730e1f591d3e90c4a5281ffad2135f) en de [instructie voor voorraadcorrectie](https://github.com/CoenWessselink/cws-materiaal/blob/308c25673ae1a684e6090737a6271744c51199a4/docs/evidence/91002-r07-material/README.md).
- [WeldInspectPro en de terugmelding](https://github.com/CoenWessselink/nen-1090-app/blob/a857ba3f73cd8b6783abcb945f77eb84c6e9bbb3/docs/contracts/91002-inspectiestatus-r07.md). De inspectie-API blijft leidend. De verbinding vervalt na 15 minuten.

## Uitvoering van de controles

De gezamenlijke commit bevat [91002-werkversie e7204b89](https://github.com/CoenWessselink/planning/commit/e7204b89f2ab2885581908c2a0ea27a7e9576998) als tweede bron. De versie voor Planning bevat de weergave van 91003 en de controles van 91001. In het vrije bord kun je afzonderlijke cellen als publicatie kiezen. Een vergelijking van twee van zulke publicaties toont alleen de gekozen cellen. De proef met twee niet-aangrenzende cellen controleert dat de andere cellen en een latere wijziging buiten de vergelijking blijven.

1. Bouw de testomgeving met de bestaande Node 24-scripts voor syntaxis, beveiliging, build en dist-verificatie. Voer de unit-, integratie- en statische tests uit.
2. Start de lokale Playwright-proeven met een afzonderlijke tijdelijke database per groep. De vijf groepen draaien op elk een eigen poort met profiel qa- gevolgd door het poortnummer. De drie routerproeven gebruiken het e2e-profiel. Chrome draait met één worker per groep en zonder automatische herhaling.
3. Controleer het beheer vanuit Planning met tests/release/cross-product/material-access.mjs en de vrijgave met tests/release/cross-product/release-evidence.mjs. De lokale ketenproef maakt en verwijdert uitsluitend fictieve gegevens.
4. Open in WeldInspectPro de inspectie vanuit de dagplanning. De terugkeerproef met de [aangescherpte toestemmingscontrole](https://github.com/CoenWessselink/nen-1090-app/commit/3ea5fa3478b395f8fecbcbf51ab523f124721e0c) bindt de keuze aan de geopende link, het project, de gekozen las en de voltooide opslag.

## Eerdere controles en meetresultaten

**Planning** slaagde bij de volledige proef op 9cba5bd8 met de R07-wijzigingen voor 538 unittests, 441 integratietests en 13 statische tests. De syntaxiscontrole, de beveiligingscontrole van 209 programmabestanden en de controle van de 410 bestanden in de build slaagden. Ook de beheerproef met de Material-API en de gerichte 53 browserproeven voor bronkeuze, vrijgave, dagplanning en personeel slaagden. De gerichte proeven overlappen met de volledige browserreeks.

De brede reeks op 9cba5bd8 met R07 slaagde voor **615 van 615 browserproeven** in Chrome op Windows. De vijf groepen telden 146, 101, 123, 120 en 122 tests. Daarnaast slaagden de drie routerproeven. De proeven voor de vier onderlijsten en de afdruk met lange taaknamen gebruiken de oorspronkelijke grenswaarden.

Daarna is 20d4460f verwerkt met de aanpassingen voor ploegen slepen, CSV, datuminvoer, navigatie en het bijwerken van oudere databases. Op deze combinatie slaagden **538 unittests, 443 integratietests en 13 statische tests**. De twee nieuwe migratieproeven behouden de bestaande gegevens van de oude hoofdversie en R06, zonder opnieuw meldingen te versturen. De syntaxis-, beveiligings- en buildcontrole zijn herhaald. De 29 gewijzigde programma-, migratie- en testbestanden voor Planning zijn met SHA-256 vergeleken met de geteste exemplaren.

De gerichte browsercontrole op deze laatste combinatie omvat 72 verschillende tests. Twee eerste pogingen kregen tijdelijk HTTP 404 bij het laden van de scripts terwijl een gelijktijdige integratietest dezelfde buildmap opnieuw opbouwde. De herhaling na afloop van die build slaagde zonder gewijzigde wachttijd. Gebruik bij gelijktijdige proeven afzonderlijke buildmappen. De uitslag van de brede reeks hierboven is gekoppeld aan de versie waarop zij is uitgevoerd.

Dezelfde lokale proef met 1.000 taken en 999 relaties in Chrome op Windows duurde 34,730 seconden vóór de wijziging en 3,449 seconden erna. Gemeten vanaf het openen tot het tonen van de relaties, geladen lettertypen en twee getekende frames. Dit zijn twee vergelijkingsmetingen op dezelfde synthetische gegevens. Bij verslepen bleef de 95e percentielwaarde voor een frame in de gerichte nameting op 31,8 milliseconden. Het is geen garantie voor ieder apparaat.

**Material** slaagde op ac8f027a voor 145 geselecteerde Node-tests. Chrome doorliep in NL, EN en DE de voorraad- en kalibratieproef en de bewerkingen in een gefilterd bord. De gastproef met een bevroren versie, afscherming en intrekking slaagde in Chromium en WebKit.

**WeldInspectPro** slaagde voor de TypeScript-controle van de inspectie en haar imports. De lokale browserproef gebruikte de React-component, de Planning-dialoog en de API-client met gesimuleerde antwoorden. Gecontroleerd zijn vijf uitkomsten, optionele automatische terugkeer na opslaan, een andere revisie, een lopende wijziging, onvoldoende rechten, een andere las, een ander bedrijf en een onbekende herkomst.

**Ketenproef met drie producten** op tijdelijke lokale gegevens. Planning gebruikte de Material-handlers op ac8f027a en de FastAPI-route van [WeldInspectPro ca3a8ab2](https://github.com/CoenWessselink/NEN10900-api/tree/ca3a8ab2f1312755605565b06a6b12f06ace7f33). De proef in tests/release/cross-product/release-evidence.mjs met --with-weld bevestigde dat een aangevraagde of ingetrokken reservering de vervolgstap blokkeert, dat een gewijzigde versie opnieuw moet worden gelezen en dat een geblokkeerde inspectie vrijgave verhindert. Een conforme inspectierevisie is bij expliciete vrijgave opnieuw gecontroleerd. De drie afzonderlijke controles van de inspectie-API slaagden. Er is geen dubbele reservering of voorraadboeking gemaakt. Zie [broncontrole bij vrijgave](91001-release-evidence.md).

## Afbakening voor de praktijkproef

De code is getest met lokale gebruikers en diensten. De proef leverde geen mail af in een extern postvak. Er zijn geen klantgegevens, externe inkoopopdrachten, fysieke tellingen, betalingen of productieomgevingen gewijzigd. Voor een praktijkbeoordeling blijven de eigen bedrijfsagenda, een werkelijke ontvangstbevestiging en een proef met magazijnmedewerkers nodig. De bovengrens per bord blijft gelden. Een vervolgblad breidt de planning uit over verschillende borden.

## Schermvoorbeelden met fictieve gegevens

[Personeelsaanvragen](../evidence/91002-r07/staff-review.png) · [Bladeren door het vrije bord](../evidence/91002-r07/bladeren.png) · [Gantt-vergelijking](../evidence/91002-r07/gantt.png) · [Bordvergelijking](../evidence/91002-r07/compare.png)

De voorbeelden tonen de afzonderlijke functieproeven vóór de laatste samenvoeging van de vormgeving.
