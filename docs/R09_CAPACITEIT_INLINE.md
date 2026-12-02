# R09 — capaciteit rechtstreeks in de tabel wijzigen

## Bediening

Een klik, dubbelklik, Enter of Spatie op een datumcel maakt het aantal uren rechtstreeks in die cel bewerkbaar. Er verschijnt geen dialoogvenster. Typ het gewenste aantal uren en bevestig met Enter of Tab. Wegklikken bevestigt geldige invoer; Escape annuleert. Nederlandse decimalen zijn toegestaan. Nul maakt de datumcel weer leeg.

De datumcel stelt altijd het totaal voor van de betreffende project-/afdelingsregel en periode. In de dagweergave wijzigt alleen die dag. In de week-, maand- en jaarweergave worden de uren binnen de aangeklikte periode naar verhouding verdeeld over de bestaande bewerkbare daguren. De afronding sluit exact op het ingevoerde totaal aan. Bestaande nuluren krijgen geen uren zolang er gevulde bronnen zijn; uren buiten de celperiode blijven behouden.

Bij het openen van een andere module wordt een geldige invoer eerst verwerkt. Een ongeldige of conflicterende invoer blijft in de tabel staan; pas de invoer aan of annuleer met Escape voordat u verdergaat. Hiervoor verschijnt geen extra pop-up.

Vergrendelde of voor de huidige rol alleen leesbare uren blijven staan. Een ingevoerd totaal kan niet lager zijn dan die onveranderbare uren. Onbekende, ongeldige of intussen gewijzigde bronnen worden niet stilzwijgend overschreven: de melding en invoer blijven bij de cel zichtbaar.

Bij meerdere mogelijke taken zonder bestaande uren kiest de gebruiker de taak in de tabel. Voor uitbreiding buiten het bestaande taakbereik staat de bevestiging ook in de tabel. Er wordt geen willekeurige taak gekozen of nieuwe schaduwplanning aangemaakt. Nieuwe tussenliggende dagen krijgen nul; bestaande dagen houden hun uren.

## Projectbudget en benodigde uren

**Beschikbaar** blijft het projectbudget uit Projecten. Bij één concrete budgetbron is dit bedrag rechtstreeks te wijzigen. Bij meerdere oorspronkelijke budgetregels wordt de bedoelde project-/afdelingsbron in de tabel gekozen. Afzonderlijke budgetregels worden niet zonder keuze samengevoegd of herverdeeld.

**Benodigd** blijft het effectieve totaal van de volledige projectplanning. Dezelfde berekening wordt gebruikt door Gantt, Capaciteit en de afdruk. **Verschil** blijft een berekende uitkomst: beschikbaar min benodigd. Het verschil is geen afzonderlijke invoer.

De knop **Uren wijzigen** en de bijbehorende uitgebreide acties blijven beschikbaar voor het tegelijk bewerken van meerdere afzonderlijke dagregels. De dagelijkse invoer via de matrix vereist dat venster niet.

## Afdelingskleuren

Gevulde datumcellen in samengevouwen projectregels gebruiken nu ook de afdelingskleur. Bij een gekozen afdeling is dat dezelfde kleur als de onderliggende afdelingsregel. Zonder afdelingsfilter bepaalt de werkelijke inhoud van de cel de kleur; een cel met meerdere afdelingen laat de verschillende afdelingen herkenbaar zien. Er wordt geen willekeurige afdeling toegewezen.

Lege en nulcellen blijven zonder afdelingsvulling. Niet-werkbare perioden blijven grijs volgens de bedrijfskalender. Rode of groene urentekst blijft het budgetresultaat aangeven. De samenvattingen bovenaan en gegroepeerde weeknummers blijven behouden.

## Breedte van Project / afdeling

De eerste kolom volgt de werkelijke benodigde tekstbreedte van de getoonde project- en afdelingsnamen, inclusief projectnummer, inspringing, selectievakje en bedieningsknoppen. De langste regel bepaalt de kolombreedte. Namen worden niet afgekapt en de kolom krijgt geen extra opvulbreedte.

Filteren, uitklappen en een gewijzigde weergave berekenen de breedte opnieuw. Op een smaller scherm blijft de volledige tekst behouden en kan horizontaal worden geschoven. Als de vaste kolommen geen ruimte meer voor de tijdkolommen overlaten, wordt hun vaste positie losgelaten zodat alle datumvelden bereikbaar blijven.

## Vaste afdrukregelhoogte en Gantt-knoppen

De Gantt-afdruk gebruikt een standaard regelhoogte van 8 mm op A4, A3, A2, A1 en A0. De regels worden nooit uitgerekt om de pagina te vullen. De onderste kalender en legenda sluiten direct op de tabel aan; bij een klein project blijft de overige ruimte op het papier leeg.

De eerdere afspraak van precies één pagina blijft gelden. Alleen wanneer het aantal regels bij de gekozen papiermaat niet binnen die pagina past, worden de regels zoveel als nodig verkleind. Een groter papierformaat geeft dan meer ruimte, zonder kleine planningen uit te rekken. Het tijdbereik blijft precies 14 kalenderdagen vóór de eerste en na de laatste inbegrepen taak.

Capaciteitsrapporten en de overige tabelafdrukken gebruiken al de inhoudshoogte van hun regels. Zij rekken de tabel niet verticaal op naar de paginahoogte.

De knoppen **+ Fase** en **+ Taak** hebben dezelfde blauwe primaire knopstijl als **Genereer fasen**, **Print** en **Revisie opslaan**.

## Bron en verificatie

De wijziging gebruikt de bestaande gedeelde dagcorrecties en budgetbronnen. Er is geen databasemigratie. Rollen, vergrendelingen, bronvergelijking bij gelijktijdige wijzigingen en de centrale opslagbevestiging blijven van toepassing.

De browser en server bewaren het tijdstip van hetzelfde bedrijfslogo voortaan onder dezelfde veldnaam. De oudere naam wordt bij het lezen herkend. Alleen die twee tijdstempelvelden zijn uitgezonderd van de zakelijke gegevensvergelijking; een werkelijk gewijzigd logobeeld, naam, type of bestandsgrootte blijft een verschil. Zo veroorzaakt opnieuw openen van een bevestigde urenwijziging geen onterechte conflictmelding door logo-metadata. Bij een samenvoeging blijft het tijdstip bij het gekozen logobeeld horen.

Voor publicatie geldt de volledige bestaande releasepoort op de definitieve commit. De aanvullende browserproeven omvatten directe invoer en annuleren, Nederlandse decimalen, dag- en periodetotalen, nuluren, afdelingskleuren, rolgrenzen, vergrendelingen, gelijktijdige wijzigingen en herladen vanuit de server. Werkelijke testuitslagen, visuele controle en productiegegevensvergelijking worden afzonderlijk bij de vrijgave vastgelegd.
