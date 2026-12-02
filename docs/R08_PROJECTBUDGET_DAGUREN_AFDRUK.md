# R08 — projectbudget, daguren en afdrukinstellingen

De bediening van capaciteitscellen is in [R09](R09_CAPACITEIT_INLINE.md) aangepast: rechtstreeks in de cel typen, zonder pop-up. De overige bron-, budget- en afdrukafspraken hieronder blijven gelden.

## Betekenis van capaciteit

Deze versie vervangt de betekenis van de hoofdtotalen uit R07. **Beschikbaar** is het urenbudget dat bij Projecten is ingevuld. **Benodigd** is de werkelijk ingeplande hoeveelheid uit Gantt en de gekoppelde planningregels. **Verschil** is Beschikbaar min Benodigd. De vaste totalen gelden voor de hele projectplanning en volgen de gekozen projectstatus en afdeling. De datumkolommen tonen alleen de gekozen periode. Een andere tijdschaal of periode verandert het projectbudget en het totale benodigde aantal uren niet.

Samenvattingen staan boven de projectregels. Iedere project- en afdelingsregel heeft een eigen budget, benodigd totaal en verschil. Een tekort is rood; een resultaat zonder overschrijding is groen. Personeelsuren blijven afzonderlijk beschikbaar onder **Personeelscapaciteit**. Medewerkerscapaciteit wordt niet als projectbudget voorgesteld.

## Daguren wijzigen

Een enkele klik, dubbelklik, Enter of Spatie op een urencel opent **Daguren wijzigen** voor de aangeklikte project-/afdelings- en datumscope. Iedere oorspronkelijke taak of planningregel op die dag heeft een eigen invoer. Nederlandse decimalen en nul zijn toegestaan. Het bewerken van één dag verandert geen andere dagen of projectbudgetten.

Gantt bewaart een dagcorrectie bij de bestaande taak in `dailyHoursOverrides`, met de ISO-datum als sleutel. De automatische of handmatige basis blijft behouden. Gantt-tabel, fase-totalen, labels, afdruk en capaciteit gebruiken de effectieve dagallocatie. Een reeds verplaatste bron verwijst naar de bestaande planningregel; dezelfde uren worden niet opnieuw op de oorspronkelijke dag bewerkt of dubbel geteld. Nul op een verplaatste planningregel brengt de oorspronkelijke uren niet terug.

Voor een lege dag buiten een taakbereik kiest de gebruiker een bestaande taak en bevestigt de uitbreiding van dat bereik in hetzelfde venster. Bestaande dagwaarden blijven intact; nieuwe tussenliggende dagen krijgen nul uur. Expliciete daguren op een niet-werkdag zijn toegestaan en blijven grijs herkenbaar. Automatisch ontstane uren op niet-werkdagen blijven een validatiefout.

Verplaatsen in Gantt neemt dagcorrecties met de taak mee. Inkorten kan positieve dagcorrecties niet stilzwijgend verwijderen. Het bewust wijzigen van het totale aantal taakuren of de urenbron verdeelt het totaal opnieuw; de invoer legt uit dat dit bestaande dagcorrecties vervangt. Het wijzigen van een projectbudget volgt de bestaande automatische Gantt-verdeling, terwijl handmatige taken hun eigen basis behouden.

Grote dagselecties hebben paginering met maximaal honderd zichtbare regels. Zoeken doorzoekt de volledige selectie; conceptinvoer blijft behouden bij zoeken en bladeren. Alle gewijzigde bronnen worden samen gecontroleerd voordat iets wordt opgeslagen. Vergrendelingen, rolgrenzen en tussentijdse wijzigingen worden opnieuw gecontroleerd. Annuleren schrijft niets.

**Beschikbaar** opent **Projectbudget wijzigen**. Iedere invoer hoort bij één oorspronkelijke project-/afdelingsbudgetregel. Bestaande dubbele budgetregels worden niet samengevoegd of willekeurig verdeeld. Een nieuw nulbudget is alleen mogelijk binnen een expliciet gekozen bestaand project en een actieve afdeling.

## Rapportweergave en kalender

Ingevulde datumcellen gebruiken een zachte afdelingskleur. Engineering, Montage en Productie hebben herkenbare standaardkleuren; een ingestelde afdelingskleur blijft leidend. Cellen zonder uren blijven leeg en bewerkbaar. Nieuwe invoer krijgt direct dezelfde kleur. Rode of groene tekst geeft de budgetuitkomst aan.

