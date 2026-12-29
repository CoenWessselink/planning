/* Authored smart-import UI only. Source data, names and custom fields remain unchanged. */
(() => {
  "use strict";
  window.CWSLocale?.register({
  "Controleer de kolomkoppeling. Kies een geldig veld en koppel alleen een urenlijst aan uren.": {
    "en": "Check the column mapping. Select a valid field and only map hours to an hours field.",
    "de": "Prüfen Sie die Spaltenzuordnung. Wählen Sie ein gültiges Feld und ordnen Sie einem Stundenfeld nur Stunden zu."
  },
  "Hele afbeelding lezen, inclusief de tijdlijn": {
    "en": "Read the whole image, including the timeline",
    "de": "Gesamtes Bild einschließlich Zeitachse lesen"
  },
  "Alleen de tabel links van de tijdlijn is gelezen. Controleer de koprij en elke taak. Koppel datums en uren alleen als ze duidelijk in de tabel staan.": {
    "en": "Only the table to the left of the timeline was read. Check the header row and every task. Only map dates and hours that are clear in the table.",
    "de": "Nur die Tabelle links von der Zeitachse wurde gelesen. Prüfen Sie die Kopfzeile und jede Aufgabe. Ordnen Sie nur eindeutig erkennbare Datums- und Stundenangaben zu."
  },
  "Geen betrouwbare taakkolom gevonden. Kies de koprij en koppel de taak handmatig of probeer een scherpere uitsnede.": {
    "en": "No reliable task column found. Select the header row and map the task manually or try a sharper crop.",
    "de": "Keine zuverlässige Aufgabenspalte gefunden. Wählen Sie die Kopfzeile und ordnen Sie die Aufgabe manuell zu oder versuchen Sie einen schärferen Ausschnitt."
  },
  "Deze bronrij bevat waarden buiten de gekoppelde kolommen. Vul de ontbrekende kolomkoppen in de bron aan of selecteer een passend bronbereik.": {
    "en": "This source row has values outside the mapped columns. Add the missing column headings in the source or select the appropriate source range.",
    "de": "Diese Quellzeile enthält Werte außerhalb der zugeordneten Spalten. Ergänzen Sie die fehlenden Spaltenüberschriften in der Quelle oder wählen Sie den passenden Quellbereich."
  },
  "Meer waarden dan kolommen. Zet getallen met een komma tussen aanhalingstekens of gebruik een puntkomma als scheidingsteken.": {
    "en": "More values than columns. Quote numbers that contain a comma or use semicolons as delimiters.",
    "de": "Mehr Werte als Spalten. Setzen Sie Zahlen mit Komma in Anführungszeichen oder trennen Sie die Spalten mit Semikolon."
  },
  "Dit aantal uren heeft twee mogelijke betekenissen. Kies de juiste waarde.": {
    "en": "This number of hours has two possible meanings. Choose the correct value.",
    "de": "Diese Stundenangabe ist mehrdeutig. Wählen Sie den richtigen Wert."
  },
  "Kies het aantal uren": {
    "en": "Choose the number of hours",
    "de": "Stundenzahl auswählen"
  },
  "Decimaal getal": {
    "en": "Decimal number",
    "de": "Dezimalzahl"
  },
  "Duizendtallen": {
    "en": "Thousands",
    "de": "Tausender"
  },
  "Controleer de uren op deze rij. Gebruik een getal in Excel of kies de juiste waarde in Slim importeren.": {
    "en": "Check the hours on this row. Use a numeric cell in Excel or choose the correct value in Smart import.",
    "de": "Prüfen Sie die Stunden in dieser Zeile. Verwenden Sie in Excel eine Zahl oder wählen Sie den richtigen Wert im intelligenten Import."
  },
"Ploeg / team": {
    "en": "Crew / team",
    "de": "Kolonne / Team"
  },
  "Medewerkers": {
    "en": "Employees",
    "de": "Mitarbeiter"
  },
  "Koppel de ploeg aan één bestaande ploeg uit dit bedrijf.": {
    "en": "Match the crew to an existing team in this company.",
    "de": "Ordnen Sie die Kolonne einem vorhandenen Team dieser Firma zu."
  },
  "Meerdere ploegen hebben deze naam. Vul de unieke ploeg-ID in.": {
    "en": "More than one team has this name. Enter the unique team ID.",
    "de": "Mehrere Teams haben diesen Namen. Geben Sie die eindeutige Team-ID ein."
  },
  "Controleer de ploeg. De ploeg, een medewerker of een middel is niet beschikbaar.": {
    "en": "Check the crew. The team, an employee or an item of equipment is unavailable.",
    "de": "Prüfen Sie die Kolonne. Das Team, ein Mitarbeiter oder ein Betriebsmittel ist nicht verfügbar."
  },
  "De aantallen voor hetzelfde middel verschillen. Controleer de gekozen ploegen en middelen.": {
    "en": "Quantities for the same equipment differ. Check the selected teams and equipment.",
    "de": "Die Mengen für dasselbe Betriebsmittel weichen ab. Prüfen Sie die gewählten Teams und Betriebsmittel."
  },
  "Koppel elke naam aan één actieve medewerker of één actief middel.": {
    "en": "Match each name to one active employee or item of equipment.",
    "de": "Ordnen Sie jeden Namen einem aktiven Mitarbeiter oder Betriebsmittel zu."
  },
"Controleer of Werk het projectnummer is.":{"en": "Confirm whether Werk contains the project number.", "de": "Bestätigen Sie, ob Werk die Projektnummer enthält."},
"Kies de dag die de week van gereedmelding bedoelt.":{"en": "Choose the day represented by the completion week.", "de": "Wählen Sie den Tag der angegebenen Fertigstellungswoche."},
"Controleer de afdelingsnaam, uren en bestaande verdeling of zet splitsen uit.":{"en": "Check the department name, hours and existing allocation or turn off splitting.", "de": "Prüfen Sie Abteilung, Stunden und bestehende Verteilung oder deaktivieren Sie die Aufteilung."},
"Werk bevat de projectnummers":{"en": "Werk contains the project numbers", "de": "Werk enthält die Projektnummern"},
"Welke dag bedoelt de bron met de week van gereedmelding?":{"en": "Which day does the source mean by completion week?", "de": "Welcher Tag ist mit der Fertigstellungswoche gemeint?"},
"Kies een weekdag":{"en": "Choose a weekday", "de": "Wochentag auswählen"},
"Bestaande datums ook vervangen door de gekozen weekdag":{"en": "Also replace existing dates with the selected weekday", "de": "Vorhandene Daten ebenfalls durch den gewählten Wochentag ersetzen"},
"Splits de omschrijving bij · en wijs de uren toe aan de genoemde bestaande afdeling":{"en": "Split the description at · and assign the hours to the named existing department", "de": "Beschreibung bei · teilen und die Stunden der genannten vorhandenen Abteilung zuweisen"},
"Voorstellen controleren":{"en": "Review suggestions", "de": "Vorschläge prüfen"},

"Een gekoppeld veld past niet bij dit importdoel. Kies een ander doel, Eigen veld of Overslaan.":{"en": "A mapped field is not supported by this import destination. Choose another destination, a custom field or Skip.", "de": "Ein zugeordnetes Feld wird von diesem Importziel nicht unterstützt. Wählen Sie ein anderes Ziel, ein eigenes Feld oder Überspringen."},
"Deze wijziging zou gereed werk heropenen. Bevestig dit bewust of sla status en voortgang over.":{"en": "This change would reopen completed work. Confirm this explicitly or skip status and progress.", "de": "Diese Änderung würde abgeschlossene Arbeit wieder öffnen. Bestätigen Sie dies bewusst oder überspringen Sie Status und Fortschritt."},
"Een mijlpaal kan geen positieve werkuren bevatten. Splits het werk of corrigeer de bron.":{"en": "A milestone cannot contain positive work hours. Split the work or correct the source.", "de": "Ein Meilenstein kann keine positiven Arbeitsstunden enthalten. Teilen Sie die Arbeit auf oder korrigieren Sie die Quelle."},
"Gereed werk bewust heropenen wanneer status of voortgang dat vraagt":{"en": "Explicitly reopen completed work when required by status or progress", "de": "Abgeschlossene Arbeit bewusst wieder öffnen, wenn Status oder Fortschritt dies erfordern"},
"Eigen velden":{"en": "Custom fields", "de": "Eigene Felder"},

"Project / subproject / fase / taak":{"en": "Project / subproject / phase / task", "de": "Projekt / Teilprojekt / Phase / Aufgabe"},
"Hiërarchiecode":{"en": "Hierarchy code", "de": "Hierarchiecode"},
"Bovenliggend project":{"en": "Parent project", "de": "Übergeordnetes Projekt"},
"Projecten met onderliggende onderdelen":{"en": "Projects with subordinate items", "de": "Projekte mit untergeordneten Elementen"},
"Projecthiërarchie controleren":{"en": "Review project hierarchy", "de": "Projekthierarchie prüfen"},
"Een subproject wordt een echt project met een eigen identiteit. Controleer de bovenliggende koppeling; fasen groeperen alleen taken. Er worden geen capaciteitsboekingen aangemaakt.":{"en": "A subproject becomes an actual project with its own identity. Review its parent link; phases only group tasks. No capacity bookings are created.", "de": "Ein Teilprojekt wird zu einem tatsächlichen Projekt mit eigener Identität. Prüfen Sie die übergeordnete Zuordnung; Phasen gruppieren nur Aufgaben. Es werden keine Kapazitätsbuchungen erstellt."},
"Projecten, subprojecten en hun bovenliggende koppelingen bewust aanmaken of bijwerken":{"en": "Explicitly create or update projects, subprojects and their parent links", "de": "Projekte, Teilprojekte und übergeordnete Zuordnungen bewusst erstellen oder aktualisieren"},
"Onderdeeltype":{"en": "Item type", "de": "Elementtyp"},
"Kies een type":{"en": "Choose a type", "de": "Typ wählen"},
"Subproject":{"en": "Child project", "de": "Teilprojekt"},
"Kies voor iedere regel Project, Subproject, Fase of Taak.":{"en": "Choose Project, Subproject, Phase or Task for every row.", "de": "Wählen Sie für jede Zeile Projekt, Teilprojekt, Phase oder Aufgabe."},
"Bevestig het aanmaken en koppelen van echte projecten en subprojecten.":{"en": "Confirm creating and linking actual projects and subprojects.", "de": "Bestätigen Sie das Erstellen und Verknüpfen tatsächlicher Projekte und Teilprojekte."},
"Koppel het subproject aan precies één bestaand of eerder gekozen hoofdproject.":{"en": "Link the subproject to exactly one existing or previously selected parent project.", "de": "Ordnen Sie das Teilprojekt genau einem vorhandenen oder zuvor gewählten übergeordneten Projekt zu."},
"Een faseregel is een groepering. Koppel uren en datums aan de onderliggende taken.":{"en": "A phase row is a grouping. Link hours and dates to its underlying tasks.", "de": "Eine Phasenzeile ist eine Gruppierung. Ordnen Sie Stunden und Termine den untergeordneten Aufgaben zu."},
"De bovenliggende projecten vormen een kring.":{"en": "The parent projects form a cycle.", "de": "Die übergeordneten Projekte bilden einen Kreis."},

  "Alle bronkolommen blijven in het vrije bord behouden.":{"en":"All source columns are retained in the free board.","de":"Alle Quellspalten bleiben im freien Board erhalten."},
  "90° draaien": {
    "en": "Rotate 90°",
    "de": "Um 90° drehen"
  },
  "Aantal personen": {
    "en": "Number of people",
    "de": "Anzahl Personen"
  },
  "Afbeelding": {
    "en": "Image",
    "de": "Bild"
  },
  "Afbeelding / foto herkennen": {
    "en": "Recognize image / photo",
    "de": "Bild / Foto erkennen"
  },
  "Afbeelding herkennen…": {
    "en": "Recognizing image…",
    "de": "Bild wird erkannt…"
  },
  "Afbeeldingen en volgorde": {
    "en": "Images and order",
    "de": "Bilder und Reihenfolge"
  },
  "Afbeeldingen op dubbelen controleren…": {
    "en": "Checking images for duplicates…",
    "de": "Bilder werden auf Duplikate geprüft…"
  },
  "Afbeeldingen overnemen": {
    "en": "Use images",
    "de": "Bilder übernehmen"
  },
  "Afgeleide datums volgens de bedrijfskalender en personen × uren per persoon per werkdag gecontroleerd": {
    "en": "Derived dates using the company calendar and people × hours per person per working day have been checked",
    "de": "Abgeleitete Termine nach dem Betriebskalender und Personen × Stunden pro Person und Arbeitstag geprüft"
  },
  "Alle gevulde bronkolommen zijn gekoppeld": {
    "en": "All populated source columns are mapped",
    "de": "Alle ausgefüllten Quellspalten sind zugeordnet"
  },
  "Alleen bedrijfsbeheerder": {
    "en": "Company administrator only",
    "de": "Nur Unternehmensadministratoren"
  },
  "Alleen bevestigde planningkleuren maken datums. Status- en afdelingskleuren wijzigen alleen die velden. Lege uren blijven onbekend. Onderbroken perioden blijven afzonderlijke taken.": {
    "en": "Only confirmed scheduling colors create dates. Status and department colors change only those fields. Blank hours remain unknown. Interrupted periods remain separate tasks.",
    "de": "Nur bestätigte Planungsfarben erzeugen Termine. Status- und Abteilungsfarben ändern nur diese Felder. Leere Stunden bleiben unbekannt. Unterbrochene Zeiträume bleiben getrennte Aufgaben."
  },
  "Alleen bijwerken": {
    "en": "Update only",
    "de": "Nur aktualisieren"
  },
  "Alleen toevoegen": {
    "en": "Add only",
    "de": "Nur hinzufügen"
  },
  "Bereik, richting en eventuele verborgen brongegevens gecontroleerd": {
    "en": "Range, orientation and any hidden source data have been checked",
    "de": "Bereich, Ausrichtung und gegebenenfalls ausgeblendete Quelldaten geprüft"
  },
  "Bereik, tabelblokken en richting kiezen": {
    "en": "Choose range, table blocks and orientation",
    "de": "Bereich, Tabellenblöcke und Ausrichtung wählen"
  },
  "Berekening en kalender controleren": {
    "en": "Check calculation and calendar",
    "de": "Berechnung und Kalender prüfen"
  },
  "Berekening mensuren": {
    "en": "Person hours calculation",
    "de": "Berechnung der Personenstunden"
  },
  "Beschikbaarheid / kalenders": {
    "en": "Availability / calendars",
    "de": "Verfügbarkeit / Kalender"
  },
  "Bestaand": {
    "en": "Existing",
    "de": "Vorhanden"
  },
  "Bestaande medewerker": {
    "en": "Existing employee",
    "de": "Vorhandener Mitarbeiter"
  },
  "Bestand lezen…": {
    "en": "Reading file…",
    "de": "Datei wird gelesen…"
  },
  "Bestanden toevoegen": {
    "en": "Add files",
    "de": "Dateien hinzufügen"
  },
  "Bestede uren": {
    "en": "Actual hours",
    "de": "Iststunden"
  },
  "Betekenis": {
    "en": "Meaning",
    "de": "Bedeutung"
  },
  "Bevestig Mijlpaal met ja of nee.": {
    "en": "Confirm Milestone with yes or no.",
    "de": "Bestätigen Sie Meilenstein mit ja oder nein."
  },
  "Bevestig de afgeleide datums of berekening van mensuren.": {
    "en": "Confirm the derived dates or person hours calculation.",
    "de": "Bestätigen Sie die abgeleiteten Termine oder die Berechnung der Personenstunden."
  },
  "Bevestig de doelkalender en de betekenis van ja/nee.": {
    "en": "Confirm the destination calendar and the meaning of yes/no.",
    "de": "Bestätigen Sie den Zielkalender und die Bedeutung von ja/nein."
  },
  "Bevestig de projectgroep boven deze taak.": {
    "en": "Confirm the project group above this task.",
    "de": "Bestätigen Sie die Projektgruppe über dieser Aufgabe."
  },
  "Bevestig het bewust aanmaken van nieuwe resources.": {
    "en": "Confirm the deliberate creation of new resources.",
    "de": "Bestätigen Sie das bewusste Anlegen neuer Ressourcen."
  },
  "Bevestig het datumgebied en de betekenis van het raster.": {
    "en": "Confirm the date range and the meaning of the grid.",
    "de": "Bestätigen Sie den Datumsbereich und die Bedeutung des Rasters."
  },
  "Bevestig het gekozen bronbereik en de richting.": {
    "en": "Confirm the selected source range and orientation.",
    "de": "Bestätigen Sie den gewählten Quellbereich und die Ausrichtung."
  },
  "Bevestig het jaar bij weeknummers en korte datums.": {
    "en": "Confirm the year for week numbers and short dates.",
    "de": "Bestätigen Sie das Jahr für Kalenderwochen und kurze Datumsangaben."
  },
  "Bevestig hoe de totaaluren over onderbroken perioden worden verdeeld.": {
    "en": "Confirm how total hours are distributed across interrupted periods.",
    "de": "Bestätigen Sie die Verteilung der Gesamtstunden auf unterbrochene Zeiträume."
  },
  "Bewust overslaan": {
    "en": "Skip deliberately",
    "de": "Bewusst überspringen"
  },
  "Bij onderbroken perioden de opgegeven totaaluren naar kalenderdagen verdelen. Het totaal blijft gelijk.": {
    "en": "Distribute the stated total hours across interrupted periods by calendar days. The total stays the same.",
    "de": "Die angegebenen Gesamtstunden bei unterbrochenen Zeiträumen nach Kalendertagen verteilen. Die Summe bleibt gleich."
  },
  "Bijna geen beeldinformatie: controleer de uitsnede en de leesbaarheid.": {
    "en": "Almost no image information: check the crop and readability.",
    "de": "Fast keine Bildinformationen: Prüfen Sie den Ausschnitt und die Lesbarkeit."
  },
  "Boven": {
    "en": "Top",
    "de": "Oben"
  },
  "Bron gecontroleerd": {
    "en": "Source checked",
    "de": "Quelle geprüft"
  },
  "Bron kiezen": {
    "en": "Choose source",
    "de": "Quelle wählen"
  },
  "Brongegevens aanpassen": {
    "en": "Edit source data",
    "de": "Quelldaten bearbeiten"
  },
  "Bronindeling": {
    "en": "Source layout",
    "de": "Quellstruktur"
  },
  "Bronkolom": {
    "en": "Source column",
    "de": "Quellspalte"
  },
  "Brononderdelen geven verschillende waarden voor hetzelfde taakveld. Corrigeer de bron of kies één regel.": {
    "en": "Source sections contain different values for the same task field. Correct the source or choose one row.",
    "de": "Quellteile enthalten unterschiedliche Werte für dasselbe Aufgabenfeld. Korrigieren Sie die Quelle oder wählen Sie eine Zeile."
  },
  "CWS-veld": {
    "en": "CWS field",
    "de": "CWS-Feld"
  },
  "Cellen plakken": {
    "en": "Paste cells",
    "de": "Zellen einfügen"
  },
  "Celtekst zonder kleur": {
    "en": "Cell text without color",
    "de": "Zelltext ohne Farbe"
  },
  "Complementaire taakregels met dezelfde bevestigde project- en taak-ID samenvoegen": {
    "en": "Merge complementary task rows with the same confirmed project and task ID",
    "de": "Ergänzende Aufgabenzeilen mit derselben bestätigten Projekt- und Aufgaben-ID zusammenführen"
  },
  "Controleer de gemarkeerde tekst in de bron. Onduidelijke waarden kun je in de tabel aanpassen.": {
    "en": "Check the highlighted text in the source. You can correct unclear values in the table.",
    "de": "Prüfen Sie den markierten Text in der Quelle. Unklare Werte können Sie in der Tabelle korrigieren."
  },
  "Controleer de gemarkeerde waarde aan de hand van de bronafbeelding.": {
    "en": "Check the highlighted value against the source image.",
    "de": "Prüfen Sie den markierten Wert anhand des Quellbildes."
  },
  "Controleer de kolomindeling van deze afbeelding.": {
    "en": "Check the column layout of this image.",
    "de": "Prüfen Sie die Spaltenaufteilung dieses Bildes."
  },
  "Controleer de niet gekoppelde kolommen in het dekkingsrapport.": {
    "en": "Check the unmapped columns in the coverage report.",
    "de": "Prüfen Sie die nicht zugeordneten Spalten im Abdeckungsbericht."
  },
  "Controleer de wijzigingen hieronder. Importeren slaat de geselecteerde gegevens als één actie op.": {
    "en": "Check the changes below. Import saves the selected data as one action.",
    "de": "Prüfen Sie die Änderungen unten. Der Import speichert die ausgewählten Daten als eine Aktion."
  },
  "Controleer eerst de werkweek van de bedrijfskalender.": {
    "en": "Check the working week in the company calendar first.",
    "de": "Prüfen Sie zuerst die Arbeitswoche im Betriebskalender."
  },
  "Controleer en bevestig de project- en resource-identiteiten tussen de brononderdelen.": {
    "en": "Check and confirm the project and resource identities across source sections.",
    "de": "Prüfen und bestätigen Sie die Projekt- und Ressourcenidentitäten zwischen den Quellteilen."
  },
  "Controleer of de bron een percentage bedoelt. Gebruik bijvoorbeeld 50% in plaats van 0,5.": {
    "en": "Check whether the source means a percentage. Use 50%, for example, instead of 0.5.",
    "de": "Prüfen Sie, ob die Quelle einen Prozentsatz meint. Verwenden Sie zum Beispiel 50% statt 0,5."
  },
  "Datumgebied, dag/week en de betekenis van alle kleuren gecontroleerd": {
    "en": "Date range, day/week and the meaning of every color have been checked",
    "de": "Datumsbereich, Tag/Woche und die Bedeutung aller Farben geprüft"
  },
  "Datumkoppen gevonden. Controleer of dit een planningraster is.": {
    "en": "Date headers found. Check whether this is a scheduling grid.",
    "de": "Datumsköpfe gefunden. Prüfen Sie, ob dies ein Planungsraster ist."
  },
  "Datumkoppen moeten oplopend zijn en mogen niet overlappen.": {
    "en": "Date headers must increase and must not overlap.",
    "de": "Datumsköpfe müssen aufsteigend sein und dürfen sich nicht überschneiden."
  },
  "Datumraster met kleuren of tekens": {
    "en": "Date grid with colors or markers",
    "de": "Datumsraster mit Farben oder Zeichen"
  },
  "De afgeleide datum kan niet betrouwbaar worden bepaald.": {
    "en": "The derived date cannot be determined reliably.",
    "de": "Der abgeleitete Termin kann nicht zuverlässig bestimmt werden."
  },
  "De afgeleide periode is te groot. Kies een kleiner bereik.": {
    "en": "The derived period is too large. Choose a smaller range.",
    "de": "Der abgeleitete Zeitraum ist zu groß. Wählen Sie einen kleineren Bereich."
  },
  "De berekende mensuren verschillen van de opgegeven totaaluren.": {
    "en": "The calculated person hours differ from the stated total hours.",
    "de": "Die berechneten Personenstunden weichen von den angegebenen Gesamtstunden ab."
  },
  "De betreffende gegevens zijn gewijzigd. Controleer het voorbeeld opnieuw.": {
    "en": "The affected data has changed. Check the preview again.",
    "de": "Die betreffenden Daten wurden geändert. Prüfen Sie die Vorschau erneut."
  },
  "De bron bevat verschillende aantallen voor dezelfde berekening.": {
    "en": "The source contains conflicting quantities for the same calculation.",
    "de": "Die Quelle enthält unterschiedliche Mengen für dieselbe Berechnung."
  },
  "De bron noemt een medewerker. Kies de persoonlijke kalender om de bedrijfskalender niet onbedoeld te wijzigen.": {
    "en": "The source names an employee. Choose the personal calendar to avoid unintended changes to the company calendar.",
    "de": "Die Quelle nennt einen Mitarbeiter. Wählen Sie den persönlichen Kalender, damit der Betriebskalender nicht unbeabsichtigt geändert wird."
  },
  "De bron overschrijdt de importlimiet.": {
    "en": "The source exceeds the import limit.",
    "de": "Die Quelle überschreitet das Importlimit."
  },
  "De import is lokaal bewaard, maar nog niet centraal bevestigd. Kies Opnieuw opslaan.": {
    "en": "The import is saved locally but has not been confirmed centrally. Choose Save again.",
    "de": "Der Import ist lokal gespeichert, aber noch nicht zentral bestätigt. Wählen Sie Erneut speichern."
  },
  "De kleuren stellen verschillende waarden voor hetzelfde veld voor. Splits de bron of corrigeer de betekenis.": {
    "en": "The colors propose different values for the same field. Split the source or correct their meaning.",
    "de": "Die Farben schlagen unterschiedliche Werte für dasselbe Feld vor. Teilen Sie die Quelle auf oder korrigieren Sie die Bedeutung."
  },
  "De opgegeven begindatum of einddatum is niet werkbaar volgens de bedrijfskalender.": {
    "en": "The stated start or end date is not a working day in the company calendar.",
    "de": "Das angegebene Start- oder Enddatum ist laut Betriebskalender kein Arbeitstag."
  },
  "De opgegeven duur past niet bij start, einde en de bedrijfskalender.": {
    "en": "The stated duration does not match the start, end and company calendar.",
    "de": "Die angegebene Dauer passt nicht zu Start, Ende und Betriebskalender."
  },
  "De voorganger heeft nog geen bevestigde datum.": {
    "en": "The predecessor has no confirmed date yet.",
    "de": "Der Vorgänger hat noch keinen bestätigten Termin."
  },
  "De voorganger voor deze datumafleiding ontbreekt.": {
    "en": "The predecessor for this date calculation is missing.",
    "de": "Der Vorgänger für diese Terminberechnung fehlt."
  },
  "De voorgangers vormen een kring.": {
    "en": "The predecessors form a cycle.",
    "de": "Die Vorgänger bilden einen Zyklus."
  },
  "Deadline": {
    "en": "Deadline",
    "de": "Frist"
  },
  "Dekkingsrapport": {
    "en": "Coverage report",
    "de": "Abdeckungsbericht"
  },
  "Deze afbeelding herkennen": {
    "en": "Recognize this image",
    "de": "Dieses Bild erkennen"
  },
  "Deze bronregel lijkt op een regel uit een andere afbeelding. Controleer mogelijke overlap.": {
    "en": "This source row resembles a row from another image. Check for possible overlap.",
    "de": "Diese Quellzeile ähnelt einer Zeile aus einem anderen Bild. Prüfen Sie eine mögliche Überschneidung."
  },
  "Deze import terugdraaien": {
    "en": "Undo this import",
    "de": "Diesen Import rückgängig machen"
  },
  "Deze kolommen bewust overslaan; gewenste gegevens zijn gekoppeld of als eigen veld behouden": {
    "en": "Skip these columns deliberately; required data is mapped or retained as a custom field",
    "de": "Diese Spalten bewusst überspringen; benötigte Daten sind zugeordnet oder als eigene Felder erhalten"
  },
  "Deze pagina overslaan": {
    "en": "Skip this page",
    "de": "Diese Seite überspringen"
  },
  "Deze pagina selecteren": {
    "en": "Select this page",
    "de": "Diese Seite auswählen"
  },
  "Deze periode bevat geen werkbare dagen.": {
    "en": "This period contains no working days.",
    "de": "Dieser Zeitraum enthält keine Arbeitstage."
  },
  "Deze regel lijkt een subtotaal of aantekening. Controleer en corrigeer de betekenis of sla de regel bewust over.": {
    "en": "This row looks like a subtotal or note. Check and correct its meaning or skip it deliberately.",
    "de": "Diese Zeile sieht wie eine Zwischensumme oder Notiz aus. Prüfen und korrigieren Sie die Bedeutung oder überspringen Sie die Zeile bewusst."
  },
  "Deze taakstatus is niet herkend. Koppel of corrigeer de bronwaarde expliciet.": {
    "en": "This task status was not recognized. Explicitly map or correct the source value.",
    "de": "Dieser Aufgabenstatus wurde nicht erkannt. Ordnen Sie den Quellwert ausdrücklich zu oder korrigieren Sie ihn."
  },
  "Dezelfde identiteit komt dubbel voor in de bron.": {
    "en": "The same identity occurs twice in the source.",
    "de": "Dieselbe Identität kommt in der Quelle doppelt vor."
  },
  "Dit bronbereik ligt buiten het werkblad. Controleer eerste en laatste rij en kolom.": {
    "en": "This source range extends beyond the worksheet. Check the first and last row and column.",
    "de": "Dieser Quellbereich liegt außerhalb des Arbeitsblatts. Prüfen Sie die erste und letzte Zeile und Spalte."
  },
  "Dit brononderdeel gebruiken": {
    "en": "Use this source section",
    "de": "Diesen Quellteil verwenden"
  },
  "Dit getal kan een decimaal of een duizendtal zijn. Corrigeer de notatie expliciet.": {
    "en": "This number could use a decimal or thousands separator. Correct the notation explicitly.",
    "de": "Diese Zahl könnte ein Dezimal- oder Tausendertrennzeichen enthalten. Korrigieren Sie die Schreibweise ausdrücklich."
  },
  "Dit is een voorbeeld. Er worden nog geen gegevens opgeslagen.": {
    "en": "This is a preview. No data is being saved yet.",
    "de": "Dies ist eine Vorschau. Es werden noch keine Daten gespeichert."
  },
  "Dit jaar is juist": {
    "en": "This year is correct",
    "de": "Dieses Jahr ist richtig"
  },
  "Dit profiel past niet bij de bronstructuur.": {
    "en": "This profile does not match the source structure.",
    "de": "Dieses Profil passt nicht zur Quellstruktur."
  },
  "Doel voor dit brononderdeel": {
    "en": "Destination for this source section",
    "de": "Ziel für diesen Quellteil"
  },
  "Doelkalender en de betekenis van ja/nee gecontroleerd": {
    "en": "Destination calendar and the meaning of yes/no have been checked",
    "de": "Zielkalender und die Bedeutung von ja/nein geprüft"
  },
  "Duur in werkdagen": {
    "en": "Duration in working days",
    "de": "Dauer in Arbeitstagen"
  },
  "Een CWS-veld is aan meerdere kolommen gekoppeld. Kies één bronkolom.": {
    "en": "A CWS field is mapped to several columns. Choose one source column.",
    "de": "Ein CWS-Feld ist mehreren Spalten zugeordnet. Wählen Sie eine Quellspalte."
  },
  "Een aanhalingsteken in de geplakte cellen is niet afgesloten.": {
    "en": "A quotation mark in the pasted cells is not closed.",
    "de": "Ein Anführungszeichen in den eingefügten Zellen ist nicht geschlossen."
  },
  "Een duur van nul vraagt om een bewuste keuze voor Mijlpaal.": {
    "en": "A duration of zero requires an explicit Milestone choice.",
    "de": "Eine Dauer von null erfordert die bewusste Auswahl Meilenstein."
  },
  "Een mijlpaal heeft geen doorlopende duur.": {
    "en": "A milestone has no continuous duration.",
    "de": "Ein Meilenstein hat keine durchgehende Dauer."
  },
  "Een mijlpaal moet één datum hebben. Start en einde verschillen.": {
    "en": "A milestone must have one date. The start and end differ.",
    "de": "Ein Meilenstein muss ein einziges Datum haben. Start und Ende sind unterschiedlich."
  },
  "Een onderbroken taak met voorgangers moet eerst expliciet in deeltaken worden gekoppeld.": {
    "en": "An interrupted task with predecessors must first be explicitly mapped as subtasks.",
    "de": "Eine unterbrochene Aufgabe mit Vorgängern muss zuerst ausdrücklich als Teilaufgaben zugeordnet werden."
  },
  "Een voorstel verandert de bron niet. Bevestig het exacte bereik en controleer de broncoördinaten voordat je dit onderdeel gebruikt. Het oorspronkelijke werkblad blijft beschikbaar.": {
    "en": "A proposal does not change the source. Confirm the exact range and check the source coordinates before using this section. The original worksheet remains available.",
    "de": "Ein Vorschlag verändert die Quelle nicht. Bestätigen Sie den genauen Bereich und prüfen Sie die Quellkoordinaten, bevor Sie diesen Teil verwenden. Das ursprüngliche Arbeitsblatt bleibt verfügbar."
  },
  "Een week vanaf de datumkop": {
    "en": "One week from the date header",
    "de": "Eine Woche ab dem Datumskopf"
  },
  "Een kalendermaand": {
    "en": "One calendar month",
    "de": "Ein Kalendermonat"
  },
  "Eerder": {
    "en": "Earlier",
    "de": "Früher"
  },
  "Eerste bronkolom": {
    "en": "First source column",
    "de": "Erste Quellspalte"
  },
  "Eerste bronrij": {
    "en": "First source row",
    "de": "Erste Quellzeile"
  },
  "Eerste datumkolom": {
    "en": "First date column",
    "de": "Erste Datumsspalte"
  },
  "Eigen veld": {
    "en": "Custom field",
    "de": "Eigenes Feld"
  },
  "Einddatum ligt vóór de startdatum.": {
    "en": "The end date is before the start date.",
    "de": "Das Enddatum liegt vor dem Startdatum."
  },
  "Elke datumkolom betekent": {
    "en": "Each date column represents",
    "de": "Jede Datumsspalte steht für"
  },
  "Excel en CSV: maximaal 10 MB per bestand. Foto’s: maximaal 10 afbeeldingen, elk 12 MB en 20 megapixels.": {
    "en": "Excel and CSV: up to 10 MB per file. Photos: up to 10 images, each 12 MB and 20 megapixels.",
    "de": "Excel und CSV: maximal 10 MB pro Datei. Fotos: maximal 10 Bilder mit jeweils 12 MB und 20 Megapixeln."
  },
  "Eén kalenderdag": {
    "en": "One calendar day",
    "de": "Ein Kalendertag"
  },
  "Foto maken of kiezen": {
    "en": "Take or choose a photo",
    "de": "Foto aufnehmen oder auswählen"
  },
  "Ganttvoorbeeld bekijken": {
    "en": "View Gantt preview",
    "de": "Gantt-Vorschau anzeigen"
  },
  "Ganttvoorbeeld laden…": {
    "en": "Loading Gantt preview…",
    "de": "Gantt-Vorschau wird geladen…"
  },
  "Gebruik scherpe beelden met complete kolomkoppen. Handschrift, kleine tekst en reflecties kunnen extra correctie vereisen.": {
    "en": "Use sharp images with complete column headers. Handwriting, small text and reflections may need extra correction.",
    "de": "Verwenden Sie scharfe Bilder mit vollständigen Spaltenköpfen. Handschrift, kleine Schrift und Spiegelungen können zusätzliche Korrekturen erfordern."
  },
  "Gebruik voor mensuren een expliciete berekening zoals 3 × 8 × 2.": {
    "en": "Use an explicit person hours calculation such as 3 × 8 × 2.",
    "de": "Verwenden Sie eine ausdrückliche Berechnung der Personenstunden, zum Beispiel 3 × 8 × 2."
  },
  "Geen nieuwe afbeeldingen om te herkennen.": {
    "en": "No new images to recognize.",
    "de": "Keine neuen Bilder zur Erkennung."
  },
  "Geen projecttaken in dit voorbeeld.": {
    "en": "No project tasks in this preview.",
    "de": "Keine Projektaufgaben in dieser Vorschau."
  },
  "Gegevens koppelen": {
    "en": "Map data",
    "de": "Daten zuordnen"
  },
  "Gegevens openen": {
    "en": "Open data",
    "de": "Daten öffnen"
  },
  "Geplakte cellen gebruiken": {
    "en": "Use pasted cells",
    "de": "Eingefügte Zellen verwenden"
  },
  "Gepland einde": {
    "en": "Planned end",
    "de": "Geplantes Ende"
  },
  "Geplande periode": {
    "en": "Scheduled period",
    "de": "Geplanter Zeitraum"
  },
  "Geplande start": {
    "en": "Planned start",
    "de": "Geplanter Start"
  },
  "Geplande uren": {
    "en": "Planned hours",
    "de": "Planstunden"
  },
  "Gewenste leverdatum": {
    "en": "Requested delivery date",
    "de": "Gewünschter Liefertermin"
  },
  "Gewone kolommen": {
    "en": "Ordinary columns",
    "de": "Normale Spalten"
  },
  "Handschrift of whiteboard: alle herkende velden begeleiden en controleren": {
    "en": "Handwriting or whiteboard: guide and check every recognized field",
    "de": "Handschrift oder Whiteboard: alle erkannten Felder begleiten und prüfen"
  },
  "Herkend": {
    "en": "Recognized",
    "de": "Erkannt"
  },
  "Herkenning": {
    "en": "Recognition",
    "de": "Erkennung"
  },
  "Herkenning gebeurt op dit apparaat. Je controleert de tekst en de planning vóór het importeren.": {
    "en": "Recognition runs on this device. You check the text and schedule before importing.",
    "de": "Die Erkennung erfolgt auf diesem Gerät. Sie prüfen den Text und die Planung vor dem Import."
  },
  "Herkenning is niet gelukt. Probeer een kleinere uitsnede of plak de tekst.": {
    "en": "Recognition failed. Try a smaller crop or paste the text.",
    "de": "Die Erkennung ist fehlgeschlagen. Versuchen Sie einen kleineren Ausschnitt oder fügen Sie den Text ein."
  },
  "Herstel is nog niet centraal bevestigd. Probeer opnieuw op te slaan.": {
    "en": "Restoration has not been confirmed centrally yet. Try saving again.",
    "de": "Die Wiederherstellung ist noch nicht zentral bestätigt. Versuchen Sie erneut zu speichern."
  },
  "Het Ganttvoorbeeld kon niet worden geladen.": {
    "en": "The Gantt preview could not be loaded.",
    "de": "Die Gantt-Vorschau konnte nicht geladen werden."
  },
  "Het bronbereik is aangepast. Originele celcoördinaten blijven bij de velden bewaard.": {
    "en": "The source range has been adjusted. Original cell coordinates remain attached to the fields.",
    "de": "Der Quellbereich wurde angepasst. Die ursprünglichen Zellkoordinaten bleiben bei den Feldern erhalten."
  },
  "Het e-mailadres is ongeldig.": {
    "en": "The email address is invalid.",
    "de": "Die E-Mail-Adresse ist ungültig."
  },
  "Het importvoorstel bevat nog fouten.": {
    "en": "The import proposal still contains errors.",
    "de": "Der Importvorschlag enthält noch Fehler."
  },
  "Hoeken gekozen": {
    "en": "Corners selected",
    "de": "Ecken ausgewählt"
  },
  "Hoeveelheid": {
    "en": "Quantity",
    "de": "Menge"
  },
  "Identieke afbeeldingen overgeslagen": {
    "en": "Identical images skipped",
    "de": "Identische Bilder übersprungen"
  },
  "Import bevestigen": {
    "en": "Confirm import",
    "de": "Import bestätigen"
  },
  "Import alleen in deze browser opgeslagen.": {
    "en": "Import saved only in this browser.",
    "de": "Import nur in diesem Browser gespeichert."
  },
  "Import teruggedraaid. De wijziging is alleen in deze browser opgeslagen.": {
    "en": "Import undone. The change was saved only in this browser.",
    "de": "Import rückgängig gemacht. Die Änderung wurde nur in diesem Browser gespeichert."
  },
  "Opslaan in deze browser is niet gelukt. Kies Opnieuw opslaan.": {
    "en": "Could not save in this browser. Choose Save again.",
    "de": "Speichern in diesem Browser fehlgeschlagen. Wählen Sie Erneut speichern."
  },
  "Opslaan in deze browser is mislukt. Kies nogmaals ‘Deze import terugdraaien’.": {
    "en": "Could not save in this browser. Choose “Undo this import” again.",
    "de": "Speichern in diesem Browser fehlgeschlagen. Wählen Sie erneut „Diesen Import rückgängig machen“."
  },
  "Import centraal opgeslagen.": {
    "en": "Import saved centrally.",
    "de": "Import zentral gespeichert."
  },
  "Import teruggedraaid en centraal opgeslagen.": {
    "en": "Import undone and saved centrally.",
    "de": "Import rückgängig gemacht und zentral gespeichert."
  },
  "Importdoel": {
    "en": "Import destination",
    "de": "Importziel"
  },
  "Importeer Excel, CSV of een afbeelding, of plak cellen. Je controleert eerst het resultaat.": {
    "en": "Import Excel, CSV or an image, or paste cells. You review the result first.",
    "de": "Importieren Sie Excel, CSV oder ein Bild, oder fügen Sie Zellen ein. Sie prüfen zuerst das Ergebnis."
  },
  "Importeer eerst om de definitieve planning af te drukken.": {
    "en": "Import first to print the final schedule.",
    "de": "Importieren Sie zuerst, um die endgültige Planung zu drucken."
  },
  "Importeren is niet gelukt.": {
    "en": "Import failed.",
    "de": "Der Import ist fehlgeschlagen."
  },
  "Importprofiel bewaren als": {
    "en": "Save import profile as",
    "de": "Importprofil speichern als"
  },
  "Jaar voor weeknummers en korte datums": {
    "en": "Year for week numbers and short dates",
    "de": "Jahr für Kalenderwochen und kurze Datumsangaben"
  },
  "Je hebt geen rechten voor dit importdoel.": {
    "en": "You do not have permission for this import destination.",
    "de": "Sie haben keine Berechtigung für dieses Importziel."
  },
  "Kalenderdoel": {
    "en": "Calendar destination",
    "de": "Kalenderziel"
  },
  "Kalenderwijzigingen": {
    "en": "Calendar changes",
    "de": "Kalenderänderungen"
  },
  "Kies Projecttaken voor een planningraster.": {
    "en": "Choose Project tasks for a scheduling grid.",
    "de": "Wählen Sie Projektaufgaben für ein Planungsraster."
  },
  "Kies dag of week voor de datumkolommen.": {
    "en": "Choose day or week for the date columns.",
    "de": "Wählen Sie Tag oder Woche für die Datumsspalten."
  },
  "Kies dag, week of maand voor de datumkolommen.": {
    "en": "Choose day, week or month for the date columns.",
    "de": "Wählen Sie Tag, Woche oder Monat für die Datumsspalten."
  },
  "Kies de betekenis": {
    "en": "Choose the meaning",
    "de": "Bedeutung wählen"
  },
  "Kies een bestand of plak cellen.": {
    "en": "Choose a file or paste cells.",
    "de": "Wählen Sie eine Datei oder fügen Sie Zellen ein."
  },
  "Kies een geldig bereik van datumkolommen.": {
    "en": "Choose a valid range of date columns.",
    "de": "Wählen Sie einen gültigen Bereich von Datumsspalten."
  },
  "Kies een passend bedrijfsprofiel": {
    "en": "Choose a matching company profile",
    "de": "Passendes Unternehmensprofil wählen"
  },
  "Kies het soort resource: medewerker, middel, machine, voertuig of werkplek.": {
    "en": "Choose the resource type: employee, equipment, machine, vehicle or workspace.",
    "de": "Wählen Sie den Ressourcentyp: Mitarbeiter, Arbeitsmittel, Maschine, Fahrzeug oder Arbeitsplatz."
  },
  "Kies of de uren per dag of een totaal zijn.": {
    "en": "Choose whether the hours are per day or a total.",
    "de": "Wählen Sie, ob die Stunden pro Tag oder als Gesamtwert gelten."
  },
  "Kies voor iedere rasterkleur of celtekst de betekenis.": {
    "en": "Choose the meaning of each grid color or cell text.",
    "de": "Wählen Sie die Bedeutung jeder Rasterfarbe oder jedes Zelltexts."
  },
  "Kies welke velden worden bijgewerkt": {
    "en": "Choose which fields to update",
    "de": "Zu aktualisierende Felder wählen"
  },
  "Kies één werkblad voor een vrij planbord.": {
    "en": "Choose one worksheet for a free board.",
    "de": "Wählen Sie ein Arbeitsblatt für eine freie Plantafel."
  },
  "Klein beeld: tekst kan te klein zijn om betrouwbaar te herkennen.": {
    "en": "Small image: text may be too small to recognize reliably.",
    "de": "Kleines Bild: Der Text könnte für eine zuverlässige Erkennung zu klein sein."
  },
  "Kleine herkende tekst: controleer de waarden naast de bron.": {
    "en": "Small recognized text: check the values beside the source.",
    "de": "Kleine erkannte Schrift: Prüfen Sie die Werte neben der Quelle."
  },
  "Klik linksboven, rechtsboven, rechtsonder en linksonder op het document.": {
    "en": "Click the top left, top right, bottom right and bottom left of the document.",
    "de": "Klicken Sie oben links, oben rechts, unten rechts und unten links auf das Dokument."
  },
  "Kolomindeling van deze afbeelding gecontroleerd": {
    "en": "Column layout of this image has been checked",
    "de": "Spaltenaufteilung dieses Bildes geprüft"
  },
  "Kopieer cellen inclusief kolomkoppen uit Excel": {
    "en": "Copy cells including column headers from Excel",
    "de": "Zellen einschließlich Spaltenköpfen aus Excel kopieren"
  },
  "Koppel Datum of Start/Einde en Werkbaar/beschikbaar of Niet werkbaar/verlof. Ja/nee zijn expliciete daguitzonderingen, geen uren. Nieuwe medewerkers worden hier niet aangemaakt.": {
    "en": "Map Date or Start/End and Working/available or Nonworking/leave. Yes/no are explicit day exceptions, not hours. New employees are not created here.",
    "de": "Ordnen Sie Datum oder Start/Ende und Arbeitstag/verfügbar oder Arbeitsfrei/Urlaub zu. Ja/nein sind ausdrückliche Tagesausnahmen, keine Stunden. Hier werden keine neuen Mitarbeiter angelegt."
  },
  "Koppel Werkbaar/beschikbaar of Niet werkbaar/verlof met ondubbelzinnige ja/nee-waarden.": {
    "en": "Map Working/available or Nonworking/leave with unambiguous yes/no values.",
    "de": "Ordnen Sie Arbeitstag/verfügbar oder Arbeitsfrei/Urlaub mit eindeutigen Ja/Nein-Werten zu."
  },
  "Koppel de kalender aan precies één bestaande medewerker.": {
    "en": "Map the calendar to exactly one existing employee.",
    "de": "Ordnen Sie den Kalender genau einem vorhandenen Mitarbeiter zu."
  },
  "Koppel deze taak aan een bestaand project.": {
    "en": "Map this task to an existing project.",
    "de": "Ordnen Sie diese Aufgabe einem vorhandenen Projekt zu."
  },
  "Koppel precies één ondubbelzinnige voorganger voor deze datumafleiding.": {
    "en": "Map exactly one unambiguous predecessor for this date calculation.",
    "de": "Ordnen Sie dieser Terminberechnung genau einen eindeutigen Vorgänger zu."
  },
  "Datumrij": {
    "en": "Date row",
    "de": "Datumszeile"
  },
  "Koprij": {
    "en": "Header row",
    "de": "Kopfzeile"
  },
  "Laatste bronkolom": {
    "en": "Last source column",
    "de": "Letzte Quellspalte"
  },
  "Laatste bronrij": {
    "en": "Last source row",
    "de": "Letzte Quellzeile"
  },
  "Laatste datumkolom": {
    "en": "Last date column",
    "de": "Letzte Datumsspalte"
  },
  "Later": {
    "en": "Later",
    "de": "Später"
  },
  "Lege broncellen behouden bestaande waarden.": {
    "en": "Blank source cells keep existing values.",
    "de": "Leere Quellzellen behalten vorhandene Werte bei."
  },
  "Lege bronwaarde wissen": {
    "en": "Clear blank source value",
    "de": "Leeren Quellwert ausdrücklich löschen"
  },
  "Links": {
    "en": "Left",
    "de": "Links"
  },
  "Los de fouten op of deselecteer de betreffende regels.": {
    "en": "Resolve the errors or deselect the affected rows.",
    "de": "Beheben Sie die Fehler oder wählen Sie die betroffenen Zeilen ab."
  },
  "Machine-uren": {
    "en": "Machine hours",
    "de": "Maschinenstunden"
  },
  "Macro’s worden niet uitgevoerd. Formules worden als opgeslagen waarde gelezen. Fotoherkenning gebeurt op dit apparaat. Je controleert onduidelijke tekst vóór de import.": {
    "en": "Macros are not executed. Formulas are read as saved values. Photo recognition runs on this device. You check unclear text before importing.",
    "de": "Makros werden nicht ausgeführt. Formeln werden als gespeicherte Werte gelesen. Die Fotoerkennung erfolgt auf diesem Gerät. Sie prüfen unklaren Text vor dem Import."
  },
  "Medewerker / middel": {
    "en": "Employee / equipment",
    "de": "Mitarbeiter / Arbeitsmittel"
  },
  "Medewerkers en middelen": {
    "en": "Employees and equipment",
    "de": "Mitarbeiter und Arbeitsmittel"
  },
  "Meerdere medewerkers of middelen komen overeen.": {
    "en": "Several employees or equipment items match.",
    "de": "Mehrere Mitarbeiter oder Arbeitsmittel stimmen überein."
  },
  "Meerdere projecten komen overeen. Kies het bedoelde project.": {
    "en": "Several projects match. Choose the intended project.",
    "de": "Mehrere Projekte stimmen überein. Wählen Sie das gewünschte Projekt."
  },
  "Meerdere taken komen overeen. Gebruik een unieke taak-ID.": {
    "en": "Several tasks match. Use a unique task ID.",
    "de": "Mehrere Aufgaben stimmen überein. Verwenden Sie eine eindeutige Aufgaben-ID."
  },
  "Mogelijk onscherp: maak zo nodig een scherpere foto.": {
    "en": "Possibly blurred: take a sharper photo if needed.",
    "de": "Möglicherweise unscharf: Machen Sie bei Bedarf ein schärferes Foto."
  },
  "Naam van medewerker of middel ontbreekt.": {
    "en": "The employee or equipment name is missing.",
    "de": "Der Name des Mitarbeiters oder Arbeitsmittels fehlt."
  },
  "Niet gekoppelde kolommen": {
    "en": "Unmapped columns",
    "de": "Nicht zugeordnete Spalten"
  },
  "Niet meer in deze bron aangetroffen; bestaande gegevens blijven behouden": {
    "en": "No longer found in this source; existing data is retained",
    "de": "In dieser Quelle nicht mehr gefunden; vorhandene Daten bleiben erhalten"
  },
  "Niet werkbaar": {
    "en": "Nonworking",
    "de": "Arbeitsfrei"
  },
  "Niet werkbaar / verlof": {
    "en": "Nonworking / leave",
    "de": "Arbeitsfrei / Urlaub"
  },
  "Nieuwe resources bewust aanmaken, zonder account of uitnodiging": {
    "en": "Deliberately create new resources, without an account or invitation",
    "de": "Neue Ressourcen bewusst anlegen, ohne Konto oder Einladung"
  },
  "Onder": {
    "en": "Bottom",
    "de": "Unten"
  },
  "Onderdelen combineren": {
    "en": "Combine sections",
    "de": "Teile kombinieren"
  },
  "Ongeldige datum. Gebruik dag-maand-jaar of jaar-maand-dag.": {
    "en": "Invalid date. Use day-month-year or year-month-day.",
    "de": "Ungültiges Datum. Verwenden Sie Tag-Monat-Jahr oder Jahr-Monat-Tag."
  },
  "Opgeslagen importprofiel": {
    "en": "Saved import profile",
    "de": "Gespeichertes Importprofil"
  },
  "Opnieuw controleren": {
    "en": "Check again",
    "de": "Erneut prüfen"
  },
  "Opnieuw opslaan": {
    "en": "Save again",
    "de": "Erneut speichern"
  },
  "Optioneel, voor dit bedrijf": {
    "en": "Optional, for this company",
    "de": "Optional, für dieses Unternehmen"
  },
  "Originele bronafbeelding": {
    "en": "Original source image",
    "de": "Ursprüngliches Quellbild"
  },
  "Oud en nieuw": {
    "en": "Old and new",
    "de": "Alt und neu"
  },
  "Overslaan": {
    "en": "Skip",
    "de": "Überspringen"
  },
  "Percentage gereed": {
    "en": "Percent complete",
    "de": "Fertigstellungsgrad"
  },
  "Percentage gereed en taakstatus spreken elkaar tegen. Corrigeer de bron of de koppeling.": {
    "en": "The completion percentage conflicts with the task status. Correct the source or mapping.",
    "de": "Der Fertigstellungsgrad widerspricht dem Aufgabenstatus. Korrigieren Sie die Quelle oder die Zuordnung."
  },
  "Plak eerst cellen.": {
    "en": "Paste cells first.",
    "de": "Fügen Sie zuerst Zellen ein."
  },
  "Project koppelen": {
    "en": "Map project",
    "de": "Projekt zuordnen"
  },
  "Project- en resource-identiteiten tussen de brononderdelen gecontroleerd": {
    "en": "Project and resource identities across source sections have been checked",
    "de": "Projekt- und Ressourcenidentitäten zwischen den Quellteilen geprüft"
  },
  "Project-ID": {
    "en": "Project ID",
    "de": "Projekt-ID"
  },
  "Projecten, taken, resources en kalenders blijven afzonderlijke onderdelen van één controleerbare import. Projecten en resources worden vóór hun verwijzingen verwerkt. Vrije borden importeer je afzonderlijk.": {
    "en": "Projects, tasks, resources and calendars remain separate sections of one reviewable import. Projects and resources are processed before their references. Import free boards separately.",
    "de": "Projekte, Aufgaben, Ressourcen und Kalender bleiben getrennte Teile eines überprüfbaren Imports. Projekte und Ressourcen werden vor ihren Verweisen verarbeitet. Freie Plantafeln importieren Sie getrennt."
  },
  "Projectkoppen boven taken als groep gebruiken": {
    "en": "Use project headers above tasks as a group",
    "de": "Projektüberschriften über Aufgaben als Gruppe verwenden"
  },
  "Projectnaam of projectnummer ontbreekt.": {
    "en": "The project name or project number is missing.",
    "de": "Projektname oder Projektnummer fehlt."
  },
  "Projecttaken": {
    "en": "Project tasks",
    "de": "Projektaufgaben"
  },
  "Rasterbetekenis bevestigen": {
    "en": "Confirm grid meaning",
    "de": "Rasterbedeutung bestätigen"
  },
  "Rasterkleuren zijn een voorstel. Bevestig het datumgebied en de betekenis van iedere kleur.": {
    "en": "Grid colors are a proposal. Confirm the date range and the meaning of each color.",
    "de": "Rasterfarben sind ein Vorschlag. Bestätigen Sie den Datumsbereich und die Bedeutung jeder Farbe."
  },
  "Rechts": {
    "en": "Right",
    "de": "Rechts"
  },
  "Relatieve datum vanaf taak": {
    "en": "Relative date from task",
    "de": "Relativer Termin ab Aufgabe"
  },
  "Resterende uren": {
    "en": "Remaining hours",
    "de": "Reststunden"
  },
  "Resultaat": {
    "en": "Result",
    "de": "Ergebnis"
  },
  "Rijen en kolommen omwisselen": {
    "en": "Swap rows and columns",
    "de": "Zeilen und Spalten vertauschen"
  },
  "Selecteer minstens één werkblad.": {
    "en": "Select at least one worksheet.",
    "de": "Wählen Sie mindestens ein Arbeitsblatt aus."
  },
  "Slim importeren": {
    "en": "Smart import",
    "de": "Intelligenter Import"
  },
  "Sommige rasterkleuren zijn niet duidelijk te onderscheiden. Controleer de originele afbeelding.": {
    "en": "Some grid colors cannot be clearly distinguished. Check the original image.",
    "de": "Einige Rasterfarben lassen sich nicht eindeutig unterscheiden. Prüfen Sie das Originalbild."
  },
  "Soort resource": {
    "en": "Resource type",
    "de": "Ressourcentyp"
  },
  "Soort resource zonder bronkolom": {
    "en": "Resource type without a source column",
    "de": "Ressourcentyp ohne Quellspalte"
  },
  "Taak-ID": {
    "en": "Task ID",
    "de": "Aufgaben-ID"
  },
  "Taaknaam ontbreekt.": {
    "en": "The task name is missing.",
    "de": "Der Aufgabenname fehlt."
  },
  "Tekst raakt de beeldrand: controleer of kolomkoppen en waarden compleet zijn.": {
    "en": "Text touches the image edge: check that column headers and values are complete.",
    "de": "Text berührt den Bildrand: Prüfen Sie, ob Spaltenköpfe und Werte vollständig sind."
  },
  "Toevoegen en bijwerken": {
    "en": "Add and update",
    "de": "Hinzufügen und aktualisieren"
  },
  "Totaal uren": {
    "en": "Total hours",
    "de": "Gesamtstunden"
  },
  "Uitsnede herstellen": {
    "en": "Reset crop",
    "de": "Ausschnitt zurücksetzen"
  },
  "Uitsnede in procenten": {
    "en": "Crop in percentages",
    "de": "Ausschnitt in Prozent"
  },
  "Uren interpreteren": {
    "en": "Interpret hours",
    "de": "Stunden interpretieren"
  },
  "Uren moeten een geldig getal van nul of hoger zijn.": {
    "en": "Hours must be a valid number of zero or more.",
    "de": "Stunden müssen eine gültige Zahl von null oder höher sein."
  },
  "Uren per dag vereisen een geldige start- en einddatum.": {
    "en": "Hours per day require valid start and end dates.",
    "de": "Stunden pro Tag erfordern ein gültiges Start- und Enddatum."
  },
  "Uren per persoon per dag": {
    "en": "Hours per person per day",
    "de": "Stunden pro Person und Tag"
  },
  "Verborgen rijen bewust meenemen": {
    "en": "Deliberately include hidden rows",
    "de": "Ausgeblendete Zeilen bewusst einbeziehen"
  },
  "Vier hoeken aanwijzen": {
    "en": "Mark four corners",
    "de": "Vier Ecken markieren"
  },
  "Volgende": {
    "en": "Next",
    "de": "Weiter"
  },
  "Volgende afbeelding controleren": {
    "en": "Check next image",
    "de": "Nächstes Bild prüfen"
  },
  "Volgens kolomkop, anders controleren": {
    "en": "According to the column header; otherwise review",
    "de": "Gemäß Spaltenkopf, andernfalls prüfen"
  },
  "Voor mensuren zijn het aantal personen, uren per persoon per werkdag en het aantal werkdagen nodig.": {
    "en": "Person hours require the number of people, hours per person per working day and number of working days.",
    "de": "Für Personenstunden werden die Anzahl Personen, die Stunden pro Person und Arbeitstag sowie die Anzahl Arbeitstage benötigt."
  },
  "Voorbeeld": {
    "en": "Preview",
    "de": "Vorschau"
  },
  "Voorbeeld controleren": {
    "en": "Review preview",
    "de": "Vorschau prüfen"
  },
  "Voorganger ontbreekt, is dubbelzinnig of verwijst naar de taak zelf.": {
    "en": "The predecessor is missing, ambiguous or refers to the task itself.",
    "de": "Der Vorgänger fehlt, ist mehrdeutig oder verweist auf die Aufgabe selbst."
  },
  "Voorgesteld tabelblok": {
    "en": "Suggested table block",
    "de": "Vorgeschlagener Tabellenblock"
  },
  "Vorige": {
    "en": "Previous",
    "de": "Zurück"
  },
  "Vrij planbord": {
    "en": "Free board",
    "de": "Freie Plantafel"
  },
  "Vul de bedoelde status of afdeling in.": {
    "en": "Enter the intended status or department.",
    "de": "Geben Sie den gewünschten Status oder die Abteilung ein."
  },
  "Vul een geldig getal in met de juiste eenheid en schaal.": {
    "en": "Enter a valid number with the correct unit and scale.",
    "de": "Geben Sie eine gültige Zahl mit der richtigen Einheit und Größenordnung ein."
  },
  "Vul een geldige datum of start- en einddatum voor de kalender in.": {
    "en": "Enter a valid date or start and end dates for the calendar.",
    "de": "Geben Sie ein gültiges Datum oder Start- und Enddaten für den Kalender ein."
  },
  "Vul voor een nieuwe geplande taak start en einde in.": {
    "en": "Enter a start and end for a new scheduled task.",
    "de": "Geben Sie für eine neue geplante Aufgabe Start und Ende ein."
  },
  "Waarde voor status of afdeling": {
    "en": "Value for status or department",
    "de": "Wert für Status oder Abteilung"
  },
  "Weinig contrast: controleer lichte tekst, donkere rasters en mogelijke reflecties.": {
    "en": "Low contrast: check light text, dark grids and possible reflections.",
    "de": "Geringer Kontrast: Prüfen Sie helle Schrift, dunkle Raster und mögliche Spiegelungen."
  },
  "Werkbaar": {
    "en": "Working day",
    "de": "Arbeitstag"
  },
  "Werkbaar / beschikbaar": {
    "en": "Working / available",
    "de": "Arbeitstag / verfügbar"
  },
  "Werkbare dagen": {
    "en": "Working days",
    "de": "Arbeitstage"
  },
  "Werkelijke start": {
    "en": "Actual start",
    "de": "Tatsächlicher Anfang"
  },
  "Werkelijk gereed": {
    "en": "Actual completion date",
    "de": "Tatsächliches Fertigstellungsdatum"
  },
  "Wijzigingen / controle": {
    "en": "Changes / review",
    "de": "Änderungen / Prüfung"
  },
  "Zelf een bereik kiezen": {
    "en": "Choose a range manually",
    "de": "Bereich manuell wählen"
  },
  "bijgewerkt": {
    "en": "updated",
    "de": "aktualisiert"
  },
  "bijwerken": {
    "en": "update",
    "de": "aktualisieren"
  },
  "bronregels": {
    "en": "source rows",
    "de": "Quellzeilen"
  },
  "overslaan": {
    "en": "skip",
    "de": "überspringen"
  },
  "regels": {
    "en": "rows",
    "de": "Zeilen"
  },
  "toegevoegd": {
    "en": "added",
    "de": "hinzugefügt"
  },
  "toevoegen": {
    "en": "add",
    "de": "hinzufügen"
  },
  "verborgen regels": {
    "en": "hidden rows",
    "de": "ausgeblendete Zeilen"
  },
  "Datumgebied, dag/week/maand en de betekenis van alle kleuren gecontroleerd": {
    "en": "Date range, day/week/month and the meaning of every color have been checked",
    "de": "Datumsbereich, Tag/Woche/Monat und die Bedeutung aller Farben geprüft"
  },
  "Koppel de uren aan een expliciete werkdag. Een totaal is niet automatisch dagelijkse beschikbaarheid.": {
    "en": "Map the hours to an explicit working day. A total is not automatically daily availability.",
    "de": "Ordnen Sie die Stunden einem ausdrücklichen Arbeitstag zu. Eine Summe ist nicht automatisch tägliche Verfügbarkeit."
  },
  "Laat CWS voorstellen": {
    "en": "Let CWS suggest",
    "de": "CWS vorschlagen lassen"
  },
  "Wat wil je meenemen?": {
    "en": "What would you like to import?",
    "de": "Was möchten Sie übernehmen?"
  },
  "Werkweekuren horen bij een medewerker en moeten tussen 0 en 24 per dag liggen.": {
    "en": "Working week hours belong to an employee and must be between 0 and 24 per day.",
    "de": "Arbeitswochenstunden gehören zu einem Mitarbeiter und müssen zwischen 0 und 24 pro Tag liegen."
  }
});
})();
