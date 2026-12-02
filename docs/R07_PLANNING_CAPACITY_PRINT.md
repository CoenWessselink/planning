# R07 — projecten, capaciteit en afdrukken

Dit document beschrijft de eerdere R07-versie. De actuele betekenis van Beschikbaar/Benodigd, dagurenbewerking en uitgebreide afdrukkeuzes staan in [R08](R08_PROJECTBUDGET_DAGUREN_AFDRUK.md).

## Gedrag

De bestaande negentien modules blijven behouden. R07 werkt de dagelijkse planningshandelingen uit: primaire Ganttacties, bewerkbare capaciteit en één afdrukdialoog met voorbeeld.

Projectstatus volgt de opgeslagen planning. Een oud opgeslagen model met een tijdelijke previewvlag wordt alleen als ingepland herkend als het een fase en een werkelijk aanwezige taak met een geldige, expliciet opgeslagen datumrange bevat. Expliciete Ganttopslag verwijdert de tijdelijke vlag op de opgeslagen kopie. Alleen een project openen of een sjabloonvoorbeeld bekijken slaat geen planning op. De Gantt maakt een onopgeslagen voorbeeld zichtbaar herkenbaar. Handmatig Gereed blijft Gereed.

## Capaciteit

Alle totale en afdelingssamenvattingen staan boven de projectdetails. De vaste kolommen tonen Beschikbaar, Ingepland en Verschil voor de gekozen periode. Verschil is beschikbaar minus ingepland: tekort rood, over groen en nul neutraal. Een project krijgt geen fictief aandeel in afdelingsbeschikbaarheid.

Een klik op een beschikbaarheids- of ingepland-urenveld opent direct de bijbehorende urenbewerking voor het gekozen project, de afdeling en de aangeklikte periode. Dezelfde handeling is met Enter of Spatie bereikbaar; dubbelklikken mag geen tweede venster of onbedoelde actie veroorzaken. Uren wijzigen blijft beschikbaar voor het volledige overzicht. Een taakwaarde geldt voor de volledige taak; de editor toont daarnaast de uren binnen de huidige selectie. Wijzigingen worden op de oorspronkelijke bron opgeslagen. Beschikbaarheid kan per dag als afdelingsoverride worden aangepast. Berekende verschillen blijven automatisch berekend. Nul, Nederlandse decimalen, annuleren, vergrendelde bronnen en tussentijdse wijzigingen zijn expliciet afgehandeld. De bestaande afdelingsplannerrechten blijven ongewijzigd.

Dag, week, maand en jaar blijven beschikbaar. Kolombreedte schaalt de matrix zonder de berekening te wijzigen. Het gedeelde model ondersteunt ook een exact inclusief datumbereik. Volledige periode-totalen worden vóór het afronden van de afzonderlijke periodecellen uit de bronuren berekend, zodat afdrukschaalwisselingen dezelfde dagen en totalen behouden.

## Afdrukworkflow

Print opent instellingen met een voorbeeld en daarna Afdrukken / PDF. Laatste papier- en indelingskeuzes worden per bedrijf en overzicht onthouden. Filters en actuele periodes blijven afkomstig van het geopende overzicht. Afdrukken en preview wijzigen geen planninggegevens.

- Capaciteit kiest standaard de huidige periode en filters. Het bestaande 29-wekenrapport blijft beschikbaar. A3 en A4 zijn liggend; brede perioden worden over herhaalde kolomdelen verdeeld. Samenvattingen staan boven projectdetails. Projectbudget blijft afzonderlijk als Begroot benoemd.
- Gantt past altijd volledig op één pagina, voor de huidige afdelings-/resourcefilters of de hele projectplanning en voor de gekozen live versie of revisie. Het bereik begint exact veertien kalenderdagen vóór de eerste taak en eindigt veertien kalenderdagen na de laatste taak. Papier A4 tot A0 en dag/week/maand blijven instelbaar. De inhoud wordt passend geschaald zonder taakregels of datums weg te laten; er komen geen vervolgbladen of losse bijlagen. Onder de laatste taak blijft één extra lege rij staan en de kalender wordt onderaan herhaald. Eerder opgeslagen voorkeuren voor meerdere pagina’s kunnen de éénpagina-afdruk niet veranderen.
- Overige tabellen, afdelingsplanning en Mijn werk gebruiken dezelfde dialoog met papierformaat en richting, inclusief herhaalde kolomkoppen en behoud van kalender- en filterscope.

Printvoorbeelden worden aan het gekozen bedrijf en aan de gekozen project-/revisiesnapshot gebonden. Het voorbeeld wordt op de echte papierbreedte opgebouwd en vervolgens passend getoond; de originele HTML gaat ongewijzigd naar de printer of PDF. Late previewresultaten en bedrijfs- of instellingenwissels tijdens uitvoervoorbereiding kunnen geen verouderde afdruk bevestigen.

## Verificatie en release

De bestaande volledige releasegate blijft verplicht. De nieuwe regressies staan in `capacity-r07.test.mjs`, `capacity-print-r07.test.mjs`, `print-workflow-r07.test.mjs`, `capacity-r07.spec.mjs`, `printing-r07.spec.mjs` en de bestaande statussets. Ze toetsen onder meer bronopslag en herladen, dezelfde totalen voor scherm en afdruk, nuluren, stale edits, scope/rechten, revisies, paginering en asynchrone previewgrenzen.

Een geslaagde bron- of rendertest is geen bewijs van een live release. Publicatie en de actuele productiecontrole worden afzonderlijk vastgelegd bij de definitieve releasecommit. Er is voor deze wijziging geen databasemigratie nodig.