Niet-werkdagen volgen dezelfde bedrijfskalender als Gantt, inclusief expliciete uitzonderingen en sluitingsdagen. De grijze achtergrond blijft zichtbaar als er toch uren op die dag zijn geboekt. Een week- of maandkolom is alleen geheel grijs wanneer alle inbegrepen dagen niet werkbaar zijn. Dagweergave heeft boven de datums een extra regel met gegroepeerde ISO-weeknummers, inclusief correcte weekjaren rond de jaarwisseling. Scherm en afdruk gebruiken dezelfde regels.

## Actieve afdelingen

Instellingen is de enige afdelingencatalogus. Verwijderde, inactieve of afgeleide oude afdelingen worden niet opnieuw aangeboden door resources, projecturen, Gantt-bronnen of afdrukfilters. Actuele overzichten, zoeken, Planbord en afdrukken tonen historische verwijzingen neutraal als **Zonder afdeling**. Niet-nul historische budgetten en uren blijven in de totalen opgenomen; een nulverwijzing maakt geen spookafdeling aan. De opgeslagen oorspronkelijke verwijzingen en historie blijven behouden.

## Gedeelde afdrukworkflow

De actieve afdrukroutes van Gantt, Capaciteit en de overige elf afdrukbare modules openen hetzelfde venster: instellingen, actueel voorbeeld en **Afdrukken / PDF**. De printer ontvangt exact het bevestigde voorbeeld. Papier en opmaak worden per bedrijf en overzicht onthouden; actuele afdeling, selectie, project, revisie, status en periode worden opnieuw uit de geopende context bepaald.

Beschikbare papierformaten zijn **A4, A3, A2, A1 en A0**. Grotere formaten gebruiken expliciete millimeterafmetingen in de pagina-instelling. Tabelrapporten bieden staand of liggend waar passend. Capaciteit en Gantt zijn liggend. Het voorbeeld schaalt naar de beschikbare schermruimte zonder de fysieke papiermaat te veranderen.

- **Gantt:** altijd precies één pagina, met alle inbegrepen taken en fasecontext. Bereik exact veertien kalenderdagen voor de eerste echte taak en veertien dagen na de laatste echte taak. Afdeling en huidige resource-/zoekfilters kunnen afzonderlijk worden gekozen. De gekozen revisie blijft vaststaan. Logo, onderste kalender, extra lege rij, afhankelijkheden en labels blijven behouden.
- **Capaciteit:** afdeling, projectstatus, huidige of eigen inclusieve periode, dag/week/maand en samenvatting met of zonder projectregels. Het vaste 29-wekenoverzicht blijft beschikbaar en gebruikt altijd weekkolommen. Samenvattingen staan bovenaan. Brede perioden worden per papierformaat over passende kolomdelen verdeeld; projectregels lopen zo nodig door op vervolgbladen met herhaalde kolomkoppen.
- **Overige tabellen:** actuele filters en kolommen, eventueel geselecteerde rijen, passende afdeling- en datumkeuzes. Afdrukken kan alle gefilterde rijen bevatten, ook buiten de zichtbare schermpagina.
- **Afdelingsplanning:** echte maand-, week- of dagcontext, met alle taken op een datum. De schermlimiet van vier compacte maandtaken beperkt de afdruk niet.
- **Mijn werk:** blijft beperkt tot de eigen medewerker. **Rapporten** behouden project-, week- en scenarioscope. **Rollen & rechten** biedt desgewenst rolbeschrijvingen.

Ongeldige datums blokkeren Afdrukken. Nieuwe instellingen vervangen oudere asynchrone previewresultaten. Wisselen van bedrijf of instellingen tijdens het voorbereiden van uitvoer kan geen verouderd document afdrukken. Preview en afdruk wijzigen geen planningsgegevens.

## Verificatie en publicatie

De bestaande volledige releasepoort blijft verplicht, inclusief browser, API en opslag. Aanvullende regressies toetsen de dagwijziging 3,56 naar 10 uur, budgetbehoud, herladen, Gantt-fase-/tabel-/afdruktotalen, nuluren, verplaatste bronnen, expliciete bereikuitbreiding, kalenderuitzonderingen, afdelingskleuren, verwijderde afdelingen, paginering, rollen en de afdrukopties per module.

De fysieke PDF-controle beoordeelt het gekozen papierformaat en het aantal pagina's van dezelfde afdruk-HTML. Publicatie gebruikt een schone, exacte broncommit en de bestaande bewaakte releasepakketten. De werkelijke testuitslagen, deploymentidentiteiten en gegevensvergelijking worden bij de vrijgave afzonderlijk vastgelegd. Er is geen databasemigratie voor deze wijziging.
