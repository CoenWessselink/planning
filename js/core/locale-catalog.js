/* Authored CWS Planning UI only. Customer values are never dictionary keys. */
(function () {
  "use strict";
  if (!window.CWSLocale) return;
  window.CWSLocale.register({
  "Deelnemers & rechten":{"en": "Participants & permissions", "de": "Teilnehmer & Rechte"},
  "Geavanceerd":{"en": "Advanced", "de": "Erweitert"},
  "Organisatie":{"en": "Organisation", "de": "Organisation"},
  "Resources & Capaciteit":{"en": "Resources & Capacity", "de": "Ressourcen & Kapazität"},
  "Standaardtabellen":{"en": "Reference data", "de": "Stammdaten"},
  "Voorkeuren en aanvullende instellingen":{"en": "Preferences and additional settings", "de": "Voreinstellungen und weitere Einstellungen"},
  "Duur in dagen":{"en": "Duration in days", "de": "Dauer in Tagen"},
  "Aantal personen":{"en": "Number of people", "de": "Personenanzahl"},
  "Uren per persoon per werkdag":{"en": "Hours per person per working day", "de": "Stunden pro Person und Arbeitstag"},
  "Duur en aantallen controleren":{"en": "Review duration and quantities", "de": "Dauer und Mengen prüfen"},
  "Duur is geen mensuur. Uren per persoon worden met het aantal personen en werkbare dagen vermenigvuldigd. Zonder datum blijft het werk ongepland.":{"en": "Duration is separate from person-hours. Hours per person are multiplied by the number of people and working days. Work without dates remains unscheduled.", "de": "Dauer und Personenstunden sind getrennt. Stunden pro Person werden mit der Personenanzahl und den Arbeitstagen multipliziert. Arbeit ohne Datum bleibt ungeplant."},
  "Duur interpreteren":{"en": "Interpret duration", "de": "Dauer interpretieren"},
  "Kies de dagtelling":{"en": "Choose the day count", "de": "Tageszählung wählen"},
  "Werkdagen volgens de bedrijfskalender":{"en": "Working days in the company calendar", "de": "Arbeitstage laut Unternehmenskalender"},
  "Kalenderdagen, inclusief weekend":{"en": "Calendar days, including weekends", "de": "Kalendertage einschließlich Wochenende"},
  "Ik heb de afgeleide datums en mensuren gecontroleerd. Nul dagen betekent een mijlpaal.":{"en": "I have reviewed the derived dates and person-hours. Zero days means a milestone.", "de": "Ich habe die abgeleiteten Termine und Personenstunden geprüft. Null Tage bedeuten einen Meilenstein."},
  "Afgeleide mensuren":{"en": "Calculated person-hours", "de": "Berechnete Personenstunden"},
  "Afgeleide periode":{"en": "Derived date range", "de": "Abgeleiteter Zeitraum"},
  "Duur moet een heel aantal dagen van nul tot 3660 zijn.":{"en": "Duration must be a whole number of days from zero to 3660.", "de": "Die Dauer muss eine ganze Anzahl von Tagen zwischen null und 3660 sein."},
  "Kies of de duur werkdagen volgens de bedrijfskalender of kalenderdagen betekent.":{"en": "Choose whether duration means working days in the company calendar or calendar days.", "de": "Wählen Sie, ob die Dauer Arbeitstage laut Unternehmenskalender oder Kalendertage bedeutet."},
  "De opgegeven duur past niet bij de start- en einddatum. Controleer de bron en de gekozen dagtelling.":{"en": "The duration does not match the start and end dates. Check the source and selected day count.", "de": "Die Dauer passt nicht zum Start- und Enddatum. Prüfen Sie die Quelle und die gewählte Tageszählung."},
  "Het opgegeven begin of einde is gesloten in de bedrijfskalender. Kies bewust een werkbare datum of kalenderdagen.":{"en": "The given start or end is closed in the company calendar. Explicitly choose a working date or calendar days.", "de": "Der angegebene Beginn oder das Ende ist im Unternehmenskalender geschlossen. Wählen Sie bewusst einen Arbeitstag oder Kalendertage."},
  "Een mijlpaal van nul dagen moet op één datum liggen.":{"en": "A zero-day milestone must fall on one date.", "de": "Ein Meilenstein mit null Tagen muss auf ein Datum fallen."},
  "Een mijlpaal heeft geen benodigde werkuren. Controleer duur en uren afzonderlijk.":{"en": "A milestone has no required work hours. Check duration and hours separately.", "de": "Ein Meilenstein hat keine benötigten Arbeitsstunden. Prüfen Sie Dauer und Stunden getrennt."},
  "Vul een heel aantal personen van één of meer in.":{"en": "Enter a whole number of one or more people.", "de": "Geben Sie eine ganze Personenanzahl von mindestens eins ein."},
  "Koppel uren per persoon per werkdag van nul tot 24, of kies die betekenis voor de urenbron.":{"en": "Map hours per person per working day from zero to 24, or select that meaning for the hours source.", "de": "Ordnen Sie null bis 24 Stunden pro Person und Arbeitstag zu oder wählen Sie diese Bedeutung für die Stundenquelle."},
  "Koppel een geldige periode of een bevestigd aantal werkdagen voor de urenberekening.":{"en": "Map a valid date range or a confirmed number of working days for the hours calculation.", "de": "Ordnen Sie einen gültigen Zeitraum oder eine bestätigte Anzahl von Arbeitstagen für die Stundenberechnung zu."},
  "Het brontotaal wijkt af van personen × uren per werkdag × werkdagen. Kies de juiste bronwaarden; het totaal wordt niet stil overschreven.":{"en": "The source total differs from people × hours per working day × working days. Choose the correct source values; the total is not silently overwritten.", "de": "Die Quellsumme weicht von Personen × Stunden pro Arbeitstag × Arbeitstagen ab. Wählen Sie die richtigen Quellwerte; die Summe wird nicht stillschweigend überschrieben."},
  "Controleer en bevestig de voorgestelde datums en berekende mensuren.":{"en": "Review and confirm the proposed dates and calculated person-hours.", "de": "Prüfen und bestätigen Sie die vorgeschlagenen Termine und berechneten Personenstunden."},
  "Kalenders":{"en": "Calendars", "de": "Kalender"},
  "Meer instellingen":{"en": "More settings", "de": "Weitere Einstellungen"},
  "Geavanceerde gegevens en eigen instellingen":{"en": "Advanced records and custom settings", "de": "Erweiterte Daten und eigene Einstellungen"},
  "Deze registraties en eigen indelingen blijven bewaard. Gebruik de onderdelen hierboven voor het dagelijkse beheer.":{"en": "These records and custom layouts are retained. Use the sections above for everyday management.", "de": "Diese Daten und eigenen Ansichten bleiben erhalten. Verwenden Sie die Bereiche oben für die tägliche Verwaltung."},
  "Bedrijfsgegevens en logo":{"en": "Company details and logo", "de": "Firmendaten und Logo"},
  "Afdelingen en teams":{"en": "Departments and teams", "de": "Abteilungen und Teams"},
  "Opdrachtgevers, contacten en adressen":{"en": "Clients, contacts and addresses", "de": "Auftraggeber, Kontakte und Adressen"},
  "Delen & toegang":{"en": "Sharing & access", "de": "Freigabe und Zugriff"},
  "Projectinstellingen":{"en": "Project settings", "de": "Projekteinstellungen"},
  "Kies een afdeling, medewerker of middel":{"en": "Choose a department, employee or resource", "de": "Abteilung, Mitarbeiter oder Ressource auswählen"},
  "Kies een onderdeel":{"en": "Choose an item", "de": "Eintrag auswählen"},
  "Middelen en machines":{"en": "Resources and machines", "de": "Ressourcen und Maschinen"},
  "Dezelfde kalenders bepalen de beschikbaarheid op alle planborden en in Capaciteit.":{"en": "The same calendars determine availability on every planning board and in Capacity.", "de": "Dieselben Kalender bestimmen die Verfügbarkeit auf allen Plantafeln und in Kapazität."},
  "Kalender openen":{"en": "Open calendar", "de": "Kalender öffnen"},
  "Dit onderdeel bestaat niet meer of is niet actief.":{"en": "This item no longer exists or is inactive.", "de": "Dieser Eintrag existiert nicht mehr oder ist inaktiv."},
  "De eigenschappen of kalender zijn ondertussen gewijzigd. Open de kalender opnieuw om de nieuwste gegevens te gebruiken.":{"en": "The properties or calendar have changed. Reopen the calendar to use the latest data.", "de": "Die Eigenschaften oder der Kalender wurden inzwischen geändert. Öffnen Sie den Kalender erneut, um die aktuellen Daten zu verwenden."},
  "Controleer de datums en beschikbare uren. Uren moeten nul of positief zijn.":{"en": "Check the dates and available hours. Hours must be zero or positive.", "de": "Prüfen Sie die Daten und verfügbaren Stunden. Stunden müssen null oder positiv sein."},
  "Afdelingsuren zijn de totale beschikbare mensuren. Leeg gebruikt de som van medewerkers. Sluitingsdagen blokkeren ook de gekoppelde medewerkers en middelen.":{"en": "Department hours are the total available person-hours. Leave blank to use the sum of employees. Closures also block linked people and resources.", "de": "Abteilungsstunden sind die insgesamt verfügbaren Personenstunden. Ein leeres Feld verwendet die Summe der Mitarbeiter. Schließtage sperren auch zugehörige Mitarbeiter und Ressourcen."},
  "Beschikbare uren veranderen geen geplande taakuren. Bedrijfs- en afdelingssluitingen blijven gelden. Exacte werktijden en pauzes blijven bij Beschikbaarheid / onderhoud.":{"en": "Available hours do not change planned task hours. Company and department closures still apply. Exact working times and breaks remain under Availability / maintenance.", "de": "Verfügbare Stunden ändern keine geplanten Aufgabenstunden. Betriebs- und Abteilungsschließungen gelten weiterhin. Genaue Arbeitszeiten und Pausen bleiben unter Verfügbarkeit / Wartung."},
  "Overnemen":{"en": "Inherit", "de": "Übernehmen"},
  "Periode toepassen":{"en": "Apply period", "de": "Zeitraum anwenden"},
  "Wijzigingen worden pas opgeslagen met Opslaan. Klik op een datum om een uitzondering in te stellen.":{"en": "Changes are only saved with Save. Click a date to set an exception.", "de": "Änderungen werden erst mit Speichern gesichert. Klicken Sie auf ein Datum, um eine Ausnahme festzulegen."},
  "Kalender opgeslagen":{"en": "Calendar saved", "de": "Kalender gespeichert"},
  "Deze afdeling is niet beschikbaar volgens de afdelingskalender.":{"en": "This department is unavailable according to its calendar.", "de": "Diese Abteilung ist laut Abteilungskalender nicht verfügbar."},
  "De ingeplande mensuren overschrijden de ingestelde afdelingscapaciteit.":{"en": "The scheduled person-hours exceed the configured department capacity.", "de": "Die geplanten Personenstunden überschreiten die eingestellte Abteilungskapazität."},
  "Dit veld past niet bij dit importdoel. Kies het juiste doel, sla de kolom bewust over of bewaar deze als eigen veld.":{"en": "This field does not fit this import destination. Choose the correct destination, explicitly skip the column or retain it as a custom field.", "de": "Dieses Feld passt nicht zu diesem Importziel. Wählen Sie das richtige Ziel, überspringen Sie die Spalte bewusst oder bewahren Sie sie als eigenes Feld auf."},
  "Deze status is niet eenduidig. Kies een herkenbare status of bewaar de waarde als eigen veld.":{"en": "This status is ambiguous. Choose a recognised status or retain the value as a custom field.", "de": "Dieser Status ist nicht eindeutig. Wählen Sie einen bekannten Status oder bewahren Sie den Wert als eigenes Feld auf."},
  "Afgerond werk wordt niet automatisch heropend. Sla de statuswijziging bewust over of pas de bron aan.":{"en": "Completed work is not reopened automatically. Explicitly skip the status change or correct the source.", "de": "Abgeschlossene Arbeit wird nicht automatisch wieder geöffnet. Überspringen Sie die Statusänderung bewusst oder korrigieren Sie die Quelle."},
  "Eigen velden":{"en": "Custom fields", "de": "Eigene Felder"},

  "Bedrijfscontext gewijzigd.":{"en":"Company context changed.","de":"Unternehmenskontext geändert."},
  "Bordselectie delen":{"en": "Share board selection", "de": "Plantafelauswahl teilen"},
  "Bordnaam":{"en": "Board name", "de": "Plantafelname"},
  "Maak een vaste revisie van deze selectie. De bronplanning blijft gekoppeld aan dezelfde projecten en boekingen.":{"en": "Create a frozen revision of this selection. The source planning stays linked to the same projects and bookings.", "de": "Erstellen Sie eine feste Revision dieser Auswahl. Die Quellplanung bleibt mit denselben Projekten und Buchungen verknüpft."},
  "Momentopname maken":{"en": "Capture selection", "de": "Momentaufnahme erstellen"},
  "Controleer de bordselectie en de gekozen kolommen.":{"en": "Check the board selection and selected columns.", "de": "Prüfen Sie die Plantafelauswahl und die ausgewählten Spalten."},
  "De bronplanning is gewijzigd. Open de actuele planning en maak opnieuw een momentopname.":{"en": "The source planning has changed. Open the current planning and capture it again.", "de": "Die Quellplanung wurde geändert. Öffnen Sie die aktuelle Planung und erstellen Sie erneut eine Momentaufnahme."},
  "Deze bronmomentopname blijft alleen-lezen. Maak een nieuwe momentopname vanuit de planning.":{"en": "This source capture stays read-only. Create a new capture from the planning.", "de": "Diese Quellmomentaufnahme bleibt schreibgeschützt. Erstellen Sie eine neue Momentaufnahme aus der Planung."},

  "Vul beide plandatums in of maak beide leeg om het werk terug te zetten naar Nog in te plannen.":{"en":"Enter both planning dates or clear both to return the work to To schedule.","de":"Geben Sie beide Planungsdaten ein oder leeren Sie beide, um die Arbeit auf Einzuplanen zurückzusetzen."},
  "Startindelingen":{"en":"Starter layouts","de":"Startansichten"},
  "Mijn weergaven":{"en":"My views","de":"Meine Ansichten"},
  "Engineering":{"en":"Engineering","de":"Planung"},
  "Werkplaats":{"en":"Workshop","de":"Werkstatt"},
  "Mijn planning":{"en":"My schedule","de":"Meine Planung"},
  "Weergaven beheren":{"en":"Manage views","de":"Ansichten verwalten"},
  "Vaste datum":{"en":"Fixed date","de":"Festes Datum"},
  "Vandaag als anker":{"en":"Use today as anchor","de":"Heute als Bezugspunkt"},
  "Komende twee weken":{"en":"Next two weeks","de":"Kommende zwei Wochen"},
  "Deze maand":{"en":"This month","de":"Diesen Monat"},
  "Periode bewaren":{"en":"Save period","de":"Zeitraum speichern"},
  "Een relatieve periode beweegt mee wanneer je de weergave later opent. Een vaste datum blijft gelijk.":{"en":"A relative period moves forward when you open the view later. A fixed date stays the same.","de":"Ein relativer Zeitraum verschiebt sich, wenn Sie die Ansicht später öffnen. Ein festes Datum bleibt gleich."},
  "Een bestaande naam wordt bijgewerkt. Alleen je persoonlijke weergave verandert.":{"en":"An existing name is updated. Only your personal view changes.","de":"Ein bestehender Name wird aktualisiert. Nur Ihre persönliche Ansicht ändert sich."},
  "Bewaar maximaal dertig persoonlijke weergaven.":{"en":"Save up to thirty personal views.","de":"Speichern Sie höchstens dreißig persönliche Ansichten."},
  "Hernoem, pas aan of verwijder je eigen weergaven. Wijzigingen worden pas met Opslaan bewaard.":{"en":"Rename, update or remove your own views. Changes are only saved with Save.","de":"Benennen Sie Ihre Ansichten um, passen Sie sie an oder entfernen Sie sie. Änderungen werden erst mit Speichern übernommen."},
  "Huidige weergave overnemen":{"en":"Use current view","de":"Aktuelle Ansicht übernehmen"},
  "Huidige weergave klaargezet":{"en":"Current view prepared","de":"Aktuelle Ansicht vorgemerkt"},
  "Gebruik een unieke naam voor elke weergave.":{"en":"Use a unique name for each view.","de":"Verwenden Sie für jede Ansicht einen eindeutigen Namen."},
  "Er is geen unieke passende afdeling ingericht. Deze indeling toont het toegestane werk zonder afdelingsfilter.":{"en":"No single matching department is configured. This layout shows permitted work without a department filter.","de":"Es ist keine eindeutig passende Abteilung eingerichtet. Diese Ansicht zeigt erlaubte Arbeiten ohne Abteilungsfilter."},
  "Laat CWS voorstellen":{"en":"Let CWS suggest","de":"CWS vorschlagen lassen"},
  "Doel voor dit werkblad of tabelblok":{"en":"Destination for this sheet or table block","de":"Ziel für dieses Arbeitsblatt oder diesen Tabellenblock"},
  "Importeer een vrij bord afzonderlijk van projecten, taken en resources.":{"en":"Import a free board separately from projects, tasks and resources.","de":"Importieren Sie ein freies Planboard getrennt von Projekten, Aufgaben und Ressourcen."},
  "Meerdere fasen komen overeen. Maak de fasenaam uniek.":{"en":"Multiple phases match. Make the phase name unique.","de":"Mehrere Phasen stimmen überein. Verwenden Sie einen eindeutigen Phasennamen."},
  "Kies een ondersteund importdoel.":{"en":"Choose a supported import destination.","de":"Wählen Sie ein unterstütztes Importziel."},
  "Deze veldkoppeling is niet toegestaan.":{"en":"This field mapping is not allowed.","de":"Diese Feldzuordnung ist nicht erlaubt."},
  "Gebruik een geldig celbereik, bijvoorbeeld A1:H40.":{"en":"Use a valid cell range, for example A1:H40.","de":"Verwenden Sie einen gültigen Zellbereich, zum Beispiel A1:H40."},
  "Controleer deze totaalregel of aantekening en kies bewust of je deze overslaat.":{"en":"Check this total row or note and explicitly choose whether to skip it.","de":"Prüfen Sie diese Summenzeile oder Notiz und entscheiden Sie bewusst, ob Sie sie überspringen."},
  "Hier begint een andere tabel. Kies het juiste bereik of bekijk de tabelblokken afzonderlijk.":{"en":"A different table starts here. Choose the correct range or review the table blocks separately.","de":"Hier beginnt eine andere Tabelle. Wählen Sie den richtigen Bereich oder prüfen Sie die Tabellenblöcke einzeln."},
  "Koppel de onbekende kolommen of bevestig dat je deze overslaat.":{"en":"Map the unknown columns or confirm that you are skipping them.","de":"Ordnen Sie die unbekannten Spalten zu oder bestätigen Sie, dass Sie sie überspringen."},
  "Controleer de regels boven de koprij voordat je deze overslaat.":{"en":"Check the rows above the header before skipping them.","de":"Prüfen Sie die Zeilen über der Kopfzeile, bevor Sie sie überspringen."},
  "Dekkingsrapport":{"en":"Coverage report","de":"Abdeckungsbericht"},
  "herhaalde koprijen":{"en":"repeated header rows","de":"wiederholte Kopfzeilen"},
  "verborgen rijen overgeslagen":{"en":"hidden rows skipped","de":"ausgeblendete Zeilen übersprungen"},
  "regels boven de koprij gecontroleerd en bewust overslaan":{"en":"rows above the header checked and explicitly skipped","de":"Zeilen über der Kopfzeile geprüft und bewusst übersprungen"},
  "Kolom bewust overslaan":{"en":"Explicitly skip column","de":"Spalte bewusst überspringen"},
  "Rij bewust overslaan":{"en":"Explicitly skip row","de":"Zeile bewusst überspringen"},
  "Andere tabelkop":{"en":"Different table header","de":"Andere Tabellenkopfzeile"},
  "Oriëntatie":{"en":"Orientation","de":"Ausrichtung"},
  "Regels onder elkaar":{"en":"Records in rows","de":"Datensätze untereinander"},
  "Regels naast elkaar (transponeren)":{"en":"Records in columns (transpose)","de":"Datensätze nebeneinander (transponieren)"},
  "Celbereik, optioneel":{"en":"Cell range, optional","de":"Zellbereich, optional"},
  "Indeling toepassen":{"en":"Apply layout","de":"Aufteilung anwenden"},
  "mogelijke tabelblokken gevonden":{"en":"possible table blocks found","de":"mögliche Tabellenblöcke gefunden"},
  "Tabelblokken afzonderlijk bekijken":{"en":"Review table blocks separately","de":"Tabellenblöcke einzeln prüfen"},
  "Gedeeltelijk ingepland":{"en":"Partly scheduled","de":"Teilweise eingeplant"},
  "Volledig ingepland":{"en":"Fully scheduled","de":"Vollständig eingeplant"},
  "Uren niet ingesteld":{"en":"Hours not set","de":"Stunden nicht festgelegt"},
  "Deadline":{"en":"Deadline","de":"Frist"},
  "Bestaande datum, inzet, voortgang of vergrendeling blijft bij het bronproject.":{"en":"Existing dates, assignments, progress or locks remain with the source project.","de":"Bestehende Datumsangaben, Einsätze, Fortschritt oder Sperren bleiben beim Quellprojekt."},
  "Stel de taakuren eerst expliciet in.":{"en":"Set the task hours explicitly first.","de":"Legen Sie zuerst die Aufgabenstunden ausdrücklich fest."},
  "Bestaande inzet of gereed werk blijft bij het bronproject.":{"en":"Existing assignments or completed work remain with the source project.","de":"Bestehende Einsätze oder abgeschlossene Arbeiten bleiben beim Quellprojekt."},
  "Stel de werkitemuren eerst expliciet in.":{"en":"Set the work item's hours explicitly first.","de":"Legen Sie zuerst die Stunden des Arbeitselements ausdrücklich fest."},
  "Bestaande losse datumboekingen blijven gereserveerd.":{"en":"Existing separate dated bookings remain reserved.","de":"Bestehende separate Datumsbuchungen bleiben reserviert."},
  "Slim importeren":{"en":"Smart import","de":"Intelligenter Import"},
  "Vorige":{"en":"Back","de":"Zurück"},
  "Kies een bestand of plak cellen.":{"en":"Choose a file or paste cells.","de":"Wählen Sie eine Datei oder fügen Sie Zellen ein."},
  "Je hebt geen rechten voor dit importdoel.":{"en":"You do not have permission for this import destination.","de":"Sie haben keine Berechtigung für dieses Importziel."},
  "Kies één werkblad voor een vrij planbord.":{"en":"Choose one sheet for a free board.","de":"Wählen Sie ein Arbeitsblatt für ein freies Planboard."},
  "Selecteer minstens één werkblad.":{"en":"Select at least one sheet.","de":"Wählen Sie mindestens ein Arbeitsblatt."},
  "Het Ganttvoorbeeld kon niet worden geladen.":{"en":"The Gantt preview could not be loaded.","de":"Die Gantt-Vorschau konnte nicht geladen werden."},
  "Ganttvoorbeeld laden…":{"en":"Loading Gantt preview…","de":"Gantt-Vorschau wird geladen…"},
  "Geen projecttaken in dit voorbeeld.":{"en":"No project tasks in this preview.","de":"Keine Projektaufgaben in dieser Vorschau."},
  "Dit is een voorbeeld. Er worden nog geen gegevens opgeslagen.":{"en":"This is a preview. No data is saved yet.","de":"Dies ist eine Vorschau. Es werden noch keine Daten gespeichert."},
  "Importeer eerst om de definitieve planning af te drukken.":{"en":"Import first to print the final schedule.","de":"Importieren Sie zuerst, um die endgültige Planung zu drucken."},
  "Brongegevens aanpassen":{"en":"Edit source data","de":"Quelldaten bearbeiten"},
  "regels":{"en":"rows","de":"Zeilen"},
  "Kolomindeling van deze afbeelding gecontroleerd":{"en":"Column layout of this image checked","de":"Spaltenaufteilung dieses Bildes geprüft"},
  "Volgende":{"en":"Next","de":"Weiter"},
  "Bron gecontroleerd":{"en":"Source checked","de":"Quelle geprüft"},
  "Opnieuw controleren":{"en":"Check again","de":"Erneut prüfen"},
  "Importdoel":{"en":"Import destination","de":"Importziel"},
  "Toevoegen en bijwerken":{"en":"Add and update","de":"Hinzufügen und aktualisieren"},
  "Uren interpreteren":{"en":"Interpret hours","de":"Stunden interpretieren"},
  "Volgens kolomkop, anders controleren":{"en":"Use the column heading; otherwise check","de":"Spaltenüberschrift verwenden, andernfalls prüfen"},
  "Totaal uren":{"en":"Total hours","de":"Gesamtstunden"},
  "Soort resource zonder bronkolom":{"en":"Resource type when no source column exists","de":"Ressourcenart ohne Quellspalte"},
  "Jaar voor weeknummers en korte datums":{"en":"Year for week numbers and short dates","de":"Jahr für Kalenderwochen und kurze Datumsangaben"},
  "Dit jaar is juist":{"en":"This year is correct","de":"Dieses Jahr ist richtig"},
  "Verborgen rijen bewust meenemen":{"en":"Explicitly include hidden rows","de":"Ausgeblendete Zeilen bewusst einbeziehen"},
  "Projectkoppen boven taken als groep gebruiken":{"en":"Use project headings above tasks as groups","de":"Projektüberschriften über Aufgaben als Gruppen verwenden"},
  "Nieuwe resources bewust aanmaken, zonder account of uitnodiging":{"en":"Explicitly create new resources, without an account or invitation","de":"Neue Ressourcen bewusst anlegen, ohne Konto oder Einladung"},
  "Importeer Excel, CSV of een afbeelding, of plak cellen. Je controleert eerst het resultaat.":{"en":"Import Excel, CSV or an image, or paste cells. Check the result first.","de":"Importieren Sie Excel, CSV oder ein Bild oder fügen Sie Zellen ein. Prüfen Sie zuerst das Ergebnis."},
  "Bestanden toevoegen":{"en":"Add files","de":"Dateien hinzufügen"},
  "Foto maken of kiezen":{"en":"Take or choose a photo","de":"Foto aufnehmen oder auswählen"},
  "Cellen plakken":{"en":"Paste cells","de":"Zellen einfügen"},
  "Kopieer cellen inclusief kolomkoppen uit Excel":{"en":"Copy cells including column headings from Excel","de":"Kopieren Sie Zellen mit Spaltenüberschriften aus Excel"},
  "Geplakte cellen gebruiken":{"en":"Use pasted cells","de":"Eingefügte Zellen verwenden"},
  "Excel en CSV: maximaal 10 MB per bestand. Foto’s: maximaal 10 afbeeldingen, elk 12 MB en 20 megapixels.":{"en":"Excel and CSV: up to 10 MB per file. Photos: up to 10 images, each 12 MB and 20 megapixels.","de":"Excel und CSV: maximal 10 MB pro Datei. Fotos: maximal 10 Bilder mit jeweils 12 MB und 20 Megapixeln."},
  "Macro’s worden niet uitgevoerd. Formules worden als opgeslagen waarde gelezen. Fotoherkenning gebeurt op dit apparaat. Je controleert onduidelijke tekst vóór de import.":{"en":"Macros are not executed. Formulas are read as saved values. Photo recognition runs on this device. Check unclear text before importing.","de":"Makros werden nicht ausgeführt. Formeln werden als gespeicherte Werte gelesen. Die Fotoerkennung erfolgt auf diesem Gerät. Prüfen Sie unklaren Text vor dem Import."},
  "Bestand lezen…":{"en":"Reading file…","de":"Datei wird gelesen…"},
  "Plak eerst cellen.":{"en":"Paste cells first.","de":"Fügen Sie zuerst Zellen ein."},
  "Koprij":{"en":"Header row","de":"Kopfzeile"},
  "Opgeslagen importprofiel":{"en":"Saved import profile","de":"Gespeichertes Importprofil"},
  "Kies een passend bedrijfsprofiel":{"en":"Choose a matching company profile","de":"Wählen Sie ein passendes Firmenprofil"},
  "Bronkolom":{"en":"Source column","de":"Quellspalte"},
  "Voorbeeld":{"en":"Preview","de":"Vorschau"},
  "CWS-veld":{"en":"CWS field","de":"CWS-Feld"},
  "Herkenning":{"en":"Recognition","de":"Erkennung"},
  "Overslaan":{"en":"Skip","de":"Überspringen"},
  "Eigen veld":{"en":"Custom field","de":"Eigenes Feld"},
  "Importprofiel bewaren als":{"en":"Save import profile as","de":"Importprofil speichern unter"},
  "Alleen bedrijfsbeheerder":{"en":"Company administrators only","de":"Nur Firmenadministratoren"},
  "Optioneel, voor dit bedrijf":{"en":"Optional, for this company","de":"Optional, für diese Firma"},
  "toevoegen":{"en":"add","de":"hinzufügen"},
  "bijwerken":{"en":"update","de":"aktualisieren"},
  "overslaan":{"en":"skip","de":"überspringen"},
  "Los de fouten op of deselecteer de betreffende regels.":{"en":"Resolve the errors or deselect the affected rows.","de":"Beheben Sie die Fehler oder wählen Sie die betroffenen Zeilen ab."},
  "Kies welke velden worden bijgewerkt":{"en":"Choose which fields to update","de":"Wählen Sie die zu aktualisierenden Felder"},
  "Lege bronwaarde wissen":{"en":"Clear values when the source is empty","de":"Werte bei leerer Quelle löschen"},
  "Lege broncellen behouden bestaande waarden.":{"en":"Empty source cells preserve existing values.","de":"Leere Quellzellen behalten bestehende Werte bei."},
  "Controleer de wijzigingen hieronder. Importeren slaat de geselecteerde gegevens als één actie op.":{"en":"Check the changes below. Import saves the selected data as one action.","de":"Prüfen Sie die folgenden Änderungen. Der Import speichert die ausgewählten Daten als eine Aktion."},
  "Deze pagina selecteren":{"en":"Select this page","de":"Diese Seite auswählen"},
  "Deze pagina overslaan":{"en":"Skip this page","de":"Diese Seite überspringen"},
  "Resultaat":{"en":"Result","de":"Ergebnis"},
  "Wijzigingen / controle":{"en":"Changes / checks","de":"Änderungen / Prüfung"},
  "Project koppelen":{"en":"Link project","de":"Projekt zuordnen"},
  "Oud en nieuw":{"en":"Old and new","de":"Alt und neu"},
  "Bestaand":{"en":"Existing","de":"Bestehend"},
  "Ganttvoorbeeld bekijken":{"en":"View Gantt preview","de":"Gantt-Vorschau anzeigen"},
  "Dit profiel past niet bij de bronstructuur.":{"en":"This profile does not match the source structure.","de":"Dieses Profil passt nicht zur Quellstruktur."},
  "Importeren is niet gelukt.":{"en":"Import failed.","de":"Der Import ist fehlgeschlagen."},
  "De import is lokaal bewaard, maar nog niet centraal bevestigd. Kies Opnieuw opslaan.":{"en":"The import is saved locally but not yet confirmed centrally. Choose Save again.","de":"Der Import wurde lokal gespeichert, aber noch nicht zentral bestätigt. Wählen Sie Erneut speichern."},
  "Import centraal opgeslagen.":{"en":"Import saved centrally.","de":"Import zentral gespeichert."},
  "toegevoegd":{"en":"added","de":"hinzugefügt"},
  "bijgewerkt":{"en":"updated","de":"aktualisiert"},
  "Deze import terugdraaien":{"en":"Undo this import","de":"Diesen Import rückgängig machen"},
  "Gegevens openen":{"en":"Open data","de":"Daten öffnen"},
  "Import teruggedraaid en centraal opgeslagen.":{"en":"Import undone and saved centrally.","de":"Import rückgängig gemacht und zentral gespeichert."},
  "Herstel is nog niet centraal bevestigd. Probeer opnieuw op te slaan.":{"en":"The restore is not yet confirmed centrally. Try saving again.","de":"Die Wiederherstellung ist noch nicht zentral bestätigt. Versuchen Sie erneut zu speichern."},
  "Originele bronafbeelding":{"en":"Original source image","de":"Originales Quellbild"},
  "Controleer de gemarkeerde tekst in de bron. Onduidelijke waarden kun je in de tabel aanpassen.":{"en":"Check the highlighted source text. Correct unclear values in the table.","de":"Prüfen Sie den markierten Quelltext. Korrigieren Sie unklare Werte in der Tabelle."},
  "Afbeelding / foto herkennen":{"en":"Recognize image / photo","de":"Bild / Foto erkennen"},
  "Herkenning gebeurt op dit apparaat. Je controleert de tekst en de planning vóór het importeren.":{"en":"Recognition runs on this device. Check the text and schedule before importing.","de":"Die Erkennung erfolgt auf diesem Gerät. Prüfen Sie Text und Planung vor dem Import."},
  "Gebruik scherpe beelden met complete kolomkoppen. Handschrift, kleine tekst en reflecties kunnen extra correctie vereisen.":{"en":"Use sharp images with complete column headings. Handwriting, small text and reflections may require extra corrections.","de":"Verwenden Sie scharfe Bilder mit vollständigen Spaltenüberschriften. Handschrift, kleine Schrift und Spiegelungen können zusätzliche Korrekturen erfordern."},
  "90° draaien":{"en":"Rotate 90°","de":"Um 90° drehen"},
  "Vier hoeken aanwijzen":{"en":"Mark four corners","de":"Vier Ecken markieren"},
  "Uitsnede herstellen":{"en":"Reset crop","de":"Ausschnitt zurücksetzen"},
  "Uitsnede in procenten":{"en":"Crop in percentages","de":"Ausschnitt in Prozent"},
  "Deze afbeelding herkennen":{"en":"Recognize this image","de":"Dieses Bild erkennen"},
  "Hoeken gekozen":{"en":"Corners selected","de":"Ecken ausgewählt"},
  "Klik linksboven, rechtsboven, rechtsonder en linksonder op het document.":{"en":"Click the document's top left, top right, bottom right and bottom left corners.","de":"Klicken Sie auf die Ecken des Dokuments: oben links, oben rechts, unten rechts und unten links."},
  "Afbeelding herkennen…":{"en":"Recognizing image…","de":"Bild wird erkannt…"},
  "Volgende afbeelding controleren":{"en":"Check next image","de":"Nächstes Bild prüfen"},
  "Werkstatus":{"en":"Work status","de":"Arbeitsstatus"},
  "Alle werkstatussen":{"en":"All work statuses","de":"Alle Arbeitsstatus"},
  "Behandelaar":{"en":"Assignee","de":"Zuständig"},
  "Alle behandelaars":{"en":"All assignees","de":"Alle Zuständigen"},
  "+ Werkitem":{"en":"+ Work item","de":"+ Arbeitselement"},
  "Eigen kolom":{"en":"Custom column","de":"Eigene Spalte"},
  "CSV":{"en":"CSV","de":"CSV"},
  "Nog toewijzen":{"en":"To assign","de":"Noch zuzuweisen"},
  "mensuren":{"en":"person-hours","de":"Personenstunden"},
  "Gegevens":{"en":"Details","de":"Details"},
  "Inplannen":{"en":"Schedule","de":"Einplanen"},
  "Project splitsen":{"en":"Split project","de":"Projekt aufteilen"},
  "Kolom beheren":{"en":"Manage column","de":"Spalte verwalten"},
  "Volgorde en werkstatus leggen geen datum of capaciteit vast. Inplannen maakt een gekoppelde datumboeking.":{"en":"Sequence and work status do not set dates or book capacity. Scheduling creates a linked dated booking.","de":"Reihenfolge und Arbeitsstatus legen weder Datum noch Kapazität fest. Einplanen erstellt eine verknüpfte Datumsbuchung."},
  "Geen werkzaamheden binnen deze selectie.":{"en":"No work within this selection.","de":"Keine Arbeiten in dieser Auswahl."},
  "Je hebt geen bewerkrechten.":{"en":"You do not have editing permission.","de":"Sie haben keine Bearbeitungsrechte."},
  "De wijziging is lokaal bewaard, maar nog niet centraal bevestigd.":{"en":"The change is saved locally but not yet confirmed centrally.","de":"Die Änderung wurde lokal gespeichert, aber noch nicht zentral bestätigt."},
  "Werkitemgegevens":{"en":"Work item details","de":"Details zum Arbeitselement"},
  "Werkitemnaam":{"en":"Work item name","de":"Name des Arbeitselements"},
  "Behandelaar / volgorde bij resource":{"en":"Assignee / sequence at resource","de":"Zuständig / Reihenfolge bei Ressource"},
  "Benodigde mensuren":{"en":"Required person-hours","de":"Benötigte Personenstunden"},
  "Werkitem toevoegen":{"en":"Add work item","de":"Arbeitselement hinzufügen"},
  "Benodigde mensuren, optioneel":{"en":"Required person-hours, optional","de":"Benötigte Personenstunden, optional"},
  "Kolomnaam":{"en":"Column name","de":"Spaltenname"},
  "Soort kolom":{"en":"Column kind","de":"Spaltenart"},
  "Veldtype":{"en":"Field type","de":"Feldtyp"},
  "Waarde bewaren bij":{"en":"Store value on","de":"Wert speichern bei"},
  "Werkitem":{"en":"Work item","de":"Arbeitselement"},
  "Keuzewaarden, één per regel":{"en":"Choices, one per line","de":"Auswahlwerte, einer pro Zeile"},
  "Gegevensbron":{"en":"Data source","de":"Datenquelle"},
  "Kolom actief voor dit bedrijf":{"en":"Column active for this company","de":"Spalte für diese Firma aktiv"},
  "Een gegevensveld leest dezelfde bron. Berekende totalen blijven alleen-lezen.":{"en":"A data field reads the same source. Calculated totals remain read-only.","de":"Ein Datenfeld liest dieselbe Quelle. Berechnete Summen bleiben schreibgeschützt."},
  "Alleen een beheerder kan kolommen definiëren.":{"en":"Only an administrator can define columns.","de":"Nur ein Administrator kann Spalten definieren."},
  "De velddefinitie voor dit bedrijf aanpassen? Waarden blijven behouden; passende waarden worden omgezet naar het gekozen type. Gekoppelde brongegevens worden niet verwijderd.":{"en":"Change this company's field definition? Values are preserved; compatible values are converted to the selected type. Linked source data is not deleted.","de":"Die Felddefinition dieser Firma ändern? Werte bleiben erhalten; passende Werte werden in den gewählten Typ umgewandelt. Verknüpfte Quelldaten werden nicht gelöscht."},
  "Zichtbaarheid, breedte en volgorde zijn persoonlijk. Velddefinities gelden voor het bedrijf.":{"en":"Visibility, width and order are personal. Field definitions apply to the company.","de":"Sichtbarkeit, Breite und Reihenfolge sind persönlich. Felddefinitionen gelten für die Firma."},
  "Kolom naar links":{"en":"Move column left","de":"Spalte nach links"},
  "Kolom naar rechts":{"en":"Move column right","de":"Spalte nach rechts"},
  "Veld beheren":{"en":"Manage field","de":"Feld verwalten"},
  "Standaardkolommen herstellen":{"en":"Restore default columns","de":"Standardspalten wiederherstellen"},
  "Gearchiveerde kolommen":{"en":"Archived columns","de":"Archivierte Spalten"},
  "Laat minstens één kolom zichtbaar.":{"en":"Keep at least one column visible.","de":"Lassen Sie mindestens eine Spalte sichtbar."},
  "Werk zonder datum is niet als capaciteit geboekt.":{"en":"Undated work is not booked as capacity.","de":"Arbeit ohne Datum ist nicht als Kapazität gebucht."},
  "Versie":{"en":"Version","de":"Version"},
  "werkitems":{"en":"work items","de":"Arbeitselemente"},
  "De huidige filters, kolommen en versie blijven behouden. Vrije actietekst wordt niet uitgevoerd.":{"en":"The current filters, columns and version are retained. Free action text is not executed.","de":"Die aktuellen Filter, Spalten und die Version bleiben erhalten. Freier Aktionstext wird nicht ausgeführt."},
  "Sla de bestaande wijzigingen eerst centraal op.":{"en":"Save the existing changes centrally first.","de":"Speichern Sie die bestehenden Änderungen zuerst zentral."},
  "nieuw deel":{"en":"new part","de":"neuer Teil"},
  "Deelomschrijving, optioneel":{"en":"Part description, optional","de":"Teilbeschreibung, optional"},
  "Het nieuwe deel krijgt status In te plannen. Bestaande datumboekingen en historie blijven bij het bronproject. Nieuwe taken starten zonder datum, inzet of oude afhankelijkheden.":{"en":"The new part gets status To schedule. Existing dated bookings and history stay with the source project. New tasks start without dates, assignments or old dependencies.","de":"Der neue Teil erhält den Status Einzuplanen. Bestehende Datumsbuchungen und Historie bleiben beim Quellprojekt. Neue Aufgaben beginnen ohne Datum, Einsatz oder alte Abhängigkeiten."},
  "Opdrachtgever en locatie worden overgenomen voor zover aanwezig.":{"en":"Customer and location are copied where available.","de":"Auftraggeber und Standort werden übernommen, soweit vorhanden."},
  "Percentage van open werk":{"en":"Percentage of open work","de":"Prozentsatz offener Arbeit"},
  "Splitsen en opslaan":{"en":"Split and save","de":"Aufteilen und speichern"},
  "origineel":{"en":"original","de":"ursprünglich"},
  "bestaande boekingen":{"en":"existing bookings","de":"bestehende Buchungen"},
  "revisies blijven behouden":{"en":"revisions are preserved","de":"Revisionen bleiben erhalten"},
  "Uren naar nieuw deel":{"en":"Hours to new part","de":"Stunden zum neuen Teil"},
  "De bron kon niet worden vernieuwd.":{"en":"The source could not be refreshed.","de":"Die Quelle konnte nicht aktualisiert werden."},
  "Bron vernieuwd. Je invoer is behouden. Controleer de nieuwe verdeling voordat je opslaat.":{"en":"Source refreshed. Your input is retained. Check the new distribution before saving.","de":"Quelle aktualisiert. Ihre Eingaben bleiben erhalten. Prüfen Sie die neue Verteilung vor dem Speichern."},
  "De bedrijfskeuze is gewijzigd. Open het project opnieuw.":{"en":"The selected company has changed. Reopen the project.","de":"Die Firmenauswahl wurde geändert. Öffnen Sie das Projekt erneut."},
  "Project wordt gesplitst…":{"en":"Splitting project…","de":"Projekt wird aufgeteilt…"},
  "Splitsen is niet gelukt.":{"en":"Splitting failed.","de":"Die Aufteilung ist fehlgeschlagen."},
  "Gesplitst en centraal opgeslagen.":{"en":"Split and saved centrally.","de":"Aufgeteilt und zentral gespeichert."},
  "De oorspronkelijke urenverdeling herstellen en dit ongewijzigde projectdeel verwijderen?":{"en":"Restore the original hour distribution and delete this unchanged project part?","de":"Die ursprüngliche Stundenverteilung wiederherstellen und diesen unveränderten Projektteil löschen?"},
  "Projectgegevens centraal opgeslagen.":{"en":"Project details saved centrally.","de":"Projektdaten zentral gespeichert."},
  "Planningweergave en zoom":{"en":"Planning view and zoom","de":"Planungsansicht und Zoom"},
  "Assen wisselen":{"en":"Swap axes","de":"Achsen tauschen"},
  "Zoom":{"en":"Zoom","de":"Zoom"},
  "Tijdas slepen of assen wisselen":{"en":"Drag time axis or swap axes","de":"Zeitachse ziehen oder Achsen tauschen"},
  "Tijdas":{"en":"Time axis","de":"Zeitachse"},
  "Open een groep of kies een resource om hier te plannen.":{"en":"Open a group or choose a resource to plan here.","de":"Öffnen Sie eine Gruppe oder wählen Sie eine Ressource, um hier zu planen."},
  "Controleer de gemarkeerde waarde aan de hand van de bronafbeelding.":{"en":"Check the highlighted value against the source image.","de":"Prüfen Sie den markierten Wert anhand des Quellbildes."},
  "Controleer de kolomindeling van deze afbeelding.":{"en":"Check the column layout of this image.","de":"Prüfen Sie die Spaltenaufteilung dieses Bildes."},
  "Kies het soort resource: medewerker, middel, machine, voertuig of werkplek.":{"en":"Choose the resource type: employee, equipment, machine, vehicle or workplace.","de":"Wählen Sie die Ressourcenart: Mitarbeiter, Betriebsmittel, Maschine, Fahrzeug oder Arbeitsplatz."},
  "Een CWS-veld is aan meerdere kolommen gekoppeld. Kies één bronkolom.":{"en":"A CWS field is linked to multiple columns. Choose one source column.","de":"Ein CWS-Feld ist mehreren Spalten zugeordnet. Wählen Sie eine Quellspalte."},
  "Uren per dag vereisen een geldige start- en einddatum.":{"en":"Hours per day require valid start and end dates.","de":"Stunden pro Tag erfordern gültige Start- und Enddaten."},
  "Bevestig het jaar bij weeknummers en korte datums.":{"en":"Confirm the year for week numbers and short dates.","de":"Bestätigen Sie das Jahr für Kalenderwochen und kurze Datumsangaben."},
  "Ongeldige datum. Gebruik dag-maand-jaar of jaar-maand-dag.":{"en":"Invalid date. Use day-month-year or year-month-day.","de":"Ungültiges Datum. Verwenden Sie Tag-Monat-Jahr oder Jahr-Monat-Tag."},
  "Uren moeten een geldig getal van nul of hoger zijn.":{"en":"Hours must be a valid number of zero or more.","de":"Stunden müssen eine gültige Zahl von null oder mehr sein."},
  "Kies of de uren per dag of een totaal zijn.":{"en":"Choose whether hours are per day or a total.","de":"Wählen Sie, ob die Stunden pro Tag oder insgesamt gelten."},
  "Einddatum ligt vóór de startdatum.":{"en":"The end date is before the start date.","de":"Das Enddatum liegt vor dem Startdatum."},
  "Bevestig de projectgroep boven deze taak.":{"en":"Confirm the project group above this task.","de":"Bestätigen Sie die Projektgruppe über dieser Aufgabe."},
  "Dezelfde identiteit komt dubbel voor in de bron.":{"en":"The same identity occurs more than once in the source.","de":"Dieselbe Identität kommt in der Quelle mehrfach vor."},
  "Projectnaam of projectnummer ontbreekt.":{"en":"Project name or number is missing.","de":"Projektname oder Projektnummer fehlt."},
  "Taaknaam ontbreekt.":{"en":"Task name is missing.","de":"Aufgabenname fehlt."},
  "Naam van medewerker of middel ontbreekt.":{"en":"Employee or equipment name is missing.","de":"Name des Mitarbeiters oder Betriebsmittels fehlt."},
  "Meerdere projecten komen overeen. Kies het bedoelde project.":{"en":"Multiple projects match. Choose the intended project.","de":"Mehrere Projekte stimmen überein. Wählen Sie das gewünschte Projekt."},
  "Koppel deze taak aan een bestaand project.":{"en":"Link this task to an existing project.","de":"Ordnen Sie diese Aufgabe einem bestehenden Projekt zu."},
  "Meerdere taken komen overeen. Gebruik een unieke taak-ID.":{"en":"Multiple tasks match. Use a unique task ID.","de":"Mehrere Aufgaben stimmen überein. Verwenden Sie eine eindeutige Aufgaben-ID."},
  "Vul voor een nieuwe geplande taak start en einde in.":{"en":"Enter start and end dates for a new scheduled task.","de":"Geben Sie Start und Ende für eine neue geplante Aufgabe ein."},
  "Deze periode bevat geen werkbare dagen.":{"en":"This period contains no working days.","de":"Dieser Zeitraum enthält keine Arbeitstage."},
  "Voorganger ontbreekt, is dubbelzinnig of verwijst naar de taak zelf.":{"en":"A predecessor is missing, ambiguous or refers to the task itself.","de":"Ein Vorgänger fehlt, ist mehrdeutig oder verweist auf die Aufgabe selbst."},
  "De voorgangers vormen een kring.":{"en":"The predecessors form a cycle.","de":"Die Vorgänger bilden einen Zyklus."},
  "Meerdere medewerkers of middelen komen overeen.":{"en":"Multiple employees or equipment records match.","de":"Mehrere Mitarbeiter oder Betriebsmittel stimmen überein."},
  "Bevestig het bewust aanmaken van nieuwe resources.":{"en":"Confirm the deliberate creation of new resources.","de":"Bestätigen Sie das bewusste Anlegen neuer Ressourcen."},
  "Het e-mailadres is ongeldig.":{"en":"The email address is invalid.","de":"Die E-Mail-Adresse ist ungültig."},
  "De betreffende gegevens zijn gewijzigd. Controleer het voorbeeld opnieuw.":{"en":"The affected data has changed. Check the preview again.","de":"Die betroffenen Daten wurden geändert. Prüfen Sie die Vorschau erneut."},
  "Een aanhalingsteken in de geplakte cellen is niet afgesloten.":{"en":"A quote in the pasted cells is not closed.","de":"Ein Anführungszeichen in den eingefügten Zellen ist nicht geschlossen."},
  "De bron overschrijdt de importlimiet.":{"en":"The source exceeds the import limit.","de":"Die Quelle überschreitet das Importlimit."},
  "Het importvoorstel bevat nog fouten.":{"en":"The import proposal still contains errors.","de":"Der Importvorschlag enthält noch Fehler."},
  "Het bronproject bestaat niet meer.":{"en":"The source project no longer exists.","de":"Das Quellprojekt existiert nicht mehr."},
  "Controleer de bronuren per afdeling.":{"en":"Check the source hours per department.","de":"Prüfen Sie die Quellstunden je Abteilung."},
  "Deze verdeling ondersteunt alleen de bestaande urenbron; verdeel middelenhoeveelheden afzonderlijk.":{"en":"This distribution supports only the existing hour source; distribute equipment quantities separately.","de":"Diese Verteilung unterstützt nur die bestehende Stundenquelle; verteilen Sie Betriebsmittelmengen separat."},
  "Projecttotaal en afdelingsuren verschillen. Corrigeer die bron eerst.":{"en":"The project total and department hours differ. Correct that source first.","de":"Projektsumme und Abteilungsstunden weichen ab. Korrigieren Sie zuerst diese Quelle."},
  "Stel eerst de benodigde projecturen in; onbekende uren worden niet als nul verdeeld.":{"en":"Set the required project hours first; unknown hours are not distributed as zero.","de":"Legen Sie zuerst die benötigten Projektstunden fest; unbekannte Stunden werden nicht als null verteilt."},
  "De taakuren overschrijden de projecturen van een afdeling. Controleer de urenbron eerst.":{"en":"Task hours exceed a department's project hours. Check the hour source first.","de":"Die Aufgabenstunden überschreiten die Projektstunden einer Abteilung. Prüfen Sie zuerst die Stundenquelle."},
  "Koppel de taakuren aan dezelfde afdelingsbron als het projectbudget.":{"en":"Link task hours to the same department source as the project budget.","de":"Ordnen Sie die Aufgabenstunden derselben Abteilungsquelle wie das Projektbudget zu."},
  "Vul een unieke naam, nummer en geldige urenverdeling in.":{"en":"Enter a unique name, number and valid hour distribution.","de":"Geben Sie einen eindeutigen Namen, eine Nummer und eine gültige Stundenverteilung ein."},
  "Kies een overdracht groter dan nul, zonder dubbele bronregels.":{"en":"Choose a transfer greater than zero, without duplicate source rows.","de":"Wählen Sie eine Übertragung größer als null, ohne doppelte Quellzeilen."},
  "Deze bewerkingsidentiteit hoort bij een andere verdeling.":{"en":"This operation identity belongs to a different distribution.","de":"Diese Vorgangsidentität gehört zu einer anderen Verteilung."},
  "De gekozen overdracht is groter dan het beschikbare open werk. Bestaande inzet blijft bij het bronproject.":{"en":"The selected transfer exceeds the available open work. Existing assignments stay with the source project.","de":"Die gewählte Übertragung übersteigt die verfügbare offene Arbeit. Bestehende Einsätze bleiben beim Quellprojekt."},
  "De overdracht overschrijdt de bronuren.":{"en":"The transfer exceeds the source hours.","de":"Die Übertragung überschreitet die Quellstunden."},
  "Het nieuwe projectnummer is al in gebruik.":{"en":"The new project number is already in use.","de":"Die neue Projektnummer wird bereits verwendet."},
  "Deze projectidentiteit is al in gebruik.":{"en":"This project identity is already in use.","de":"Diese Projektidentität wird bereits verwendet."},
  "Een afdelingsspiegel wijkt af van de bronuren. Controleer die bron eerst.":{"en":"A department mirror differs from the source hours. Check that source first.","de":"Eine Abteilungsspiegelung weicht von den Quellstunden ab. Prüfen Sie zuerst diese Quelle."},
  "Urencontrole is mislukt. Er is niets opgeslagen.":{"en":"Hour validation failed. Nothing has been saved.","de":"Die Stundenprüfung ist fehlgeschlagen. Es wurde nichts gespeichert."},
  "Bron of nieuw project is later gewijzigd. Automatisch herstellen zou die wijzigingen overschrijven.":{"en":"The source or new project was changed later. Automatic restore would overwrite those changes.","de":"Quelle oder neues Projekt wurden später geändert. Eine automatische Wiederherstellung würde diese Änderungen überschreiben."},
  "De taken van het nieuwe deel zijn later gewijzigd. Automatisch herstellen zou die wijzigingen overschrijven.":{"en":"Tasks in the new part were changed later. Automatic restore would overwrite those changes.","de":"Die Aufgaben des neuen Teils wurden später geändert. Eine automatische Wiederherstellung würde diese Änderungen überschreiben."},
  "Het nieuwe deel is inmiddels bewerkt, ingepland of gedeeld als revisie. Automatisch herstellen is niet meer veilig.":{"en":"The new part has since been edited, scheduled or shared as a revision. Automatic restore is no longer safe.","de":"Der neue Teil wurde inzwischen bearbeitet, eingeplant oder als Revision geteilt. Eine automatische Wiederherstellung ist nicht mehr sicher."},
  "Maak een projectdeel aan via Project splitsen.":{"en":"Create a project part using Split project.","de":"Erstellen Sie einen Projektteil über Projekt aufteilen."},
  "Wijzig splitrelaties via de gecontroleerde projectoperatie.":{"en":"Change split relationships through the validated project operation.","de":"Ändern Sie Aufteilungsbeziehungen über den geprüften Projektvorgang."},
  "Bron kiezen":{"en":"Choose source","de":"Quelle wählen"},
  "Gegevens koppelen":{"en":"Map data","de":"Daten zuordnen"},
  "Voorbeeld controleren":{"en":"Check preview","de":"Vorschau prüfen"},
  "Import bevestigen":{"en":"Confirm import","de":"Import bestätigen"},
  "Projecttaken":{"en":"Project tasks","de":"Projektaufgaben"},
  "Medewerkers en middelen":{"en":"Employees and equipment","de":"Mitarbeiter und Betriebsmittel"},
  "Vrij planbord":{"en":"Free board","de":"Freies Planboard"},
  "Tijd links":{"en":"Time on the left","de":"Zeit links"},
  "Tijd boven":{"en":"Time at the top","de":"Zeit oben"},
  "Lijst tonen":{"en":"Show list","de":"Liste anzeigen"},
  "Planning tonen":{"en":"Show schedule","de":"Planung anzeigen"},
  "Tijd niet ingesteld":{"en":"Time not set","de":"Zeit nicht festgelegt"},
  "Planning met tijd links":{"en":"Schedule with time on the left","de":"Planung mit Zeit links"},
  "Project-ID":{"en":"Project ID","de":"Projekt-ID"},
  "Taak-ID":{"en":"Task ID","de":"Aufgaben-ID"},
  "Geplande start":{"en":"Planned start","de":"Geplanter Start"},
  "Gepland einde":{"en":"Planned finish","de":"Geplantes Ende"},
  "Werkelijk gereed":{"en":"Actual finish","de":"Tatsächlich abgeschlossen"},
  "Gewenste leverdatum":{"en":"Requested delivery date","de":"Gewünschter Liefertermin"},
  "Medewerker / middel":{"en":"Employee / equipment","de":"Mitarbeiter / Betriebsmittel"},
  "Soort resource":{"en":"Resource type","de":"Ressourcenart"},
  "Werkitem naar voren":{"en":"Move work item forward","de":"Arbeitselement nach vorne"},
  "Werkitem naar achteren":{"en":"Move work item back","de":"Arbeitselement nach hinten"},
  "Toegewezen mensuren":{"en":"Assigned person-hours","de":"Zugewiesene Personenstunden"},
  "Nog te verdelen":{"en":"Remaining to allocate","de":"Noch zu verteilen"},
  "Project / werkitem":{"en":"Project / work item","de":"Projekt / Arbeitselement"},
  "Toegewezen":{"en":"Assigned","de":"Zugewiesen"},
  "Wacht op informatie":{"en":"Waiting for information","de":"Wartet auf Informationen"},
  "Deels ingepland":{"en":"Partly scheduled","de":"Teilweise eingeplant"},
  "Uren onbekend":{"en":"Hours unknown","de":"Stunden unbekannt"},
  "Geldt voor alle werkitems van dit project":{"en":"Applies to all work items in this project","de":"Gilt für alle Arbeitselemente dieses Projekts"},
  "Alleen dit werkitem":{"en":"This work item only","de":"Nur dieses Arbeitselement"},
  "Vrij veld":{"en":"Free field","de":"Freies Feld"},
  "Gegevensveld":{"en":"Data field","de":"Datenfeld"},
  "Tekst":{"en":"Text","de":"Text"},
  "Getal":{"en":"Number","de":"Zahl"},
  "Keuzelijst":{"en":"Choice list","de":"Auswahlliste"},
  "Eigen kolom beheren":{"en":"Manage custom column","de":"Eigene Spalte verwalten"},
  "Eigen kolom toevoegen":{"en":"Add custom column","de":"Eigene Spalte hinzufügen"},
  "Alle werkitems van hetzelfde project tonen dezelfde vrije projectwaarde.":{"en":"All work items in the same project show the same custom project value.","de":"Alle Arbeitselemente desselben Projekts zeigen denselben freien Projektwert."},
  "Ieder werkitem bewaart zijn eigen vrije waarde.":{"en":"Each work item stores its own custom value.","de":"Jedes Arbeitselement speichert seinen eigenen freien Wert."},
  "Het veld toont de gekozen actuele bron; de kolomnaam verandert de bron niet.":{"en":"The field shows the selected current source; the column name does not change the source.","de":"Das Feld zeigt die gewählte aktuelle Quelle; der Spaltenname ändert die Quelle nicht."},
  "De waarde past niet bij het gekozen veldtype.":{"en":"The value does not match the selected field type.","de":"Der Wert passt nicht zum gewählten Feldtyp."},
  "Werkitems hebben verschillende waarden. Kies eerst één projectwaarde of maak een nieuwe projectkolom.":{"en":"Work items have different values. Choose one project value first or create a new project column.","de":"Arbeitselemente haben unterschiedliche Werte. Wählen Sie zuerst einen Projektwert oder erstellen Sie eine neue Projektspalte."},
  "Controleer de kolomnaam, het veldtype en de keuzewaarden.":{"en":"Check the column name, field type and choices.","de":"Prüfen Sie Spaltenname, Feldtyp und Auswahlwerte."},
  "De bron is gewijzigd. Open de actuele gegevens opnieuw.":{"en":"The source has changed. Reopen the current data.","de":"Die Quelle wurde geändert. Öffnen Sie die aktuellen Daten erneut."},
  "Gebruik PNG, JPEG of WebP. Exporteer HEIC/HEIF eerst naar JPEG of PNG.":{"en":"Use PNG, JPEG or WebP. Export HEIC/HEIF to JPEG or PNG first.","de":"Verwenden Sie PNG, JPEG oder WebP. Exportieren Sie HEIC/HEIF zuerst als JPEG oder PNG."},
  "Gebruik maximaal 10 afbeeldingen, elk 12 MB en 20 megapixels.":{"en":"Use up to 10 images, each up to 12 MB and 20 megapixels.","de":"Verwenden Sie maximal 10 Bilder mit jeweils höchstens 12 MB und 20 Megapixeln."},
  "Deze afbeelding kan niet worden geopend.":{"en":"This image cannot be opened.","de":"Dieses Bild kann nicht geöffnet werden."},
  "Kies een geldige uitsnede.":{"en":"Choose a valid crop.","de":"Wählen Sie einen gültigen Ausschnitt."},
  "Controleer de vier hoeken en de uitsnede.":{"en":"Check the four corners and the crop.","de":"Prüfen Sie die vier Ecken und den Ausschnitt."},
  "Geen leesbare tekst gevonden. Kies een scherpere foto of plak de tekst.":{"en":"No readable text found. Choose a sharper photo or paste the text.","de":"Kein lesbarer Text gefunden. Wählen Sie ein schärferes Foto oder fügen Sie den Text ein."},
  "Herkenning is niet gelukt. Probeer een kleinere uitsnede of plak de tekst.":{"en":"Recognition failed. Try a smaller crop or paste the text.","de":"Die Erkennung ist fehlgeschlagen. Versuchen Sie einen kleineren Ausschnitt oder fügen Sie den Text ein."},
  "Inzoomen":{"en":"Zoom in","de":"Vergrößern"},
  "Uitzoomen":{"en":"Zoom out","de":"Verkleinern"},
  "Normaal":{"en":"Normal","de":"Normal"},
  "Passend":{"en":"Fit","de":"Einpassen"},
"Template kiezen": {"en": "Choose template", "de": "Vorlage auswählen"}, "Template selecteren": {"en": "Select template", "de": "Vorlage auswählen"}, "Template toepassen": {"en": "Apply template", "de": "Vorlage anwenden"}, "Template zoeken": {"en": "Find template", "de": "Vorlage suchen"}, "Geen templates gevonden.": {"en": "No templates found.", "de": "Keine Vorlagen gefunden."}, "Activeer deze template eerst.": {"en": "Activate this template first.", "de": "Aktivieren Sie zuerst diese Vorlage."}, "De gekozen template genereert fasen en taken voor dit project. Bij een bestaande planning wordt eerst om bevestiging gevraagd.": {"en": "The selected template generates phases and tasks for this project. Replacing an existing schedule requires confirmation.", "de": "Die ausgewählte Vorlage erzeugt Phasen und Aufgaben für dieses Projekt. Das Ersetzen einer vorhandenen Planung muss bestätigt werden."}, "fasen": {"en": "phases", "de": "Phasen"}, "taken": {"en": "tasks", "de": "Aufgaben"},
  "Werkbalk": {"en": "Toolbar", "de": "Werkzeugleiste"},
  "Alleen deze rij selecteren": {"en":"Select only this row","de":"Nur diese Zeile auswählen"},
  "Deze rij deselecteren": {"en":"Deselect this row","de":"Diese Zeile abwählen"},
  "Project openen / bewerken": {"en":"Open / edit project","de":"Projekt öffnen / bearbeiten"},
  "Focus": {"en": "Focus", "de": "Fokus"},
  "Uitgebreid": {"en": "Advanced", "de": "Erweitert"},
  "Minder acties": {"en": "Fewer actions", "de": "Weniger Aktionen"},
  "Delen": {"en": "Share", "de": "Teilen"},
  "Link gekopieerd": {"en": "Link copied", "de": "Link kopiert"},
  "Link kopiëren": {"en": "Copy link", "de": "Link kopieren"},
  "Persoonlijke revisielink": {"en": "Personal revision link", "de": "Persönlicher Revisionslink"},
  "De aanvraag is niet gelukt.": {"en": "The request failed.", "de": "Die Anfrage ist fehlgeschlagen."},
  "Revisie delen": {"en": "Share revision", "de": "Revision teilen"},
  "Verzendhistorie": {"en": "Delivery history", "de": "Versandverlauf"},
  "E-mail versturen": {"en": "Send email", "de": "E-Mail senden"},
  "Ontvangers zoeken": {"en": "Find recipients", "de": "Empfänger suchen"},
  "Geen bevoegde ontvangers gevonden.": {"en": "No authorized recipients found.", "de": "Keine berechtigten Empfänger gefunden."},
  "Kies minstens één ontvanger.": {"en": "Select at least one recipient.", "de": "Wählen Sie mindestens einen Empfänger aus."},
  "Nog niet gedeeld.": {"en": "No shares yet.", "de": "Noch nicht geteilt."},
  "Geen e-mail aangevraagd": {"en": "No email requested", "de": "Keine E-Mail angefordert"},
  "Geaccepteerd door maildienst": {"en": "Accepted by the mail provider", "de": "Vom E-Mail-Dienst angenommen"},
  "Aflevering bevestigd door maildienst": {"en": "Delivery confirmed by the mail provider", "de": "Zustellung vom E-Mail-Dienst bestätigt"},
  "E-mail geweigerd": {"en": "Email rejected", "de": "E-Mail abgelehnt"},
  "Maildienst niet ingesteld": {"en": "Mail provider not configured", "de": "E-Mail-Dienst nicht eingerichtet"},
  "Verzendstatus nog onbekend": {"en": "Send status not yet confirmed", "de": "Versandstatus noch unbestätigt"},
  "E-mail staat in de wachtrij": {"en": "Email queued", "de": "E-Mail in der Warteschlange"},
  "Historie vernieuwen": {"en": "Refresh history", "de": "Verlauf aktualisieren"},
  "Gedeeld door": {"en": "Shared by", "de": "Geteilt von"},
  "Link ingetrokken op": {"en": "Link revoked on", "de": "Link widerrufen am"},
  "Link verlopen op": {"en": "Link expired on", "de": "Link abgelaufen am"},
  "Volgende verzendpoging": {"en": "Next send attempt", "de": "Nächster Versandversuch"},
  "Ontvangst bevestigd op": {"en": "Receipt acknowledged on", "de": "Empfang bestätigt am"},
  "Deze persoonlijke link intrekken?": {"en": "Revoke this personal link?", "de": "Diesen persönlichen Link widerrufen?"},
  "Link ingetrokken": {"en": "Link revoked", "de": "Link widerrufen"},
  "E-mail opnieuw proberen": {"en": "Retry email", "de": "E-Mail erneut versuchen"},
  "Link intrekken": {"en": "Revoke link", "de": "Link widerrufen"},
  "Wissen":{"en":"Clear","de":"Leeren"},
  "Berekende kolom":{"en":"Calculated column","de":"Berechnete Spalte"},
  "Formule per rij, bijvoorbeeld =A*B. Maak leeg om de formule te verwijderen.":{"en":"Formula per row, for example =A*B. Clear to remove the formula.","de":"Formel je Zeile, zum Beispiel =A*B. Zum Entfernen der Formel leeren."},
  "Ongeldige formule":{"en":"Invalid formula","de":"Ungültige Formel"},
  "Webadres (http of https). Maak leeg om de link te verwijderen.":{"en":"Web address (http or https). Clear to remove the link.","de":"Webadresse (http oder https). Zum Entfernen des Links leeren."},
  "Vul een geldig webadres in.":{"en":"Enter a valid web address.","de":"Geben Sie eine gültige Webadresse ein."},
  "Bibliotheek":{"en":"Library","de":"Bibliothek"},
  "Kies een geldige einddatum.": {"en": "Choose a valid end date.", "de": "Wählen Sie ein gültiges Enddatum."},
  "Verticale weekplanning": {"en": "Vertical weekly schedule", "de": "Vertikale Wochenplanung"},
  "Horizontale tijdlijn": {"en": "Horizontal timeline", "de": "Horizontale Zeitachse"},
  "Selecteer minstens één kolom.": {"en": "Select at least one column.", "de": "Wählen Sie mindestens eine Spalte aus."},
  "Inspecties": {"en":"Inspections","de":"Prüfungen"},
  "Nog te bevestigen": {"en":"Awaiting confirmation","de":"Bestätigung ausstehend"},
  "Handmatig bevestigd": {"en":"Manually confirmed","de":"Manuell bestätigt"},
  "Lasinspectie (WeldInspectPro)": {"en":"Weld inspection (WeldInspectPro)","de":"Schweißnahtprüfung (WeldInspectPro)"},
  "Link naar lasinspectie": {"en":"Weld inspection link","de":"Link zur Schweißnahtprüfung"},
  "Open in WeldInspectPro": {"en":"Open in WeldInspectPro","de":"In WeldInspectPro öffnen"},
  "Vul de link naar de lasinspectie in WeldInspectPro in.": {"en":"Enter the link to the weld inspection in WeldInspectPro.","de":"Geben Sie den Link zur Schweißnahtprüfung in WeldInspectPro ein."},
  "Voeg een keuring of lasinspectie toe aan een werkpakket in de dagplanning.": {"en":"Add an inspection or weld inspection to a work package in daily planning.","de":"Fügen Sie einem Arbeitspaket in der Tagesplanung eine Prüfung oder Schweißnahtprüfung hinzu."},
  "(klik om aan/uit te zetten)": {
    "en": "(click to turn on/off)",
    "de": "(zum Ein-/Ausschalten klicken)"
  },
  "(u)": {
    "en": "(h)",
    "de": "(Std.)"
  },
  "+ Fase": {
    "en": "+ Phase",
    "de": "+ Phase"
  },
  "+ Kolom": {
    "en": "+ Column",
    "de": "+ Spalte"
  },
  "+ Project": {
    "en": "+ Project",
    "de": "+ Projekt"
  },
  "+ Rij": {
    "en": "+ Row",
    "de": "+ Zeile"
  },
  "+ Taak": {
    "en": "+ Task",
    "de": "+ Aufgabe"
  },
  "+ plannen": {
    "en": "+ schedule",
    "de": "+ einplanen"
  },
  "+ {0} meer": {
    "en": "+ {0} more",
    "de": "+ {0} weitere"
  },
  ", niet planbaar": {
    "en": ", unavailable for scheduling",
    "de": ", nicht einplanbar"
  },
  ". Bestaande eerder geïmporteerde regels worden bijgewerkt.": {
    "en": ". Existing previously imported rows will be updated.",
    "de": ". Bereits importierte Zeilen werden aktualisiert."
  },
  "0 geselecteerd": {
    "en": "0 selected",
    "de": "0 ausgewählt"
  },
  "0 items": {
    "en": "0 items",
    "de": "0 Einträge"
  },
  "0 projecten • Alles op 1 pagina • Infinite scroll": {
    "en": "0 projects • Everything on one page • Infinite scroll",
    "de": "0 Projekte • Alles auf einer Seite • Fortlaufendes Scrollen"
  },
  "0 u": {
    "en": "0 h",
    "de": "0 Std."
  },
  "26 weken terug": {
    "en": "26 weeks back",
    "de": "26 Wochen zurück"
  },
  "26 weken vooruit": {
    "en": "26 weeks forward",
    "de": "26 Wochen vor"
  },
  "2FA": {
    "en": "2FA",
    "de": "2FA"
  },
  "AFDELING / SAMENVATTING": {
    "en": "DEPARTMENT / SUMMARY",
    "de": "ABTEILUNG / ZUSAMMENFASSUNG"
  },
  "AFDELING": {
    "en": "DEPARTMENT",
    "de": "ABTEILUNG"
  },
  "API, webhooks, koppelingen.": {
    "en": "API, webhooks, integrations.",
    "de": "API, Webhooks, Schnittstellen."
  },
  "Aandacht nodig": {
    "en": "Attention required",
    "de": "Handlungsbedarf"
  },
  "Aandacht": {
    "en": "Attention",
    "de": "Hinweise"
  },
  "Aandachtspunten in de actuele planning": {
    "en": "Items requiring attention in the current schedule",
    "de": "Hinweise zum aktuellen Terminplan"
  },
  "Aandachtspunten in de gekozen periode, projecten en het geselecteerde scenario.": {
    "en": "Items requiring attention in the selected period, projects and scenario.",
    "de": "Hinweise zum ausgewählten Zeitraum, zu den Projekten und zum Szenario."
  },
  "Aandachtspuntenrapport": {
    "en": "Attention report",
    "de": "Hinweisbericht"
  },
  "Aangemeld:": {
    "en": "Signed in:",
    "de": "Angemeldet:"
  },
  "Aangepast weekpatroon behouden": {
    "en": "Keep custom weekly pattern",
    "de": "Benutzerdefiniertes Wochenmuster beibehalten"
  },
  "Aanleiding": {
    "en": "Reason",
    "de": "Anlass"
  },
  "Aanmaken": {
    "en": "Create",
    "de": "Erstellen"
  },
  "Aantal dagen": {
    "en": "Number of days",
    "de": "Anzahl Tage"
  },
  "Aantal werkdagen verschuiven (+ vooruit, - terug)": {
    "en": "Shift by working days (+ forward, − back)",
    "de": "Um Arbeitstage verschieben (+ vor, − zurück)"
  },
  "Aantallen projecten per status.": {
    "en": "Project counts by status.",
    "de": "Anzahl Projekte je Status."
  },
  "Aanvullend tekstfilter": {
    "en": "Additional text filter",
    "de": "Zusätzlicher Textfilter"
  },
  "Account actief": {
    "en": "Account active",
    "de": "Konto aktiv"
  },
  "Account opslaan": {
    "en": "Save account",
    "de": "Konto speichern"
  },
  "Account opslaan…": {
    "en": "Saving account…",
    "de": "Konto wird gespeichert…"
  },
  "Account toevoegen": {
    "en": "Add account",
    "de": "Konto hinzufügen"
  },
  "Account": {
    "en": "Account",
    "de": "Konto"
  },
  "Accountbeheer en toegang per afdeling": {
    "en": "Account management and department access",
    "de": "Kontoverwaltung und Abteilungszugriff"
  },
  "Accountbeheer is momenteel niet beschikbaar.": {
    "en": "Account management is currently unavailable.",
    "de": "Die Kontoverwaltung ist derzeit nicht verfügbar."
  },
  "Accountinformatie": {
    "en": "Account information",
    "de": "Kontoinformationen"
  },
  "Accountrol:": {
    "en": "Account role:",
    "de": "Kontorolle:"
  },
  "Accounts beheren en uitnodigen.": {
    "en": "Manage accounts and send invitations.",
    "de": "Konten verwalten und Einladungen erstellen."
  },
  "Accounts en afdelingstoegang": {
    "en": "Accounts and department access",
    "de": "Konten und Abteilungszugriff"
  },
  "Accounts laden…": {
    "en": "Loading accounts…",
    "de": "Konten werden geladen…"
  },
  "Accountstatus": {
    "en": "Account status",
    "de": "Kontostatus"
  },
  "Achter taakbalk": {
    "en": "After task bar",
    "de": "Hinter dem Aufgabenbalken"
  },
  "Actie": {
    "en": "Action",
    "de": "Aktion"
  },
  "Actief": {
    "en": "Active",
    "de": "Aktiv"
  },
  "Acties voor {0}": {
    "en": "Actions for {0}",
    "de": "Aktionen für {0}"
  },
  "Acties {0}": {
    "en": "Actions {0}",
    "de": "Aktionen {0}"
  },
  "Acties": {
    "en": "Actions",
    "de": "Aktionen"
  },
  "Actieve accounts": {
    "en": "Active accounts",
    "de": "Aktive Konten"
  },
  "Actieve afdelingen bepalen de keuzelijsten in het programma": {
    "en": "Active departments determine the selection lists throughout the application",
    "de": "Aktive Abteilungen bestimmen die Auswahllisten im gesamten Programm"
  },
  "Actieve projecten": {
    "en": "Active projects",
    "de": "Aktive Projekte"
  },
  "Actuele bedrijfsexport downloaden": {
    "en": "Download current company export",
    "de": "Aktuellen Unternehmensexport herunterladen"
  },
  "Actuele serverstate is ongeldig; samenvoegen geblokkeerd.": {
    "en": "The current server state is invalid; merging is blocked.",
    "de": "Der aktuelle Serverstand ist ungültig; das Zusammenführen wurde gesperrt."
  },
  "Actuele serverstate ontbreekt of is ouder dan de geladen versie; samenvoegen geblokkeerd.": {
    "en": "The current server state is missing or older than the loaded version; merging is blocked.",
    "de": "Der aktuelle Serverstand fehlt oder ist älter als die geladene Version; das Zusammenführen wurde gesperrt."
  },
  "Actuele wijzigingen opslaan en het verschiloverzicht laden…": {
    "en": "Saving current changes and loading the comparison…",
    "de": "Aktuelle Änderungen werden gespeichert und der Vergleich wird geladen…"
  },
  "Admin heeft altijd *": {
    "en": "Admin always has *",
    "de": "Admin hat immer *"
  },
  "Admin/Planner/Viewer rechten.": {
    "en": "Admin/Planner/Viewer permissions.",
    "de": "Berechtigungen für Admin, Planer und Leser."
  },
  "Adressen": {
    "en": "Addresses",
    "de": "Adressen"
  },
  "Afd:": {
    "en": "Dept:",
    "de": "Abt.:"
  },
  "Afdeling (ID)": {
    "en": "Department (ID)",
    "de": "Abteilung (ID)"
  },
  "Afdeling belasting (week)": {
    "en": "Department load (week)",
    "de": "Abteilungsauslastung (Woche)"
  },
  "Afdeling filteren": {
    "en": "Filter department",
    "de": "Abteilung filtern"
  },
  "Afdeling kiezen": {
    "en": "Choose department",
    "de": "Abteilung wählen"
  },
  "Afdeling selecteren": {
    "en": "Select department",
    "de": "Abteilung auswählen"
  },
  "Afdeling verwijderd. Bestaande planning en uren zijn behouden.": {
    "en": "Department removed. Existing planning and hours have been retained.",
    "de": "Abteilung entfernt. Bestehende Planung und Stunden wurden beibehalten."
  },
  "Afdeling verwijderen mislukt.": {
    "en": "Could not remove department.",
    "de": "Abteilung konnte nicht entfernt werden."
  },
  "Afdeling voor selectie": {
    "en": "Department for selection",
    "de": "Abteilung für die Auswahl"
  },
  "Afdeling voor taak kiezen": {
    "en": "Choose department for task",
    "de": "Abteilung für die Aufgabe wählen"
  },
  "Afdeling voor {0}": {
    "en": "Department for {0}",
    "de": "Abteilung für {0}"
  },
  "Afdeling wijzigen": {
    "en": "Change department",
    "de": "Abteilung ändern"
  },
  "Afdeling": {
    "en": "Department",
    "de": "Abteilung"
  },
  "Afdelingen beheren": {
    "en": "Manage departments",
    "de": "Abteilungen verwalten"
  },
  "Afdelingen, kleuren, capaciteit.": {
    "en": "Departments, colours, capacity.",
    "de": "Abteilungen, Farben, Kapazität."
  },
  "Afdelingen": {
    "en": "Departments",
    "de": "Abteilungen"
  },
  "Afdelingen:": {
    "en": "Departments:",
    "de": "Abteilungen:"
  },
  "Afdelingskaarten tonen": {
    "en": "Show department cards",
    "de": "Abteilungskarten anzeigen"
  },
  "Afdelingskleuren": {
    "en": "Department colours",
    "de": "Abteilungsfarben"
  },
  "Afdelingsplanning dag": {
    "en": "Daily department planning",
    "de": "Tägliche Abteilungsplanung"
  },
  "Afdelingsplanning maand": {
    "en": "Monthly department planning",
    "de": "Monatliche Abteilungsplanung"
  },
  "Afdelingsplanning week": {
    "en": "Weekly department planning",
    "de": "Wöchentliche Abteilungsplanung"
  },
  "Afdelingsplanning": {
    "en": "Department planning",
    "de": "Abteilungsplanung"
  },
  "Afdruk": {
    "en": "Printout",
    "de": "Ausdruck"
  },
  "Afdruk: {0}": {
    "en": "Printout: {0}",
    "de": "Ausdruck: {0}"
  },
  "Afdrukdatum": {
    "en": "Print date",
    "de": "Druckdatum"
  },
  "Afdrukken / PDF": {
    "en": "Print / PDF",
    "de": "Drucken / PDF"
  },
  "Afdrukken": {
    "en": "Print",
    "de": "Drucken"
  },
  "Afdrukmodule kon niet laden. Probeer opnieuw.": {
    "en": "The print module could not load. Try again.",
    "de": "Das Druckmodul konnte nicht geladen werden. Bitte erneut versuchen."
  },
  "Afdrukvenster geopend": {
    "en": "Print window opened",
    "de": "Druckfenster geöffnet"
  },
  "Afdrukvoorbeeld is nog niet beschikbaar. Vernieuw de pagina en probeer opnieuw.": {
    "en": "The print preview is not available yet. Refresh the page and try again.",
    "de": "Die Druckvorschau ist noch nicht verfügbar. Laden Sie die Seite neu und versuchen Sie es erneut."
  },
  "Afdrukvoorbeeld kon niet openen.": {
    "en": "Could not open print preview.",
    "de": "Die Druckvorschau konnte nicht geöffnet werden."
  },
  "Afdrukvoorbeeld kon niet worden gemaakt.": {
    "en": "Could not create print preview.",
    "de": "Die Druckvorschau konnte nicht erstellt werden."
  },
  "Afdrukvoorbeeld ontbreekt.": {
    "en": "Print preview is missing.",
    "de": "Die Druckvorschau fehlt."
  },
  "Afdrukvoorbeeld sluiten": {
    "en": "Close print preview",
    "de": "Druckvorschau schließen"
  },
  "Afdrukvoorbeeld": {
    "en": "Print preview",
    "de": "Druckvorschau"
  },
  "Afhankelijkheden aan / uit": {
    "en": "Dependencies on / off",
    "de": "Abhängigkeiten ein / aus"
  },
  "Afhankelijkheden controleren": {
    "en": "Check dependencies",
    "de": "Abhängigkeiten prüfen"
  },
  "Afhankelijkheden": {
    "en": "Dependencies",
    "de": "Abhängigkeiten"
  },
  "Algemeen": {
    "en": "General",
    "de": "Allgemein"
  },
  "Alle CWS Planning-data verwijderen? Deze actie kan niet ongedaan worden gemaakt.": {
    "en": "Delete all CWS Planning data? This action cannot be undone.",
    "de": "Alle CWS-Planning-Daten löschen? Diese Aktion kann nicht rückgängig gemacht werden."
  },
  "Alle Gantt-acties": {
    "en": "All Gantt actions",
    "de": "Alle Gantt-Aktionen"
  },
  "Alle aandachtspunten per categorie": {
    "en": "All attention items by category",
    "de": "Alle Hinweise nach Kategorie"
  },
  "Alle accounts": {
    "en": "All accounts",
    "de": "Alle Konten"
  },
  "Afdeling binnen huidige selectie": {"en":"Department within current selection","de":"Abteilung in der aktuellen Auswahl"},
  "Geen gegevens binnen deze selectie.": {"en":"No data in this selection.","de":"Keine Daten in dieser Auswahl."},
  "Alle afdelingen binnen selectie": {
    "en": "All departments within selection",
    "de": "Alle Abteilungen innerhalb der Auswahl"
  },
  "Alle afdelingen": {
    "en": "All departments",
    "de": "Alle Abteilungen"
  },
  "Alle apps": {
    "en": "All apps",
    "de": "Alle Apps"
  },
  "Alle bedrijfsgegevens": {
    "en": "All company data",
    "de": "Alle Unternehmensdaten"
  },
  "Alle bestaande CWS Planning onderdelen": {
    "en": "All existing CWS Planning modules",
    "de": "Alle bestehenden CWS-Planning-Module"
  },
  "Alle bestaande stamgegevens en voorkeuren.": {
    "en": "All existing master data and preferences.",
    "de": "Alle bestehenden Stammdaten und Einstellungen."
  },
  "Alle dagen": {
    "en": "All days",
    "de": "Alle Tage"
  },
  "Alle datums": {
    "en": "All dates",
    "de": "Alle Datumswerte"
  },
  "Alle eigen werkzaamheden ({0})": {
    "en": "All my work ({0})",
    "de": "Alle eigenen Arbeiten ({0})"
  },
  "Alle fasen inklappen": {
    "en": "Collapse all phases",
    "de": "Alle Phasen einklappen"
  },
  "Alle fasen uitklappen": {
    "en": "Expand all phases",
    "de": "Alle Phasen ausklappen"
  },
  "Alle functies van CWS Planning": {
    "en": "All CWS Planning features",
    "de": "Alle Funktionen von CWS Planning"
  },
  "Alle gefilterde rijen, ook buiten de huidige schermpagina. De gekozen kolommen en status blijven behouden.": {
    "en": "All filtered rows, including those outside the current screen page. Selected columns and status are retained.",
    "de": "Alle gefilterten Zeilen, auch außerhalb der aktuellen Bildschirmseite. Ausgewählte Spalten und Status bleiben erhalten."
  },
  "Alle handelingen": {
    "en": "All operations",
    "de": "Alle Vorgänge"
  },
  "Alle onderdelen van CWS Planning": {
    "en": "All CWS Planning modules",
    "de": "Alle CWS-Planning-Module"
  },
  "Alle projecten · status Alle · afdelingen Alle": {
    "en": "All projects · All statuses · All departments",
    "de": "Alle Projekte · Alle Status · Alle Abteilungen"
  },
  "Alle projectregels": {
    "en": "All project rows",
    "de": "Alle Projektzeilen"
  },
  "Alle projectstatussen": {
    "en": "All project statuses",
    "de": "Alle Projektstatus"
  },
  "Alle records": {
    "en": "All records",
    "de": "Alle Datensätze"
  },
  "Alle resources": {
    "en": "All resources",
    "de": "Alle Ressourcen"
  },
  "Alle rijen binnen huidige filters": {
    "en": "All rows within current filters",
    "de": "Alle Zeilen innerhalb der aktuellen Filter"
  },
  "Alle ritten": {
    "en": "All trips",
    "de": "Alle Fahrten"
  },
  "Alle rode/oranje aandachtspunten met oorzaak, ernst, afdeling en doorklikrichting.": {
    "en": "All red/orange attention items with cause, severity, department and linked details.",
    "de": "Alle roten/orangen Hinweise mit Ursache, Schweregrad, Abteilung und Detailverknüpfung."
  },
  "Alle statussen": {
    "en": "All statuses",
    "de": "Alle Status"
  },
  "Alle taken 0% zetten": {
    "en": "Set all tasks to 0%",
    "de": "Alle Aufgaben auf 0 % setzen"
  },
  "Alle taken gereed melden": {
    "en": "Mark all tasks as completed",
    "de": "Alle Aufgaben als abgeschlossen melden"
  },
  "Alle weken van gekozen scenario": {
    "en": "All weeks in the selected scenario",
    "de": "Alle Wochen des ausgewählten Szenarios"
  },
  "Alle weken": {
    "en": "All weeks",
    "de": "Alle Wochen"
  },
  "Alle": {
    "en": "All",
    "de": "Alle"
  },
  "Alleen .xlsx-bestanden zijn toegestaan.": {
    "en": "Only .xlsx files are allowed.",
    "de": "Nur .xlsx-Dateien sind zulässig."
  },
  "Alleen PNG, JPG of JPEG toegestaan. SVG is uitgeschakeld voor veilige opslag.": {
    "en": "Only PNG, JPG or JPEG are allowed. SVG is disabled for secure storage.",
    "de": "Nur PNG, JPG oder JPEG sind zulässig. SVG ist aus Sicherheitsgründen deaktiviert."
  },
  "Alleen een beheerder kan accounts en afdelingstoegang aanpassen.": {
    "en": "Only an administrator can change accounts and department access.",
    "de": "Nur Administratoren können Konten und Abteilungszugriffe ändern."
  },
  "Alleen een beheerder kan alle data wissen.": {
    "en": "Only an administrator can delete all data.",
    "de": "Nur Administratoren können alle Daten löschen."
  },
  "Alleen een beheerder kan demo data laden.": {
    "en": "Only an administrator can load demo data.",
    "de": "Nur Administratoren können Demodaten laden."
  },
  "Alleen een beheerder kan deze instellingen wijzigen.": {
    "en": "Only an administrator can change these settings.",
    "de": "Nur Administratoren können diese Einstellungen ändern."
  },
  "Alleen een beheerder kan instellingen wijzigen.": {
    "en": "Only an administrator can change settings.",
    "de": "Nur Administratoren können Einstellungen ändern."
  },
  "Alleen een beheerder kan kalenders wijzigen.": {
    "en": "Only an administrator can change calendars.",
    "de": "Nur Administratoren können Kalender ändern."
  },
  "Alleen hier worden afdelingen toegevoegd of verwijderd. Bestaande planning en uren blijven behouden als een afdeling vervalt.": {
    "en": "Departments are added or removed only here. Existing planning and hours are retained when a department is removed.",
    "de": "Abteilungen werden ausschließlich hier hinzugefügt oder entfernt. Bestehende Planung und Stunden bleiben beim Entfernen einer Abteilung erhalten."
  },
  "Alleen projectoverzicht": {
    "en": "Project overview only",
    "de": "Nur Projektübersicht"
  },
  "Alleen ritten met overlap": {
    "en": "Overlapping trips only",
    "de": "Nur überlappende Fahrten"
  },
  "Alleen samenvatting per afdeling": {
    "en": "Department summary only",
    "de": "Nur Zusammenfassung je Abteilung"
  },
  "Alleen taaknaam in balk": {
    "en": "Task name inside bar only",
    "de": "Nur Aufgabenname im Balken"
  },
  "Alleen zichtbare rijen selecteren/deselecteren": {
    "en": "Select/deselect visible rows only",
    "de": "Nur sichtbare Zeilen auswählen/abwählen"
  },
  "Alles aan": {
    "en": "Enable all",
    "de": "Alle aktivieren"
  },
  "Alles inline bewerkbaar. Wijzigingen worden direct opgeslagen.": {
    "en": "Everything can be edited inline. Changes are saved immediately.",
    "de": "Alles ist direkt bearbeitbar. Änderungen werden sofort gespeichert."
  },
  "Alles leeg": {
    "en": "Clear all",
    "de": "Alles leeren"
  },
  "Alles opgeslagen": {
    "en": "All changes saved",
    "de": "Alles gespeichert"
  },
  "Als afdelingsplanner kunt u alleen uren van eigen handmatige planningregels wijzigen. Gantt-taken en gekoppelde bronuren zijn alleen leesbaar.": {
    "en": "As a department planner, you can only change hours in your own manual planning rows. Gantt tasks and linked source hours are read-only.",
    "de": "Als Abteilungsplaner können Sie nur Stunden eigener manueller Planungszeilen ändern. Gantt-Aufgaben und verknüpfte Quellstunden sind schreibgeschützt."
  },
  "Altijd één pagina": {
    "en": "Always one page",
    "de": "Immer eine Seite"
  },
  "Analyse van exact deze inhoud": {
    "en": "Analysis of this exact content",
    "de": "Analyse genau dieses Inhalts"
  },
  "Analyseer exact de inhoud die u wilt importeren. Daarna vraagt toepassen om de tekst IMPORTEREN en maakt de planning een herstelkopie. De actieve afdelingsstam blijft door Instellingen bepaald.": {
    "en": "Analyse the exact content you want to import. Applying it then requires the text IMPORTEREN and creates a recovery copy. The active department master data remains controlled by Settings.",
    "de": "Analysieren Sie genau den zu importierenden Inhalt. Beim Anwenden ist anschließend die Eingabe IMPORTEREN erforderlich; eine Wiederherstellungskopie wird erstellt. Die aktiven Abteilungsstammdaten werden weiterhin unter Einstellungen verwaltet."
  },
  "Analyseer import": {
    "en": "Analyse import",
    "de": "Import analysieren"
  },
  "Annuleren": {
    "en": "Cancel",
    "de": "Abbrechen"
  },
  "App": {
    "en": "App",
    "de": "App"
  },
  "Apps Menu niet bereikbaar (embedded).": {
    "en": "Apps menu unavailable (embedded).",
    "de": "Apps-Menü nicht erreichbar (eingebettet)."
  },
  "Apps Menu": {
    "en": "Apps menu",
    "de": "Apps-Menü"
  },
  "Apps menu openen": {
    "en": "Open apps menu",
    "de": "Apps-Menü öffnen"
  },
  "Apps zoeken": {
    "en": "Search apps",
    "de": "Apps suchen"
  },
  "Apps": {
    "en": "Apps",
    "de": "Apps"
  },
  "April 6 - 10": {
    "en": "April 6–10",
    "de": "6.–10. April"
  },
  "April": {
    "en": "April",
    "de": "April"
  },
  "Audit log leegmaken?": {
    "en": "Clear audit log?",
    "de": "Änderungsprotokoll leeren?"
  },
  "Audit log": {
    "en": "Audit log",
    "de": "Änderungsprotokoll"
  },
  "Audit": {
    "en": "Audit",
    "de": "Prüfung"
  },
  "Auditfilters": {
    "en": "Audit filters",
    "de": "Protokollfilter"
  },
  "Auditlog doorzoeken": {
    "en": "Search audit log",
    "de": "Änderungsprotokoll durchsuchen"
  },
  "Auditlog laden…": {
    "en": "Loading audit log…",
    "de": "Änderungsprotokoll wird geladen…"
  },
  "Auditlog": {
    "en": "Audit log",
    "de": "Änderungsprotokoll"
  },
  "Augustus": {
    "en": "August",
    "de": "August"
  },
  "Auteur": {
    "en": "Author",
    "de": "Autor"
  },
  "Auto verdeelt het projectbudget van \"{0}\" ({1} u). Dagcorrecties uit Capaciteit tellen mee in de geplande taakuren. De urenbron of het totaal wijzigen verdeelt de taak opnieuw over werkdagen en vervangt die dagcorrecties; het projectbudget blijft gelijk.": {
    "en": "Auto distributes the project budget for \"{0}\" ({1} h). Daily corrections from Capacity are included in planned task hours. Changing the hours source or total redistributes the task across working days and replaces those daily corrections; the project budget stays unchanged.",
    "de": "Auto verteilt das Projektbudget für „{0}“ ({1} Std.). Tageskorrekturen aus Kapazität fließen in die geplanten Aufgabenstunden ein. Eine Änderung der Stundenquelle oder Summe verteilt die Aufgabe erneut auf Arbeitstage und ersetzt diese Tageskorrekturen; das Projektbudget bleibt unverändert."
  },
  "Auto": {
    "en": "Auto",
    "de": "Auto"
  },
  "Automatisch bij iedere opslagactie. De laatste {0} versies worden bewaard. Een download blijft afzonderlijk beschikbaar bij jou.": {
    "en": "Automatically on every save. The latest {0} versions are retained. A separate download remains available to you.",
    "de": "Automatisch bei jedem Speichern. Die letzten {0} Versionen bleiben erhalten. Ein separater Download steht Ihnen weiterhin zur Verfügung."
  },
  "Automatisch uit projecturen per afdeling": {
    "en": "Automatically from project hours per department",
    "de": "Automatisch aus Projektstunden je Abteilung"
  },
  "BTW": {
    "en": "VAT",
    "de": "USt."
  },
  "BWS A3 afdruk": {
    "en": "BWS A3 printout",
    "de": "BWS-A3-Ausdruck"
  },
  "BWS A3": {
    "en": "BWS A3",
    "de": "BWS A3"
  },
  "Baseline = actueel": {
    "en": "Baseline = current",
    "de": "Basisplan = aktuell"
  },
  "Baseline aan / uit": {
    "en": "Baseline on / off",
    "de": "Basisplan ein / aus"
  },
  "Baseline": {
    "en": "Baseline",
    "de": "Basisplan"
  },
  "Basis": {
    "en": "Basis",
    "de": "Grundlage"
  },
  "Bediening en sneltoetsen": {
    "en": "Controls and keyboard shortcuts",
    "de": "Bedienung und Tastenkürzel"
  },
  "Bedrijf (stamgegevens)": {
    "en": "Company (master data)",
    "de": "Unternehmen (Stammdaten)"
  },
  "Bedrijf en voorkeuren": {
    "en": "Company and preferences",
    "de": "Unternehmen und Einstellungen"
  },
  "Bedrijf kiezen": {
    "en": "Choose company",
    "de": "Unternehmen wählen"
  },
  "Bedrijf, afdelingen, medewerkers en kalender.": {
    "en": "Company, departments, staff and calendar.",
    "de": "Unternehmen, Abteilungen, Mitarbeitende und Kalender."
  },
  "Bedrijf": {
    "en": "Company",
    "de": "Unternehmen"
  },
  "Bedrijfsbeheer en bedrijfskeuze": {
    "en": "Company management and selection",
    "de": "Unternehmensverwaltung und -auswahl"
  },
  "Bedrijfsbeheer": {
    "en": "Company management",
    "de": "Unternehmensverwaltung"
  },
  "Bedrijfscontext gewijzigd": {
    "en": "Company context changed",
    "de": "Unternehmenskontext geändert"
  },
  "Bedrijfscontext kan niet tijdens een actieve planning worden gewijzigd.": {
    "en": "Company context cannot be changed while planning is active.",
    "de": "Der Unternehmenskontext kann während einer aktiven Planung nicht geändert werden."
  },
  "Bedrijfsdata en teams.": {
    "en": "Company data and teams.",
    "de": "Unternehmensdaten und Teams."
  },
  "Bedrijfsgegevens konden niet openen": {
    "en": "Could not open company details",
    "de": "Unternehmensdaten konnten nicht geöffnet werden"
  },
  "Bedrijfskalender en uitzonderingen": {
    "en": "Company calendar and exceptions",
    "de": "Unternehmenskalender und Ausnahmen"
  },
  "Bedrijfskalender": {
    "en": "Company calendar",
    "de": "Unternehmenskalender"
  },
  "Bedrijfslogo selecteren": {
    "en": "Select company logo",
    "de": "Unternehmenslogo auswählen"
  },
  "Bedrijfslogo": {
    "en": "Company logo",
    "de": "Unternehmenslogo"
  },
  "Bedrijfsnaam": {
    "en": "Company name",
    "de": "Unternehmensname"
  },
  "Beheer actieve afdelingen. Bestaande planning en uren blijven behouden.": {
    "en": "Manage active departments. Existing planning and hours are retained.",
    "de": "Aktive Abteilungen verwalten. Bestehende Planung und Stunden bleiben erhalten."
  },
  "Beheer actieve afdelingen. Verwijderen behoudt bestaande planning en uren.": {
    "en": "Manage active departments. Removing a department retains existing planning and hours.",
    "de": "Aktive Abteilungen verwalten. Beim Entfernen bleiben bestehende Planung und Stunden erhalten."
  },
  "Beheer direct vanuit de planning": {
    "en": "Manage directly from planning",
    "de": "Direkt aus der Planung verwalten"
  },
  "Beheer profiel en beveiliging.": {
    "en": "Manage profile and security.",
    "de": "Profil und Sicherheit verwalten."
  },
  "Beheer templates met fasen, taken, afdelingen en afhankelijkheden.": {
    "en": "Manage templates with phases, tasks, departments and dependencies.",
    "de": "Vorlagen mit Phasen, Aufgaben, Abteilungen und Abhängigkeiten verwalten."
  },
  "Beheer": {
    "en": "Management",
    "de": "Verwaltung"
  },
  "Beide datums tellen mee. Kies Toepassen om het overzicht te wijzigen.": {
    "en": "Both dates are included. Choose Apply to change the overview.",
    "de": "Beide Datumswerte sind eingeschlossen. Wählen Sie Anwenden, um die Übersicht zu ändern."
  },
  "Beide": {
    "en": "Both",
    "de": "Beide"
  },
  "Bekijk alle projecten": {
    "en": "View all projects",
    "de": "Alle Projekte anzeigen"
  },
  "Bekijken": {
    "en": "View",
    "de": "Anzeigen"
  },
  "Benodigd in selectie": {
    "en": "Required within selection",
    "de": "Bedarf innerhalb der Auswahl"
  },
  "Benodigd project: {0} uur.": {
    "en": "Project requirement: {0} hours.",
    "de": "Projektbedarf: {0} Stunden."
  },
  "Benodigd": {
    "en": "Required",
    "de": "Bedarf"
  },
  "Benodigde uren (bron voor Gantt/Capaciteit)": {
    "en": "Required hours (source for Gantt/Capacity)",
    "de": "Benötigte Stunden (Quelle für Gantt/Kapazität)"
  },
  "Benodigde uren per actieve afdeling": {
    "en": "Required hours per active department",
    "de": "Benötigte Stunden je aktiver Abteilung"
  },
  "Benodigde uren": {
    "en": "Required hours",
    "de": "Benötigte Stunden"
  },
  "Benutting per afdeling in geselecteerde week.": {
    "en": "Utilisation per department in the selected week.",
    "de": "Auslastung je Abteilung in der ausgewählten Woche."
  },
  "Bericht kopiëren": {
    "en": "Copy message",
    "de": "Nachricht kopieren"
  },
  "Berichttekst": {
    "en": "Message text",
    "de": "Nachrichtentext"
  },
  "Beschikbaar (u)": {
    "en": "Available (h)",
    "de": "Verfügbar (Std.)"
  },
  "Beschikbaar zijn de ingevulde projecturen. Elke invoer hoort bij één project en afdeling, over het hele project. Deze bedragen zijn dezelfde als in Projecten. Automatisch verdeelde Gantt-taken volgen het aangepaste projectbudget.": {
    "en": "Available means the entered project hours. Each entry belongs to one project and department for the entire project. These amounts match those in Projects. Automatically distributed Gantt tasks follow the adjusted project budget.",
    "de": "Verfügbar sind die eingetragenen Projektstunden. Jeder Eintrag gehört zu einem Projekt und einer Abteilung für das gesamte Projekt. Diese Werte entsprechen denen unter Projekte. Automatisch verteilte Gantt-Aufgaben folgen dem angepassten Projektbudget."
  },
  "Beschikbaar": {
    "en": "Available",
    "de": "Verfügbar"
  },
  "Beschikbaarheid als gezamenlijke basis": {
    "en": "Availability as a shared basis",
    "de": "Verfügbarkeit als gemeinsame Grundlage"
  },
  "Beschikbaarheid": {
    "en": "Availability",
    "de": "Verfügbarkeit"
  },
  "Beschikbare afdelingsuren in de gekozen periode. Klik om de personeelscapaciteit te wijzigen.": {
    "en": "Available department hours in the selected period. Click to change staffing capacity.",
    "de": "Verfügbare Abteilungsstunden im ausgewählten Zeitraum. Klicken Sie, um die Personalkapazität zu ändern."
  },
  "Beschikbare herstelpunten laden…": {
    "en": "Loading available recovery points…",
    "de": "Verfügbare Wiederherstellungspunkte werden geladen…"
  },
  "Beschikbare projecturen wijzigen. Enter of Tab slaat op; Escape annuleert.": {
    "en": "Change available project hours. Enter or Tab saves; Escape cancels.",
    "de": "Verfügbare Projektstunden ändern. Eingabe oder Tab speichert; Escape bricht ab."
  },
  "Beschikbare uren": {
    "en": "Available hours",
    "de": "Verfügbare Stunden"
  },
  "Beschrijvende rollenafspraken. Beheer echte accounttoegang bij Gebruikers en toegangsrechten.": {
    "en": "Descriptive role agreements. Manage actual account access under Users and permissions.",
    "de": "Beschreibende Rollenvereinbarungen. Tatsächlichen Kontozugriff unter Benutzer und Berechtigungen verwalten."
  },
  "Beschrijving": {
    "en": "Description",
    "de": "Beschreibung"
  },
  "Bestaande fasen en taken vervangen door de gekozen template? Opgeslagen revisies blijven behouden.": {
    "en": "Replace existing phases and tasks with the selected template? Saved revisions will be retained.",
    "de": "Bestehende Phasen und Aufgaben durch die ausgewählte Vorlage ersetzen? Gespeicherte Revisionen bleiben erhalten."
  },
  "Bestaande werkvoorraad kan als vertrekpunt worden gekozen.": {
    "en": "Existing backlog can be selected as the starting point.",
    "de": "Ein vorhandener Arbeitsvorrat kann als Ausgangspunkt ausgewählt werden."
  },
  "Bestand lezen mislukt": {
    "en": "Could not read file",
    "de": "Datei konnte nicht gelesen werden"
  },
  "Bestand of tekst → analyse → gecontroleerd toepassen. Maximaal 8 MB.": {
    "en": "File or text → analysis → controlled application. Maximum 8 MB.",
    "de": "Datei oder Text → Analyse → kontrolliertes Anwenden. Maximal 8 MB."
  },
  "Bestand openen": {
    "en": "Open file",
    "de": "Datei öffnen"
  },
  "Bestanden niet bereikbaar": {
    "en": "Files unavailable",
    "de": "Dateien nicht erreichbar"
  },
  "Betrokken taken": {
    "en": "Related tasks",
    "de": "Betroffene Aufgaben"
  },
  "Betrokken": {
    "en": "Related",
    "de": "Betroffen"
  },
  "Beveiliging": {
    "en": "Security",
    "de": "Sicherheit"
  },
  "Bevestig dat het taakbereik tot de gekozen datum wordt uitgebreid.": {
    "en": "Confirm that the task range will be extended to the selected date.",
    "de": "Bestätigen Sie die Erweiterung des Aufgabenzeitraums bis zum ausgewählten Datum."
  },
  "Bevestig het uitbreiden van het taakbereik om uren op deze dag toe te voegen.": {
    "en": "Confirm extending the task range to add hours on this day.",
    "de": "Bestätigen Sie die Erweiterung des Aufgabenzeitraums, um an diesem Tag Stunden hinzuzufügen."
  },
  "Bevestiging bedrijfsherstel": {
    "en": "Company recovery confirmation",
    "de": "Bestätigung der Unternehmenswiederherstellung"
  },
  "Bewerk benodigde uren per afdeling": {
    "en": "Edit required hours per department",
    "de": "Benötigte Stunden je Abteilung bearbeiten"
  },
  "Bewerk": {
    "en": "Edit",
    "de": "Bearbeiten"
  },
  "Bewerken": {
    "en": "Edit",
    "de": "Bearbeiten"
  },
  "Bezet": {
    "en": "Occupied",
    "de": "Belegt"
  },
  "Bezetting en heatmap vanuit Gantt-uren per dag.": {
    "en": "Utilisation and heatmap based on daily Gantt hours.",
    "de": "Auslastung und Heatmap auf Basis täglicher Gantt-Stunden."
  },
  "Bezetting per afdeling": {
    "en": "Utilisation by department",
    "de": "Auslastung je Abteilung"
  },
  "Beëindigen is niet gelukt.": {
    "en": "Could not end the session.",
    "de": "Beenden fehlgeschlagen."
  },
  "Bijbehorende planningen": {
    "en": "Related schedules",
    "de": "Zugehörige Planungen"
  },
  "Bijv. Eerste planning ter controle": {
    "en": "E.g. Initial schedule for review",
    "de": "Z. B. Erstplanung zur Prüfung"
  },
  "Bijwerken": {
    "en": "Update",
    "de": "Aktualisieren"
  },
  "Binnen budget": {
    "en": "Within budget",
    "de": "Im Budget"
  },
  "Blad": {
    "en": "Sheet",
    "de": "Blatt"
  },
  "Breed · 165%": {
    "en": "Wide · 165%",
    "de": "Breit · 165 %"
  },
  "Breedte takentabel": {
    "en": "Task table width",
    "de": "Breite der Aufgabentabelle"
  },
  "Breedte": {
    "en": "Width",
    "de": "Breite"
  },
  "Bron: lokale auditlog. De serveraudit kon niet worden geladen.": {
    "en": "Source: local audit log. The server audit could not be loaded.",
    "de": "Quelle: lokales Änderungsprotokoll. Das Serverprotokoll konnte nicht geladen werden."
  },
  "Bron: lokale auditlog.": {
    "en": "Source: local audit log.",
    "de": "Quelle: lokales Änderungsprotokoll."
  },
  "Bron: serveraudit ·": {
    "en": "Source: server audit ·",
    "de": "Quelle: Serverprotokoll ·"
  },
  "Brondata": {
    "en": "Source data",
    "de": "Quelldaten"
  },
  "Bronregels / WHY": {
    "en": "Source rows / WHY",
    "de": "Quellzeilen / WHY"
  },
  "Bronregels voor {0} in de gekozen periode: {1} uur ingepland": {
    "en": "Source rows for {0} in the selected period: {1} hours scheduled",
    "de": "Quellzeilen für {0} im ausgewählten Zeitraum: {1} Stunden eingeplant"
  },
  "Bronregels": {
    "en": "Source rows",
    "de": "Quellzeilen"
  },
  "Bruin": {
    "en": "Brown",
    "de": "Braun"
  },
  "CAPACITEIT PER AFDELING": {
    "en": "CAPACITY BY DEPARTMENT",
    "de": "KAPAZITÄT JE ABTEILUNG"
  },
  "CAPACITEITSOVERZICHT": {
    "en": "CAPACITY OVERVIEW",
    "de": "KAPAZITÄTSÜBERSICHT"
  },
  "CAPACITY PLANNING": {
    "en": "CAPACITY PLANNING",
    "de": "KAPAZITÄTSPLANUNG"
  },
  "CSV bevat een niet afgesloten tekstveld tussen aanhalingstekens.": {
    "en": "CSV contains an unclosed quoted text field.",
    "de": "Die CSV-Datei enthält ein nicht geschlossenes Textfeld in Anführungszeichen."
  },
  "CSV en Excel gebruiken afzonderlijke importpaden. Excel toont vóór importeren een voorbeeld. Een benodigde afdeling maakt u bij Instellingen aan.": {
    "en": "CSV and Excel use separate import paths. Excel shows a preview before importing. Create any required department in Settings.",
    "de": "CSV und Excel verwenden separate Importwege. Excel zeigt vor dem Import eine Vorschau. Benötigte Abteilungen unter Einstellungen anlegen."
  },
  "CSV export": {
    "en": "CSV export",
    "de": "CSV-Export"
  },
  "CSV geëxporteerd": {
    "en": "CSV exported",
    "de": "CSV exportiert"
  },
  "CSV import": {
    "en": "CSV import",
    "de": "CSV-Import"
  },
  "CSV-bestand met projecten": {
    "en": "CSV file with projects",
    "de": "CSV-Datei mit Projekten"
  },
  "CSV-bestand met resources": {
    "en": "CSV file with resources",
    "de": "CSV-Datei mit Ressourcen"
  },
  "CSV-bestand met toewijzingen": {
    "en": "CSV file with assignments",
    "de": "CSV-Datei mit Zuordnungen"
  },
  "CSV-import koppelt aan projectnummer en resourcenaam. Maak een benodigde afdeling eerst aan bij Instellingen. De import voegt geen afdelingen toe. Bij ongeldige regels wordt het bestand niet gedeeltelijk toegepast.": {
    "en": "CSV import matches project numbers and resource names. Create any required department in Settings first. Import does not add departments. Files with invalid rows are not partially applied.",
    "de": "Der CSV-Import ordnet anhand von Projektnummer und Ressourcenname zu. Benötigte Abteilungen zuerst unter Einstellungen anlegen. Der Import fügt keine Abteilungen hinzu. Dateien mit ungültigen Zeilen werden nicht teilweise übernommen."
  },
  "CSV: alle live modelrijen": {
    "en": "CSV: all live model rows",
    "de": "CSV: alle aktuellen Modellzeilen"
  },
  "CSV: geselecteerde regels": {
    "en": "CSV: selected rows",
    "de": "CSV: ausgewählte Zeilen"
  },
  "CSV: geselecteerde revisie": {
    "en": "CSV: selected revision",
    "de": "CSV: ausgewählte Revision"
  },
  "CSV: zichtbare filterset": {
    "en": "CSV: visible filtered rows",
    "de": "CSV: sichtbare gefilterte Zeilen"
  },
  "CWS Planning module": {
    "en": "CWS Planning module",
    "de": "CWS-Planning-Modul"
  },
  "CWS Planning": {
    "en": "CWS Planning",
    "de": "CWS Planning"
  },
  "CWS store is nog niet geladen.": {
    "en": "CWS store has not loaded yet.",
    "de": "Der CWS-Datenspeicher ist noch nicht geladen."
  },
  "CWS – Audit log": {
    "en": "CWS – Audit log",
    "de": "CWS – Änderungsprotokoll"
  },
  "CWS": {
    "en": "CWS",
    "de": "CWS"
  },
  "CWS.mutate vereist een mutatiefunctie.": {
    "en": "CWS.mutate requires a mutation function.",
    "de": "CWS.mutate benötigt eine Änderungsfunktion."
  },
  "Capaciteit = beschikbare afdelingsuren volgens medewerkers, kalender en eventuele dagcorrecties. Benodigd = ingevulde planninguren binnen dezelfde datumkolom. Verschil = capaciteit − benodigd. Het totaal links omvat de volledige gekozen periode. Rood = tekort; groen = over; nul is neutraal. Grijs = geen werkdag.": {
    "en": "Capacity = available department hours based on staff, calendar and any daily corrections. Required = entered scheduled hours within the same date column. Difference = capacity − required. The total on the left covers the entire selected period. Red = shortage; green = surplus; zero is neutral. Grey = non-working day.",
    "de": "Kapazität = verfügbare Abteilungsstunden gemäß Mitarbeitenden, Kalender und Tageskorrekturen. Bedarf = eingetragene Planstunden derselben Datumsspalte. Differenz = Kapazität − Bedarf. Die Summe links umfasst den gesamten ausgewählten Zeitraum. Rot = Fehlmenge; Grün = Überschuss; Null ist neutral. Grau = kein Arbeitstag."
  },
  "Capaciteit afdeling selecteren": {
    "en": "Select capacity department",
    "de": "Abteilung für Kapazität auswählen"
  },
  "Capaciteit bijgewerkt. Opslag wordt automatisch bevestigd.": {
    "en": "Capacity updated. Saving is confirmed automatically.",
    "de": "Kapazität aktualisiert. Die Speicherung wird automatisch bestätigt."
  },
  "Capaciteit is nog niet beschikbaar.": {
    "en": "Capacity is not yet available.",
    "de": "Die Kapazität ist noch nicht verfügbar."
  },
  "Capaciteit kon niet laden. Probeer het scherm opnieuw te openen.": {
    "en": "Could not load capacity. Try reopening the screen.",
    "de": "Die Kapazität konnte nicht geladen werden. Öffnen Sie die Ansicht erneut."
  },
  "Capaciteit overzicht": {
    "en": "Capacity overview",
    "de": "Kapazitätsübersicht"
  },
  "Capaciteit per afdeling": {
    "en": "Capacity by department",
    "de": "Kapazität je Abteilung"
  },
  "Capaciteit per periode": {
    "en": "Capacity by period",
    "de": "Kapazität je Zeitraum"
  },
  "Capaciteit per project (alle data)": {
    "en": "Capacity by project (all dates)",
    "de": "Kapazität je Projekt (alle Daten)"
  },
  "Capaciteit per project (week)": {
    "en": "Capacity by project (week)",
    "de": "Kapazität je Projekt (Woche)"
  },
  "Capaciteit status selecteren": {
    "en": "Select capacity status",
    "de": "Kapazitätsstatus auswählen"
  },
  "Capaciteit · CWS Planning": {
    "en": "Capacity · CWS Planning",
    "de": "Kapazität · CWS Planning"
  },
  "Capaciteit · afdrukken": {
    "en": "Capacity · print",
    "de": "Kapazität · Drucken"
  },
  "Capaciteit – A3": {
    "en": "Capacity – A3",
    "de": "Kapazität – A3"
  },
  "Capaciteit – uurtypen": {
    "en": "Capacity – hour types",
    "de": "Kapazität – Stundenarten"
  },
  "Capaciteit": {
    "en": "Capacity",
    "de": "Kapazität"
  },
  "Capaciteitsacties en filters": {
    "en": "Capacity actions and filters",
    "de": "Kapazitätsaktionen und Filter"
  },
  "Capaciteitsmatrix": {
    "en": "Capacity matrix",
    "de": "Kapazitätsmatrix"
  },
  "Capaciteitsopmerking {0} op {1}": {
    "en": "Capacity note {0} on {1}",
    "de": "Kapazitätsnotiz {0} am {1}"
  },
  "Capaciteitsoverzicht kon niet worden geladen. Sluit dit venster en probeer opnieuw.": {
    "en": "Could not load the capacity overview. Close this window and try again.",
    "de": "Die Kapazitätsübersicht konnte nicht geladen werden. Schließen Sie dieses Fenster und versuchen Sie es erneut."
  },
  "Capaciteitsoverzicht wordt voorbereid...": {
    "en": "Preparing capacity overview...",
    "de": "Kapazitätsübersicht wird vorbereitet..."
  },
  "Capaciteitsperiode": {
    "en": "Capacity period",
    "de": "Kapazitätszeitraum"
  },
  "Capaciteitstotalen": {
    "en": "Capacity totals",
    "de": "Kapazitätssummen"
  },
  "Capaciteitsweergave en filters": {
    "en": "Capacity view and filters",
    "de": "Kapazitätsansicht und Filter"
  },
  "Categorieën en tags.": {
    "en": "Categories and tags.",
    "de": "Kategorien und Schlagwörter."
  },
  "Centraal conflictcenter met oorzaken en oplossuggesties.": {
    "en": "Central conflict overview with causes and suggested solutions.",
    "de": "Zentrale Konfliktübersicht mit Ursachen und Lösungsvorschlägen."
  },
  "Centrale opslag is niet beschikbaar.": {
    "en": "Central storage is unavailable.",
    "de": "Der zentrale Speicher ist nicht verfügbar."
  },
  "Chauffeur": {
    "en": "Driver",
    "de": "Fahrer"
  },
  "Circulaire afhankelijkheid geweigerd": {
    "en": "Circular dependency rejected",
    "de": "Zyklische Abhängigkeit abgelehnt"
  },
  "Code": {
    "en": "Code",
    "de": "Code"
  },
  "Compact · 75%": {
    "en": "Compact · 75%",
    "de": "Kompakt · 75 %"
  },
  "Compact": {
    "en": "Compact",
    "de": "Kompakt"
  },
  "Compacte rijen": {
    "en": "Compact rows",
    "de": "Kompakte Zeilen"
  },
  "Concept": {
    "en": "Draft",
    "de": "Entwurf"
  },
  "Conflicten": {
    "en": "Conflicts",
    "de": "Konflikte"
  },
  "Contactpersonen": {
    "en": "Contacts",
    "de": "Ansprechpartner"
  },
  "Controle kon niet worden afgerond": {
    "en": "Could not complete the check",
    "de": "Die Prüfung konnte nicht abgeschlossen werden"
  },
  "Controle van planning, opslag en instellingen": {
    "en": "Check planning, storage and settings",
    "de": "Planung, Speicherung und Einstellungen prüfen"
  },
  "Controle van verbinding, aanmelding, planning, logo en afdrukinstellingen": {
    "en": "Check connection, sign-in, planning, logo and print settings",
    "de": "Verbindung, Anmeldung, Planung, Logo und Druckeinstellungen prüfen"
  },
  "Controle": {
    "en": "Check",
    "de": "Prüfung"
  },
  "Controleer datum, start en uren.": {
    "en": "Check date, start and hours.",
    "de": "Datum, Beginn und Stunden prüfen."
  },
  "Controleer je bedrijfsomgeving": {
    "en": "Check your company workspace",
    "de": "Unternehmensumgebung prüfen"
  },
  "Controleer wijzigingen, saves en systeemacties.": {
    "en": "Review changes, saves and system actions.",
    "de": "Änderungen, Speichervorgänge und Systemaktionen prüfen."
  },
  "Ctrl K": {
    "en": "Ctrl K",
    "de": "Strg K"
  },
  "Ctrl+K zoekt in projecten, taken, werknemers, afdelingen, weken en documenten.": {
    "en": "Ctrl+K searches projects, tasks, employees, departments, weeks and documents.",
    "de": "Strg+K durchsucht Projekte, Aufgaben, Mitarbeitende, Abteilungen, Wochen und Dokumente."
  },
  "Ctrl/Command-klik om meerdere regels te selecteren. De regelvolgorde verandert de afhankelijkheden niet. Ongeldige of circulaire koppelingen worden bij opslaan geweigerd.": {
    "en": "Ctrl/Command-click to select multiple rows. Row order does not change dependencies. Invalid or circular links are rejected on save.",
    "de": "Mit Strg-/Command-Klick mehrere Zeilen auswählen. Die Zeilenreihenfolge ändert keine Abhängigkeiten. Ungültige oder zyklische Verknüpfungen werden beim Speichern abgelehnt."
  },
  "Cyaan": {
    "en": "Cyan",
    "de": "Cyan"
  },
  "D1 chunk manifest mist version/chunkCount.": {
    "en": "D1 chunk manifest is missing version/chunkCount.",
    "de": "Im D1-Chunk-Manifest fehlen version/chunkCount."
  },
  "D1 chunked state manifest bevat geen chunks.": {
    "en": "D1 chunked state manifest contains no chunks.",
    "de": "Das D1-Manifest des aufgeteilten Datenstands enthält keine Chunks."
  },
  "DATA LEEGMAKEN": {
    "en": "DATA LEEGMAKEN",
    "de": "DATA LEEGMAKEN"
  },
  "DEMO OVERSCHRIJVEN": {
    "en": "DEMO OVERSCHRIJVEN",
    "de": "DEMO OVERSCHRIJVEN"
  },
  "Dag aan bestaande taak toevoegen": {
    "en": "Add day to existing task",
    "de": "Tag zu bestehender Aufgabe hinzufügen"
  },
  "Dag moet 1 tot en met 5 zijn.": {
    "en": "Day must be between 1 and 5.",
    "de": "Der Tag muss zwischen 1 und 5 liegen."
  },
  "Dag": {
    "en": "Day",
    "de": "Tag"
  },
  "Dagen": {
    "en": "Days",
    "de": "Tage"
  },
  "Daguren bijgewerkt in Gantt en capaciteit. Opslag wordt automatisch bevestigd.": {
    "en": "Daily hours updated in Gantt and capacity. Saving is confirmed automatically.",
    "de": "Tagesstunden in Gantt und Kapazität aktualisiert. Die Speicherung wird automatisch bestätigt."
  },
  "Daguren wijzigen voor {0}": {
    "en": "Change daily hours for {0}",
    "de": "Tagesstunden für {0} ändern"
  },
  "Daguren wijzigen": {
    "en": "Change daily hours",
    "de": "Tagesstunden ändern"
  },
  "Daguren": {
    "en": "Daily hours",
    "de": "Tagesstunden"
  },
  "Dagurenwijzigingen ontbreken.": {
    "en": "Daily hour changes are missing.",
    "de": "Änderungen der Tagesstunden fehlen."
  },
  "Dashboard doorzoeken": {
    "en": "Search dashboard",
    "de": "Dashboard durchsuchen"
  },
  "Dashboard": {
    "en": "Dashboard",
    "de": "Dashboard"
  },
  "Data beheer is bewust verplaatst naar Instellingen. Importeren, demo data laden en data leegmaken zijn beheeracties. Demo data en data leegmaken vragen altijd om een exacte tekstbevestiging voordat er iets wordt toegepast.": {
    "en": "Data management has been moved to Settings. Importing, loading demo data and clearing data are administrative actions. Loading demo data and clearing data always require an exact confirmation text before anything is applied.",
    "de": "Die Datenverwaltung befindet sich unter Einstellungen. Import, Laden von Demodaten und Leeren von Daten sind Verwaltungsaktionen. Demodaten und das Leeren erfordern immer eine genaue Textbestätigung, bevor Änderungen erfolgen."
  },
  "Data beheer": {
    "en": "Data management",
    "de": "Datenverwaltung"
  },
  "Data geleegd": {
    "en": "Data cleared",
    "de": "Daten geleert"
  },
  "Data geleegd.": {
    "en": "Data cleared.",
    "de": "Daten geleert."
  },
  "Data leeg maken": {
    "en": "Clear data",
    "de": "Daten leeren"
  },
  "Data leegmaken geblokkeerd; bestaande planning blijft veilig.": {
    "en": "Clearing data was blocked; existing planning remains safe.",
    "de": "Das Leeren wurde gesperrt; die bestehende Planung bleibt erhalten."
  },
  "Data leegmaken": {
    "en": "Clear data",
    "de": "Daten leeren"
  },
  "Dataset doorzoeken": {
    "en": "Search dataset",
    "de": "Datensatz durchsuchen"
  },
  "Datum, project, taak of afdeling": {
    "en": "Date, project, task or department",
    "de": "Datum, Projekt, Aufgabe oder Abteilung"
  },
  "Datum": {
    "en": "Date",
    "de": "Datum"
  },
  "Datumformat": {
    "en": "Date format",
    "de": "Datumsformat"
  },
  "Datumuitzonderingen in de bedrijfskalender blijven gelden.": {
    "en": "Date exceptions in the company calendar still apply.",
    "de": "Datumsausnahmen im Unternehmenskalender bleiben wirksam."
  },
  "De actieve projectstatus volgt de opgeslagen fasen in de Gantt. Kies Gereed om het project af te ronden.": {
    "en": "The active project status follows the saved Gantt phases. Choose Completed to finish the project.",
    "de": "Der aktive Projektstatus folgt den gespeicherten Gantt-Phasen. Wählen Sie Abgeschlossen, um das Projekt abzuschließen."
  },
  "De afdelingentabel is ongeldig.": {
    "en": "The department table is invalid.",
    "de": "Die Abteilungstabelle ist ungültig."
  },
  "De afdelingskeuze blijft bij beide opties gelden.": {
    "en": "The department selection applies to both options.",
    "de": "Die Abteilungsauswahl gilt für beide Optionen."
  },
  "De afdrukinstellingen zijn gewijzigd. Controleer het nieuwe voorbeeld en druk opnieuw af.": {
    "en": "Print settings have changed. Check the new preview and print again.",
    "de": "Die Druckeinstellungen wurden geändert. Prüfen Sie die neue Vorschau und drucken Sie erneut."
  },
  "De afdrukmodule wordt nog geladen. Probeer opnieuw.": {
    "en": "The print module is still loading. Try again.",
    "de": "Das Druckmodul wird noch geladen. Bitte erneut versuchen."
  },
  "De bedrijfskeuze is gewijzigd. Open de afdruk opnieuw.": {
    "en": "The selected company changed. Open the printout again.",
    "de": "Die Unternehmensauswahl wurde geändert. Öffnen Sie den Ausdruck erneut."
  },
  "De bedrijfskeuze is gewijzigd. Open de planning opnieuw voordat u afdrukt.": {
    "en": "The selected company changed. Reopen the schedule before printing.",
    "de": "Die Unternehmensauswahl wurde geändert. Öffnen Sie die Planung vor dem Drucken erneut."
  },
  "De bedrijfsomgeving kon niet worden gecontroleerd.": {
    "en": "Could not verify the company workspace.",
    "de": "Die Unternehmensumgebung konnte nicht überprüft werden."
  },
  "De berekening leverde geen geldige capaciteitsuitkomst op.": {
    "en": "The calculation produced no valid capacity result.",
    "de": "Die Berechnung ergab kein gültiges Kapazitätsergebnis."
  },
  "De bestemming voor gekoppelde rijen is ongeldig.": {
    "en": "The destination for linked rows is invalid.",
    "de": "Das Ziel für verknüpfte Zeilen ist ungültig."
  },
  "De bronregel bestaat niet meer op deze datum.": {
    "en": "The source row no longer exists on this date.",
    "de": "Die Quellzeile existiert an diesem Datum nicht mehr."
  },
  "De centrale plek voor stamgegevens en voorkeuren": {
    "en": "The central place for master data and preferences",
    "de": "Die zentrale Stelle für Stammdaten und Einstellungen"
  },
  "De dagurenmodule wordt nog geladen. Probeer opnieuw.": {
    "en": "The daily hours module is still loading. Try again.",
    "de": "Das Tagesstundenmodul wird noch geladen. Bitte erneut versuchen."
  },
  "De drie projectstatussen zijn ingesteld. Bestaande beschrijvingen zijn bewaard.": {
    "en": "The three project statuses have been configured. Existing descriptions have been retained.",
    "de": "Die drei Projektstatus wurden eingerichtet. Bestehende Beschreibungen wurden beibehalten."
  },
  "De einddatum ligt vóór de begindatum.": {
    "en": "The end date is before the start date.",
    "de": "Das Enddatum liegt vor dem Startdatum."
  },
  "De gedeelde dagurenmodule is nog niet geladen.": {
    "en": "The shared daily hours module has not loaded yet.",
    "de": "Das gemeinsame Tagesstundenmodul ist noch nicht geladen."
  },
  "De gedeelde opslag heeft deze wijziging niet bevestigd.": {
    "en": "Shared storage has not confirmed this change.",
    "de": "Der gemeinsame Speicher hat diese Änderung nicht bestätigt."
  },
  "De gedeelde planning is tijdelijk niet bereikbaar. Controleer de verbinding; lokaal bewaarde wijzigingen zijn nog niet gedeeld.": {
    "en": "The shared schedule is temporarily unavailable. Check your connection; locally saved changes have not yet been shared.",
    "de": "Die gemeinsame Planung ist vorübergehend nicht erreichbar. Prüfen Sie die Verbindung; lokal gespeicherte Änderungen sind noch nicht geteilt."
  },
  "De herstelkopie bevat ongeldige of onbekende projectgegevens.": {
    "en": "The recovery copy contains invalid or unknown project data.",
    "de": "Die Wiederherstellungskopie enthält ungültige oder unbekannte Projektdaten."
  },
  "De huidige controles geven geen aandachtspunten.": {
    "en": "The current checks found no issues requiring attention.",
    "de": "Die aktuellen Prüfungen ergeben keine Hinweise."
  },
  "De huidige filters en kolommen blijven behouden.": {
    "en": "Current filters and columns are retained.",
    "de": "Aktuelle Filter und Spalten bleiben erhalten."
  },
  "De huidige invoer kon niet worden opgeslagen. Controleer het geopende veld.": {
    "en": "The current input could not be saved. Check the open field.",
    "de": "Die aktuelle Eingabe konnte nicht gespeichert werden. Prüfen Sie das geöffnete Feld."
  },
  "De huidige wijzigingen zijn bevestigd in de gedeelde planning.": {
    "en": "Current changes have been confirmed in the shared schedule.",
    "de": "Die aktuellen Änderungen wurden in der gemeinsamen Planung bestätigt."
  },
  "De importtekst is gewijzigd. Analyseer deze inhoud opnieuw.": {
    "en": "The import text changed. Analyse this content again.",
    "de": "Der Importtext wurde geändert. Analysieren Sie diesen Inhalt erneut."
  },
  "De instellingen konden niet worden geopend. Sluit dit venster en probeer opnieuw.": {
    "en": "Could not open settings. Close this window and try again.",
    "de": "Die Einstellungen konnten nicht geöffnet werden. Schließen Sie dieses Fenster und versuchen Sie es erneut."
  },
  "De instellingen konden niet worden geopend.": {
    "en": "Could not open settings.",
    "de": "Die Einstellungen konnten nicht geöffnet werden."
  },
  "De medewerker is niet meer aanwezig.": {
    "en": "The employee is no longer available.",
    "de": "Die Person ist nicht mehr vorhanden."
  },
  "De nieuwe regel behoudt de bronkoppeling.": {
    "en": "The new row retains its source link.",
    "de": "Die neue Zeile behält ihre Quellverknüpfung."
  },
  "De oorspronkelijke gedeelde planning ontbreekt. Laad deze opnieuw voordat u opslaat.": {
    "en": "The original shared schedule is missing. Reload it before saving.",
    "de": "Die ursprüngliche gemeinsame Planung fehlt. Laden Sie sie vor dem Speichern erneut."
  },
  "De oorspronkelijke projectplanning ontbreekt. Open deze opnieuw.": {
    "en": "The original project schedule is missing. Open it again.",
    "de": "Die ursprüngliche Projektplanung fehlt. Öffnen Sie sie erneut."
  },
  "Deze wijziging valt buiten je huidige projectrechten. Open de planning opnieuw. Je wijzigingen blijven lokaal bewaard.": {
    "en": "This change is outside your current project permissions. Open the schedule again. Your changes remain saved locally.",
    "de": "Diese Änderung liegt außerhalb Ihrer aktuellen Projektberechtigungen. Öffnen Sie die Planung erneut. Ihre Änderungen bleiben lokal gespeichert."
  },
  "Je projectrechten zijn gewijzigd. Open de planning opnieuw. Je wijzigingen blijven lokaal bewaard.": {
    "en": "Your project permissions have changed. Open the schedule again. Your changes remain saved locally.",
    "de": "Ihre Projektberechtigungen wurden geändert. Öffnen Sie die Planung erneut. Ihre Änderungen bleiben lokal gespeichert."
  },
  "Niet opgeslagen - projectrechten controleren": {
    "en": "Not saved - check project permissions",
    "de": "Nicht gespeichert - Projektberechtigungen prüfen"
  },
  "De periode voor daguren is te lang.": {
    "en": "The period for daily hours is too long.",
    "de": "Der Zeitraum für Tagesstunden ist zu lang."
  },
  "De planning kon niet worden geladen. Probeer opnieuw of open Meldingen voor herstel.": {
    "en": "Could not load planning. Try again or open Notifications for recovery.",
    "de": "Die Planung konnte nicht geladen werden. Versuchen Sie es erneut oder öffnen Sie Meldungen zur Wiederherstellung."
  },
  "De planning probeert de verbinding automatisch te herstellen.": {
    "en": "Planning is trying to restore the connection automatically.",
    "de": "Die Planung versucht, die Verbindung automatisch wiederherzustellen."
  },
  "De projecturen zijn ondertussen gewijzigd. Open de actuele uren opnieuw.": {
    "en": "Project hours changed in the meantime. Reopen the current hours.",
    "de": "Die Projektstunden wurden inzwischen geändert. Öffnen Sie die aktuellen Stunden erneut."
  },
  "De taaklijst toont alle regels onder elkaar. De kalender groepeert alle taken per dag.": {
    "en": "The task list displays all rows below each other. The calendar groups all tasks by day.",
    "de": "Die Aufgabenliste zeigt alle Zeilen untereinander. Der Kalender gruppiert alle Aufgaben nach Tag."
  },
  "De uitnodiging voor {0} is geregistreerd en": {
    "en": "The invitation for {0} has been registered and",
    "de": "Die Einladung für {0} wurde registriert und"
  },
  "De uren in dit veld zijn ondertussen gewijzigd. Uw invoer is behouden. Annuleer en open het veld opnieuw om de actuele uren te gebruiken.": {
    "en": "The hours in this field changed in the meantime. Your input has been retained. Cancel and reopen the field to use the current hours.",
    "de": "Die Stunden in diesem Feld wurden inzwischen geändert. Ihre Eingabe bleibt erhalten. Brechen Sie ab und öffnen Sie das Feld erneut, um die aktuellen Stunden zu verwenden."
  },
  "De vier beschikbare accountrollen en hun geldende scope. Extra werkafspraken blijven afzonderlijk bewaard.": {
    "en": "The four available account roles and their current scope. Additional working agreements are stored separately.",
    "de": "Die vier verfügbaren Kontorollen und ihr geltender Umfang. Zusätzliche Arbeitsvereinbarungen werden separat gespeichert."
  },
  "De wijziging is niet geaccepteerd. Uw invoer blijft hier staan.": {
    "en": "The change was not accepted. Your input remains here.",
    "de": "Die Änderung wurde nicht akzeptiert. Ihre Eingabe bleibt hier erhalten."
  },
  "De wijziging is nog niet gedeeld. Zie Meldingen.": {
    "en": "The change has not yet been shared. See Notifications.",
    "de": "Die Änderung wurde noch nicht geteilt. Siehe Meldungen."
  },
  "De wijziging is nog niet opgeslagen.": {
    "en": "The change has not yet been saved.",
    "de": "Die Änderung wurde noch nicht gespeichert."
  },
  "De wijziging kon niet worden toegepast.": {
    "en": "Could not apply the change.",
    "de": "Die Änderung konnte nicht angewendet werden."
  },
  "December": {
    "en": "December",
    "de": "Dezember"
  },
  "Default rol kan niet weg": {
    "en": "The default role cannot be removed",
    "de": "Die Standardrolle kann nicht entfernt werden"
  },
  "Definitief": {
    "en": "Final",
    "de": "Endgültig"
  },
  "Demo data geblokkeerd; bestaande planning blijft veilig.": {
    "en": "Demo data was blocked; existing planning remains safe.",
    "de": "Demodaten wurden gesperrt; die bestehende Planung bleibt erhalten."
  },
  "Demo data geladen.": {
    "en": "Demo data loaded.",
    "de": "Demodaten geladen."
  },
  "Demo data gevuld": {
    "en": "Demo data populated",
    "de": "Demodaten eingefügt"
  },
  "Demo data laden": {
    "en": "Load demo data",
    "de": "Demodaten laden"
  },
  "Demo data vullen": {
    "en": "Populate demo data",
    "de": "Demodaten einfügen"
  },
  "Details bekijken": {
    "en": "View details",
    "de": "Details anzeigen"
  },
  "Details van de geselecteerde logregel": {
    "en": "Details of the selected log entry",
    "de": "Details des ausgewählten Protokolleintrags"
  },
  "Details van": {
    "en": "Details of",
    "de": "Details von"
  },
  "Details": {
    "en": "Details",
    "de": "Details"
  },
  "Deze actie kon niet worden uitgevoerd.": {
    "en": "Could not perform this action.",
    "de": "Diese Aktion konnte nicht ausgeführt werden."
  },
  "Deze beheeracties vragen een exacte tekstbevestiging. Bewaar eerst een herstelkopie of JSON-export.": {
    "en": "These administrative actions require an exact text confirmation. Save a recovery copy or JSON export first.",
    "de": "Diese Verwaltungsaktionen erfordern eine genaue Textbestätigung. Speichern Sie zuerst eine Wiederherstellungskopie oder einen JSON-Export."
  },
  "Deze bewerking is hier niet mogelijk.": {
    "en": "This operation is not possible here.",
    "de": "Diese Bearbeitung ist hier nicht möglich."
  },
  "Deze bronuren zijn alleen leesbaar.": {
    "en": "These source hours are read-only.",
    "de": "Diese Quellstunden sind schreibgeschützt."
  },
  "Deze browser ondersteunt geen native ZIP/Deflate uitlezing. Gebruik Chrome/Edge actueel of upload een CSV-export.": {
    "en": "This browser does not support native ZIP/Deflate reading. Use an up-to-date Chrome/Edge browser or upload a CSV export.",
    "de": "Dieser Browser unterstützt kein natives Lesen von ZIP/Deflate. Verwenden Sie eine aktuelle Version von Chrome/Edge oder laden Sie einen CSV-Export hoch."
  },
  "Deze capaciteit is voor uw rol alleen leesbaar.": {
    "en": "This capacity is read-only for your role.",
    "de": "Diese Kapazität ist für Ihre Rolle schreibgeschützt."
  },
  "Deze check gebruikt de live state en is bedoeld als snelle werkbaarheidscontrole voor planning, rollen, mail en data-integriteit.": {
    "en": "This check uses the live state and provides a quick operational check of planning, roles, email and data integrity.",
    "de": "Diese Prüfung verwendet den aktuellen Datenstand und dient als schnelle Funktionsprüfung von Planung, Rollen, E-Mail und Datenintegrität."
  },
  "Deze datum is niet planbaar volgens de bedrijfskalender.": {
    "en": "This date is unavailable according to the company calendar.",
    "de": "Dieses Datum ist gemäß Unternehmenskalender nicht einplanbar."
  },
  "Deze datum staat al in de tabel.": {
    "en": "This date is already in the table.",
    "de": "Dieses Datum ist bereits in der Tabelle vorhanden."
  },
  "Deze gebeurtenis bevat": {
    "en": "This event contains",
    "de": "Dieses Ereignis enthält"
  },
  "Deze module is niet beschikbaar in je pakket.": {
    "en": "This module is not included in your plan.",
    "de": "Dieses Modul ist in Ihrem Paket nicht verfügbar."
  },
  "Deze notities blijven behouden als werkafspraak. Er wordt vanuit deze registratie geen e-mail verstuurd.": {
    "en": "These notes are retained as a working agreement. No email is sent from this registration.",
    "de": "Diese Notizen bleiben als Arbeitsvereinbarung erhalten. Diese Registrierung versendet keine E-Mail."
  },
  "Deze planning is alleen-lezen.": {
    "en": "This schedule is read-only.",
    "de": "Diese Planung ist schreibgeschützt."
  },
  "Deze rol mag de planning bekijken, maar niet wijzigen.": {
    "en": "This role can view but not change the schedule.",
    "de": "Diese Rolle darf die Planung ansehen, aber nicht ändern."
  },
  "Deze stap bewaart een notitie. Er wordt geen bericht verzonden en geen accounttoegang verleend. Gebruik Medewerker uitnodigen voor een persoonlijke uitnodigingslink.": {
    "en": "This step saves a note. No message is sent and no account access is granted. Use Invite employee for a personal invitation link.",
    "de": "Dieser Schritt speichert eine Notiz. Es wird keine Nachricht versendet und kein Kontozugriff gewährt. Verwenden Sie Mitarbeiter einladen für einen persönlichen Einladungslink."
  },
  "Deze taak heeft vergrendelde verplaatste daguren. Ontgrendel deze eerst.": {
    "en": "This task has locked moved daily hours. Unlock them first.",
    "de": "Diese Aufgabe enthält gesperrte verschobene Tagesstunden. Entsperren Sie diese zuerst."
  },
  "Deze week · ingepland versus personeelscapaciteit": {
    "en": "This week · scheduled versus staffing capacity",
    "de": "Diese Woche · eingeplant gegenüber Personalkapazität"
  },
  "Deze week": {
    "en": "This week",
    "de": "Diese Woche"
  },
  "Dezelfde context in alle tabs": {
    "en": "The same context in all tabs",
    "de": "Derselbe Kontext in allen Registerkarten"
  },
  "Dezelfde dagbron staat meer dan één keer in deze wijziging.": {
    "en": "The same daily source appears more than once in this change.",
    "de": "Dieselbe Tagesquelle kommt in dieser Änderung mehrfach vor."
  },
  "Dezelfde gegevens zijn op meerdere plaatsen gewijzigd. Uw wijzigingen zijn bewaard; vergelijk de verschillen.": {
    "en": "The same data was changed in multiple places. Your changes are retained; compare the differences.",
    "de": "Dieselben Daten wurden an mehreren Stellen geändert. Ihre Änderungen bleiben erhalten; vergleichen Sie die Unterschiede."
  },
  "Di (u)": {
    "en": "Tue (h)",
    "de": "Di (Std.)"
  },
  "Di": {
    "en": "Tue",
    "de": "Di"
  },
  "Diagnose bekijken": {
    "en": "View diagnostics",
    "de": "Diagnose anzeigen"
  },
  "Diagnose en opstartcontrole": {
    "en": "Diagnostics and startup check",
    "de": "Diagnose und Startprüfung"
  },
  "Diagnose": {
    "en": "Diagnostics",
    "de": "Diagnose"
  },
  "Diagram": {
    "en": "Chart",
    "de": "Diagramm"
  },
  "Dichtheid tabellen": {
    "en": "Table density",
    "de": "Tabellendichte"
  },
  "Dichtheid": {
    "en": "Density",
    "de": "Dichte"
  },
  "Dinsdag": {
    "en": "Tuesday",
    "de": "Dienstag"
  },
  "Direct overzicht van planning, aandachtspunten en status.": {
    "en": "Immediate overview of planning, attention items and status.",
    "de": "Direkter Überblick über Planung, Hinweise und Status."
  },
  "Dit blad lijkt geen projectlijst. Verwachte kolommen: Nummer, Projectomschr., Opdrachtgever, Status.": {
    "en": "This sheet does not appear to be a project list. Expected columns: Nummer, Projectomschr., Opdrachtgever, Status.",
    "de": "Dieses Blatt scheint keine Projektliste zu sein. Erwartete Spalten: Nummer, Projectomschr., Opdrachtgever, Status."
  },
  "Dit overzicht toont de beschikbare accountrollen met hun geldende grenzen. Een eigen rolbeschrijving verleent geen extra accounttoegang.": {
    "en": "This overview shows available account roles and their current limits. A custom role description grants no additional account access.",
    "de": "Diese Übersicht zeigt verfügbare Kontorollen mit ihren geltenden Grenzen. Eine eigene Rollenbeschreibung gewährt keinen zusätzlichen Kontozugriff."
  },
  "Dit projectnummer bestaat al. Gebruik de projecteditor of herstel het verwijderde project.": {
    "en": "This project number already exists. Use the project editor or restore the deleted project.",
    "de": "Diese Projektnummer existiert bereits. Verwenden Sie den Projekteditor oder stellen Sie das gelöschte Projekt wieder her."
  },
  "Dit projectnummer is al in gebruik.": {
    "en": "This project number is already in use.",
    "de": "Diese Projektnummer wird bereits verwendet."
  },
  "Dit vak bevat al een weeknotitie. De notitie vervangen?": {
    "en": "This cell already contains a weekly note. Replace it?",
    "de": "Dieses Feld enthält bereits eine Wochennotiz. Notiz ersetzen?"
  },
  "Do (u)": {
    "en": "Thu (h)",
    "de": "Do (Std.)"
  },
  "Do": {
    "en": "Thu",
    "de": "Do"
  },
  "Document": {
    "en": "Document",
    "de": "Dokument"
  },
  "Donderdag": {
    "en": "Thursday",
    "de": "Donnerstag"
  },
  "Donkerblauw": {
    "en": "Dark blue",
    "de": "Dunkelblau"
  },
  "Donkergroen": {
    "en": "Dark green",
    "de": "Dunkelgrün"
  },
  "Donkerrood": {
    "en": "Dark red",
    "de": "Dunkelrot"
  },
  "Download diagnose": {
    "en": "Download diagnostics",
    "de": "Diagnose herunterladen"
  },
  "Download het verschiloverzicht voor alle beschikbare regels.": {
    "en": "Download the comparison for all available rows.",
    "de": "Vergleich für alle verfügbaren Zeilen herunterladen."
  },
  "Druk op Ctrl+C of Cmd+C om de geselecteerde rijen te kopiëren.": {
    "en": "Press Ctrl+C or Cmd+C to copy selected rows.",
    "de": "Drücken Sie Strg+C oder Cmd+C, um ausgewählte Zeilen zu kopieren."
  },
  "Dubbele kolomnamen zijn niet toegestaan.": {
    "en": "Duplicate column names are not allowed.",
    "de": "Doppelte Spaltennamen sind nicht zulässig."
  },
  "Dupliceer rij (⧉)": {
    "en": "Duplicate row (⧉)",
    "de": "Zeile duplizieren (⧉)"
  },
  "Duur in dagen regel {0}": {
    "en": "Duration in days, row {0}",
    "de": "Dauer in Tagen, Zeile {0}"
  },
  "Duur in dagen voor {0}": {
    "en": "Duration in days for {0}",
    "de": "Dauer in Tagen für {0}"
  },
  "Duur telt alleen werkbare dagen. Weekend/niet-werkbaar wordt automatisch overgeslagen.": {
    "en": "Duration counts working days only. Weekends/non-working days are skipped automatically.",
    "de": "Die Dauer zählt nur Arbeitstage. Wochenenden und arbeitsfreie Tage werden automatisch übersprungen."
  },
  "Duur": {
    "en": "Duration",
    "de": "Dauer"
  },
  "E-mail": {
    "en": "Email",
    "de": "E-Mail"
  },
  "E-mailadres": {
    "en": "Email address",
    "de": "E-Mail-Adresse"
  },
  "Een afdelingsplanner wijzigt alleen planning en capaciteit van de toegewezen afdelingen. Projecten, Gantt en instellingen blijven voor deze rol alleen leesbaar.": {
    "en": "A department planner changes only planning and capacity for assigned departments. Projects, Gantt and settings remain read-only for this role.",
    "de": "Ein Abteilungsplaner ändert nur Planung und Kapazität zugewiesener Abteilungen. Projekte, Gantt und Einstellungen bleiben für diese Rolle schreibgeschützt."
  },
  "Een bedrijfsbeheerder kan de gedeelde planning vergelijken en herstellen.": {
    "en": "A company administrator can compare and restore the shared schedule.",
    "de": "Ein Unternehmensadministrator kann die gemeinsame Planung vergleichen und wiederherstellen."
  },
  "Een bestaande afdeling en 0–24 uren per dag.": {
    "en": "An existing department and 0–24 hours per day.",
    "de": "Eine bestehende Abteilung und 0–24 Stunden pro Tag."
  },
  "Een bronregel is ondertussen gewijzigd. Open de actuele daguren opnieuw.": {
    "en": "A source row changed in the meantime. Reopen the current daily hours.",
    "de": "Eine Quellzeile wurde inzwischen geändert. Öffnen Sie die aktuellen Tagesstunden erneut."
  },
  "Een fase vat haar subtaken samen. Bestaand eigen werk blijft bij omzetting als subtaak behouden. Haal subtaken met uitspringen uit de fase om haar weer als gewone taak te gebruiken.": {
    "en": "A phase summarises its subtasks. Existing work is retained as a subtask when converting. Outdent subtasks from the phase to use it as a regular task again.",
    "de": "Eine Phase fasst ihre Unteraufgaben zusammen. Bestehende eigene Arbeit bleibt bei der Umwandlung als Unteraufgabe erhalten. Rücken Sie Unteraufgaben aus der Phase aus, um sie wieder als normale Aufgabe zu verwenden."
  },
  "Een gekoppelde rij gebruikt inmiddels een bestaande identiteit. Herstellen is afgebroken.": {
    "en": "A linked row now uses an existing identity. Recovery was stopped.",
    "de": "Eine verknüpfte Zeile verwendet inzwischen eine vorhandene Identität. Die Wiederherstellung wurde abgebrochen."
  },
  "Een geldige, afzonderlijke democontext is vereist.": {
    "en": "A valid, separate demo context is required.",
    "de": "Ein gültiger, separater Demokontext ist erforderlich."
  },
  "Een project verwijderen kan via de rijacties of de projecteditor. Verwijderde projecten staan in Verwijderde projecten en kunnen daar worden hersteld. Afdelingen worden uitsluitend bij Instellingen beheerd.": {
    "en": "You can delete a project using its row actions or the project editor. Deleted projects appear under Deleted projects and can be restored there. Departments are managed exclusively in Settings.",
    "de": "Ein Projekt lässt sich über die Zeilenaktionen oder den Projekteditor löschen. Gelöschte Projekte stehen unter Gelöschte Projekte und können dort wiederhergestellt werden. Abteilungen werden ausschließlich unter Einstellungen verwaltet."
  },
  "Een rolbeschrijving bepaalt welke schermfuncties worden aangeboden. De accountrol en toegewezen afdelingen begrenzen de wijzigingen die opgeslagen kunnen worden. Een extra beschrijving maakt geen nieuwe accountrol aan.": {
    "en": "A role description defines which screen features are offered. The account role and assigned departments limit which changes can be saved. An additional description does not create a new account role.",
    "de": "Eine Rollenbeschreibung bestimmt die angebotenen Bildschirmfunktionen. Kontorolle und zugewiesene Abteilungen begrenzen speicherbare Änderungen. Eine zusätzliche Beschreibung erstellt keine neue Kontorolle."
  },
  "Een rolbeschrijving legt werkafspraken vast. De bestaande accountrol bepaalt de daadwerkelijke toegang en opgeslagen wijzigingen.": {
    "en": "A role description records working agreements. The existing account role determines actual access and saved changes.",
    "de": "Eine Rollenbeschreibung hält Arbeitsvereinbarungen fest. Die bestehende Kontorolle bestimmt den tatsächlichen Zugriff und gespeicherte Änderungen."
  },
  "Een vergrendelde taak kan niet worden gewijzigd.": {
    "en": "A locked task cannot be changed.",
    "de": "Eine gesperrte Aufgabe kann nicht geändert werden."
  },
  "Eigen datumbereik": {
    "en": "Custom date range",
    "de": "Eigener Datumsbereich"
  },
  "Eigen kleur ({0})": {
    "en": "Custom colour ({0})",
    "de": "Eigene Farbe ({0})"
  },
  "Eigen planning": {
    "en": "My schedule",
    "de": "Eigene Planung"
  },
  "Eigenaar": {
    "en": "Owner",
    "de": "Verantwortlicher"
  },
  "Eind": {
    "en": "End",
    "de": "Ende"
  },
  "Einddatum kan niet vóór de startdatum liggen.": {
    "en": "The end date cannot be before the start date.",
    "de": "Das Enddatum darf nicht vor dem Startdatum liegen."
  },
  "Einddatum regel {0}": {
    "en": "End date, row {0}",
    "de": "Enddatum, Zeile {0}"
  },
  "Einddatum": {
    "en": "End date",
    "de": "Enddatum"
  },
  "Einde": {
    "en": "End",
    "de": "Ende"
  },
  "Elke invoer wijzigt de geplande uren op de genoemde dag. Het projectbudget en de uren op andere dagen blijven gelijk. Meerdere taken op één dag hebben elk een eigen invoer. Nul is toegestaan.": {
    "en": "Each entry changes the scheduled hours on the specified day. The project budget and hours on other days stay unchanged. Multiple tasks on one day have their own entries. Zero is allowed.",
    "de": "Jede Eingabe ändert die Planstunden des angegebenen Tages. Projektbudget und Stunden anderer Tage bleiben unverändert. Mehrere Aufgaben an einem Tag haben eigene Eingaben. Null ist zulässig."
  },
  "Endpoint": {
    "en": "Endpoint",
    "de": "Endpunkt"
  },
  "Er bestaat al een actief project met dezelfde identiteit.": {
    "en": "An active project with the same identity already exists.",
    "de": "Ein aktives Projekt mit derselben Identität existiert bereits."
  },
  "Er bestaat al een herstelkopie met dezelfde projectidentiteit.": {
    "en": "A recovery copy with the same project identity already exists.",
    "de": "Eine Wiederherstellungskopie mit derselben Projektidentität existiert bereits."
  },
  "Er is een scenario-snapshot gemaakt met {0} zichtbare planningregels. De echte planning is niet gewijzigd.": {
    "en": "A scenario snapshot was created with {0} visible planning rows. The actual schedule was not changed.",
    "de": "Ein Szenario-Snapshot mit {0} sichtbaren Planungszeilen wurde erstellt. Die tatsächliche Planung wurde nicht geändert."
  },
  "Er is nog geen taak of planningregel voor deze selectie. Kies een projectregel en voeg de taak toe in Gantt of een handmatige planningregel in Afdelingsplanning.": {
    "en": "No task or planning row exists for this selection yet. Choose a project row and add a task in Gantt or a manual planning row in Department planning.",
    "de": "Für diese Auswahl gibt es noch keine Aufgabe oder Planungszeile. Wählen Sie eine Projektzeile und fügen Sie eine Aufgabe in Gantt oder eine manuelle Zeile in der Abteilungsplanung hinzu."
  },
  "Er zijn geen andere taken om als voorganger te kiezen.": {
    "en": "There are no other tasks to select as predecessor.",
    "de": "Es gibt keine weiteren Aufgaben, die als Vorgänger ausgewählt werden können."
  },
  "Er zijn geen regels geïmporteerd.": {
    "en": "No rows were imported.",
    "de": "Es wurden keine Zeilen importiert."
  },
  "Er zijn geen verwijderde projecten.": {
    "en": "There are no deleted projects.",
    "de": "Es gibt keine gelöschten Projekte."
  },
  "Er zijn nog geen afdelingsgegevens.": {
    "en": "No department data is available yet.",
    "de": "Es sind noch keine Abteilungsdaten vorhanden."
  },
  "Er zijn nog geen auditregels beschikbaar.": {
    "en": "No audit entries are available yet.",
    "de": "Es sind noch keine Protokolleinträge vorhanden."
  },
  "Er zijn nog geen medewerkers. Voeg ze toe bij Instellingen om persoonlijke werkweken en afwezigheid te beheren.": {
    "en": "There are no employees yet. Add them in Settings to manage individual working weeks and absences.",
    "de": "Es sind noch keine Mitarbeitenden vorhanden. Fügen Sie diese unter Einstellungen hinzu, um persönliche Arbeitswochen und Abwesenheiten zu verwalten."
  },
  "Er zijn nog niet opgeslagen wijzigingen. Deze blijven lokaal bewaard bij dit bedrijf. Bedrijfsbeheer openen?": {
    "en": "There are unsaved changes. They remain stored locally for this company. Open company management?",
    "de": "Es gibt noch nicht gespeicherte Änderungen. Diese bleiben lokal für dieses Unternehmen erhalten. Unternehmensverwaltung öffnen?"
  },
  "Eventuele wijzigingen in dit tabblad blijven bewaard bij het oorspronkelijke bedrijf.": {
    "en": "Any changes in this tab remain stored with the original company.",
    "de": "Änderungen in dieser Registerkarte bleiben beim ursprünglichen Unternehmen gespeichert."
  },
  "Excel import openen": {
    "en": "Open Excel import",
    "de": "Excel-Import öffnen"
  },
  "Excel importeren": {
    "en": "Import Excel",
    "de": "Excel importieren"
  },
  "Excel projecten importeren": {
    "en": "Import Excel projects",
    "de": "Excel-Projekte importieren"
  },
  "Excel projecten": {
    "en": "Excel projects",
    "de": "Excel-Projekte"
  },
  "Excel, CSV en state-uitwisseling.": {
    "en": "Excel, CSV and state exchange.",
    "de": "Excel-, CSV- und Datenstandaustausch."
  },
  "Excel-import kon niet worden geopend. Open Import Excel via Projecten in het hoofdscherm, of gebruik hieronder de CSV-import.": {
    "en": "Could not open Excel import. Open Import Excel from Projects in the main screen, or use the CSV import below.",
    "de": "Der Excel-Import konnte nicht geöffnet werden. Öffnen Sie Excel importieren unter Projekte im Hauptfenster oder verwenden Sie unten den CSV-Import."
  },
  "Excel/CSV, mapping, validatie.": {
    "en": "Excel/CSV, mapping, validation.",
    "de": "Excel/CSV, Zuordnung, Validierung."
  },
  "Excelbestand (.xlsx)": {
    "en": "Excel file (.xlsx)",
    "de": "Excel-Datei (.xlsx)"
  },
  "Excelbestand bevat dubbele ZIP-paden.": {
    "en": "Excel file contains duplicate ZIP paths.",
    "de": "Die Excel-Datei enthält doppelte ZIP-Pfade."
  },
  "Excelbestand bevat een ongeldige compressieverhouding.": {
    "en": "Excel file contains an invalid compression ratio.",
    "de": "Die Excel-Datei enthält ein ungültiges Kompressionsverhältnis."
  },
  "Excelbestand bevat een onveilig ZIP-pad.": {
    "en": "Excel file contains an unsafe ZIP path.",
    "de": "Die Excel-Datei enthält einen unsicheren ZIP-Pfad."
  },
  "Excelbestand bevat een te groot intern onderdeel.": {
    "en": "Excel file contains an oversized internal component.",
    "de": "Die Excel-Datei enthält einen zu großen internen Bestandteil."
  },
  "Excelbestand bevat te veel cellen.": {
    "en": "Excel file contains too many cells.",
    "de": "Die Excel-Datei enthält zu viele Zellen."
  },
  "Excelbestand bevat te veel gedeelde teksten.": {
    "en": "Excel file contains too many shared strings.",
    "de": "Die Excel-Datei enthält zu viele gemeinsame Texte."
  },
  "Excelbestand bevat te veel werkbladen.": {
    "en": "Excel file contains too many worksheets.",
    "de": "Die Excel-Datei enthält zu viele Arbeitsblätter."
  },
  "Excelbestand heeft een verdachte compressieverhouding.": {
    "en": "Excel file has a suspicious compression ratio.",
    "de": "Die Excel-Datei hat ein verdächtiges Kompressionsverhältnis."
  },
  "Excelbestand is te groot (maximaal 10 MB).": {
    "en": "Excel file is too large (maximum 10 MB).",
    "de": "Die Excel-Datei ist zu groß (maximal 10 MB)."
  },
  "Excelbestand pakt uit tot te veel data.": {
    "en": "Excel file expands to too much data.",
    "de": "Die entpackte Excel-Datei enthält zu viele Daten."
  },
  "Excelbestand selecteren": {
    "en": "Select Excel file",
    "de": "Excel-Datei auswählen"
  },
  "Excelbestand wordt gelezen...": {
    "en": "Reading Excel file...",
    "de": "Excel-Datei wird gelesen..."
  },
  "Excelblad selecteren": {
    "en": "Select Excel sheet",
    "de": "Excel-Blatt auswählen"
  },
  "Excelwerkblad overschrijdt de toegestane rij- of kolomlimiet.": {
    "en": "Excel worksheet exceeds the allowed row or column limit.",
    "de": "Das Excel-Arbeitsblatt überschreitet die zulässige Zeilen- oder Spaltengrenze."
  },
  "Export CSV": {
    "en": "Export CSV",
    "de": "CSV exportieren"
  },
  "Export JSON": {
    "en": "Export JSON",
    "de": "JSON exportieren"
  },
  "Export huidige planning": {
    "en": "Export current schedule",
    "de": "Aktuelle Planung exportieren"
  },
  "Export is niet gelukt.": {
    "en": "Export failed.",
    "de": "Export fehlgeschlagen."
  },
  "Export overzicht": {
    "en": "Export overview",
    "de": "Übersicht exportieren"
  },
  "Export selectie": {
    "en": "Export selection",
    "de": "Auswahl exportieren"
  },
  "Export van actuele versie": {
    "en": "Export current version",
    "de": "Aktuelle Version exportieren"
  },
  "Export": {
    "en": "Export",
    "de": "Export"
  },
  "Exporteren": {
    "en": "Export",
    "de": "Exportieren"
  },
  "Extra breed · 200%": {
    "en": "Extra wide · 200%",
    "de": "Extra breit · 200 %"
  },
  "Eén bron voor alle schermen": {
    "en": "One source for all screens",
    "de": "Eine Quelle für alle Ansichten"
  },
  "Eén plek voor instellingen die overal doorwerken": {
    "en": "One place for settings that apply throughout",
    "de": "Ein zentraler Ort für Einstellungen, die überall gelten"
  },
  "Fabricage": {
    "en": "Fabrication",
    "de": "Fertigung"
  },
  "Factor": {
    "en": "Factor",
    "de": "Faktor"
  },
  "Fase / samenvatting": {
    "en": "Phase / summary",
    "de": "Phase / Zusammenfassung"
  },
  "Fase bewerken": {
    "en": "Edit phase",
    "de": "Phase bearbeiten"
  },
  "Fase dupliceren met taken": {
    "en": "Duplicate phase with tasks",
    "de": "Phase mit Aufgaben duplizieren"
  },
  "Fase maken is hier niet mogelijk.": {
    "en": "Creating a phase is not possible here.",
    "de": "Hier kann keine Phase erstellt werden."
  },
  "Fase openen": {
    "en": "Open phase",
    "de": "Phase öffnen"
  },
  "Fase toevoegen": {
    "en": "Add phase",
    "de": "Phase hinzufügen"
  },
  "Fase verwijderen met taken": {
    "en": "Delete phase with tasks",
    "de": "Phase mit Aufgaben löschen"
  },
  "Fase": {
    "en": "Phase",
    "de": "Phase"
  },
  "Fasebalk ━ Taak ▬ Mijlpaal ◆ Baseline: grijs Kritieke taak: oranje bovenrand Vandaag: blauwe lijn": {
    "en": "Phase bar ━ Task ▬ Milestone ◆ Baseline: grey Critical task: orange top border Today: blue line",
    "de": "Phasenbalken ━ Aufgabe ▬ Meilenstein ◆ Basisplan: grau Kritische Aufgabe: orangefarbener Oberrand Heute: blaue Linie"
  },
  "Fasekleur toepassen op onderliggende taken": {
    "en": "Apply phase colour to subtasks",
    "de": "Phasenfarbe auf Unteraufgaben anwenden"
  },
  "Fasen & taken": {
    "en": "Phases & tasks",
    "de": "Phasen und Aufgaben"
  },
  "Fasen en taken gegenereerd": {
    "en": "Phases and tasks generated",
    "de": "Phasen und Aufgaben generiert"
  },
  "Februari": {
    "en": "February",
    "de": "Februar"
  },
  "Filter (project/opdrachtgever)...": {
    "en": "Filter (project/client)...",
    "de": "Filter (Projekt/Auftraggeber)..."
  },
  "Filter": {
    "en": "Filter",
    "de": "Filter"
  },
  "Filters": {
    "en": "Filters",
    "de": "Filter"
  },
  "Formaat": {
    "en": "Format",
    "de": "Format"
  },
  "Functie": {
    "en": "Function",
    "de": "Funktion"
  },
  "Functie-icoon": {
    "en": "Function icon",
    "de": "Funktionssymbol"
  },
  "Functiebeschrijving": {
    "en": "Role description",
    "de": "Funktionsbeschreibung"
  },
  "Functietitel": {
    "en": "Job title",
    "de": "Funktionsbezeichnung"
  },
  "Gantt A3 afdruk": {
    "en": "Gantt A3 printout",
    "de": "Gantt-A3-Ausdruck"
  },
  "Gantt en Afdelingsplanning gebruiken de liveplanning.": {
    "en": "Gantt and Department planning use the live schedule.",
    "de": "Gantt und Abteilungsplanung verwenden die aktuelle Planung."
  },
  "Gantt print / PDF": {
    "en": "Gantt print / PDF",
    "de": "Gantt-Druck / PDF"
  },
  "Gantt taak": {
    "en": "Gantt task",
    "de": "Gantt-Aufgabe"
  },
  "Gantt tabelkolommen": {
    "en": "Gantt table columns",
    "de": "Gantt-Tabellenspalten"
  },
  "Gantt takenlijst": {
    "en": "Gantt task list",
    "de": "Gantt-Aufgabenliste"
  },
  "Gantt · afdrukken": {
    "en": "Gantt · print",
    "de": "Gantt · Drucken"
  },
  "Gantt": {
    "en": "Gantt",
    "de": "Gantt"
  },
  "Gantt-model niet gevonden.": {
    "en": "Gantt model not found.",
    "de": "Gantt-Modell nicht gefunden."
  },
  "Gantt-planning": {
    "en": "Gantt schedule",
    "de": "Gantt-Planung"
  },
  "Gantt-rijen": {
    "en": "Gantt rows",
    "de": "Gantt-Zeilen"
  },
  "Gantt-taak": {
    "en": "Gantt task",
    "de": "Gantt-Aufgabe"
  },
  "Gantt-taken zijn de bron. Gereedmeldingen en terugkoppeling worden direct teruggeschreven naar de Gantt en Projectoverzicht.": {
    "en": "Gantt tasks are the source. Completion updates and feedback are written directly to Gantt and Project overview.",
    "de": "Gantt-Aufgaben sind die Quelle. Fertigmeldungen und Rückmeldungen werden direkt in Gantt und Projektübersicht übernommen."
  },
  "Geblokkeerd": {
    "en": "Blocked",
    "de": "Gesperrt"
  },
  "Gebruik de knoppen bovenin om te wisselen. Via Apps zijn alle onderdelen bereikbaar. Uw project, filters en periode blijven bij terugkeer beschikbaar.": {
    "en": "Use the buttons at the top to switch views. All modules are available through Apps. Your project, filters and period remain available when you return.",
    "de": "Wechseln Sie über die Schaltflächen oben zwischen Ansichten. Alle Module sind über Apps erreichbar. Projekt, Filter und Zeitraum bleiben bei der Rückkehr erhalten."
  },
  "Gebruik dit als veilige vergelijkbasis voordat je taken verschuift.": {
    "en": "Use this as a safe comparison baseline before moving tasks.",
    "de": "Verwenden Sie dies als sichere Vergleichsbasis, bevor Sie Aufgaben verschieben."
  },
  "Gebruik een geldige datum: jjjj-mm-dd.": {
    "en": "Use a valid date: yyyy-mm-dd.",
    "de": "Verwenden Sie ein gültiges Datum: JJJJ-MM-TT."
  },
  "Gebruiker": {
    "en": "User",
    "de": "Benutzer"
  },
  "Gebruiker:": {
    "en": "User:",
    "de": "Benutzer:"
  },
  "Gebruikers en toegangsrechten": {
    "en": "Users and permissions",
    "de": "Benutzer und Berechtigungen"
  },
  "Gebruikers": {
    "en": "Users",
    "de": "Benutzer"
  },
  "Gecontroleerde bedrijfscontext ontbreekt.": {
    "en": "Verified company context is missing.",
    "de": "Der überprüfte Unternehmenskontext fehlt."
  },
  "Gedeelde herstelpunten zijn beschikbaar in de aangemelde bedrijfsomgeving. Lokale herstelkopieën staan hieronder.": {
    "en": "Shared recovery points are available in the signed-in company workspace. Local recovery copies are shown below.",
    "de": "Gemeinsame Wiederherstellungspunkte stehen in der angemeldeten Unternehmensumgebung bereit. Lokale Wiederherstellungskopien stehen unten."
  },
  "Gedeelde planning": {
    "en": "Shared schedule",
    "de": "Gemeinsame Planung"
  },
  "Geel": {
    "en": "Yellow",
    "de": "Gelb"
  },
  "Geen Gantt-bronregels binnen deze selectie.": {
    "en": "No Gantt source rows within this selection.",
    "de": "Keine Gantt-Quellzeilen innerhalb dieser Auswahl."
  },
  "Geen aandachtspunten": {
    "en": "No attention items",
    "de": "Keine Hinweise"
  },
  "Geen aandachtspunten. Project staat op schema.": {
    "en": "No attention items. The project is on schedule.",
    "de": "Keine Hinweise. Das Projekt liegt im Zeitplan."
  },
  "Geen afdelingen binnen deze selectie.": {
    "en": "No departments within this selection.",
    "de": "Keine Abteilungen innerhalb dieser Auswahl."
  },
  "Geen afdelingen in deze selectie.": {
    "en": "No departments in this selection.",
    "de": "Keine Abteilungen in dieser Auswahl."
  },
  "Geen apps gevonden. Probeer een andere zoekterm.": {
    "en": "No apps found. Try another search term.",
    "de": "Keine Apps gefunden. Versuchen Sie einen anderen Suchbegriff."
  },
  "Geen audit events": {
    "en": "No audit events",
    "de": "Keine Protokollereignisse"
  },
  "Geen bestand geselecteerd.": {
    "en": "No file selected.",
    "de": "Keine Datei ausgewählt."
  },
  "Geen blad geselecteerd.": {
    "en": "No sheet selected.",
    "de": "Kein Blatt ausgewählt."
  },
  "Geen bruikbare state_json gevonden. Upload/plak een JSON- of SQL-export met app_state.state_json.": {
    "en": "No usable state_json found. Upload/paste a JSON or SQL export containing app_state.state_json.",
    "de": "Kein nutzbares state_json gefunden. Laden Sie einen JSON- oder SQL-Export mit app_state.state_json hoch oder fügen Sie ihn ein."
  },
  "Geen dagregels": {
    "en": "No daily rows",
    "de": "Keine Tageszeilen"
  },
  "Geen daguren gevonden voor deze zoekterm.": {
    "en": "No daily hours found for this search term.",
    "de": "Keine Tagesstunden für diesen Suchbegriff gefunden."
  },
  "Geen data om te exporteren": {
    "en": "No data to export",
    "de": "Keine Daten zum Exportieren"
  },
  "Geen datum": {
    "en": "No date",
    "de": "Kein Datum"
  },
  "Geen eerdere regels beschikbaar": {
    "en": "No earlier rows available",
    "de": "Keine früheren Zeilen verfügbar"
  },
  "Geen gegevens gevonden in de huidige planning.": {
    "en": "No data found in the current schedule.",
    "de": "Keine Daten in der aktuellen Planung gefunden."
  },
  "Geen gegevens voor deze selectie.": {
    "en": "No data for this selection.",
    "de": "Keine Daten für diese Auswahl."
  },
  "Geen herstelkopie gevonden": {
    "en": "No recovery copy found",
    "de": "Keine Wiederherstellungskopie gefunden"
  },
  "Geen historie.": {
    "en": "No history.",
    "de": "Kein Verlauf."
  },
  "Geen importeerbare projectregels geselecteerd.": {
    "en": "No importable project rows selected.",
    "de": "Keine importierbaren Projektzeilen ausgewählt."
  },
  "Geen lopende projecten gevonden.": {
    "en": "No ongoing projects found.",
    "de": "Keine laufenden Projekte gefunden."
  },
  "Geen medewerker / afdelingstaak": {
    "en": "No employee / department task",
    "de": "Keine Person / Abteilungsaufgabe"
  },
  "Geen opdrachtgever": {
    "en": "No client",
    "de": "Kein Auftraggeber"
  },
  "Geen open aandachtspunten": {
    "en": "No outstanding attention items",
    "de": "Keine offenen Hinweise"
  },
  "Geen projecten beschikbaar.": {
    "en": "No projects available.",
    "de": "Keine Projekte verfügbar."
  },
  "Geen projecten gevonden": {
    "en": "No projects found",
    "de": "Keine Projekte gefunden"
  },
  "Geen projecten gevonden. Zoek op nummer, naam, opdrachtgever of plaats.": {
    "en": "No projects found. Search by number, name, client or location.",
    "de": "Keine Projekte gefunden. Suchen Sie nach Nummer, Name, Auftraggeber oder Ort."
  },
  "Geen projectlijst herkend. Kies een blad met Projectomschr./Nummer.": {
    "en": "No project list recognised. Select a sheet with Projectomschr./Nummer.",
    "de": "Keine Projektliste erkannt. Wählen Sie ein Blatt mit Projectomschr./Nummer."
  },
  "Geen projectregels gevonden.": {
    "en": "No project rows found.",
    "de": "Keine Projektzeilen gefunden."
  },
  "Geen projecturen gevonden voor de geselecteerde afdelingen in deze periode.": {
    "en": "No project hours found for selected departments in this period.",
    "de": "Keine Projektstunden für die ausgewählten Abteilungen in diesem Zeitraum gefunden."
  },
  "Geen projecturen in deze selectie. Open een afzonderlijke project- en afdelingsregel om het budget in te vullen.": {
    "en": "No project hours in this selection. Open an individual project and department row to enter its budget.",
    "de": "Keine Projektstunden in dieser Auswahl. Öffnen Sie eine einzelne Projekt- und Abteilungszeile, um das Budget einzutragen."
  },
  "Geen rechten om medewerkers uit te nodigen.": {
    "en": "No permission to invite employees.",
    "de": "Keine Berechtigung zum Einladen von Mitarbeitenden."
  },
  "Geen rechten om projecten te importeren.": {
    "en": "No permission to import projects.",
    "de": "Keine Berechtigung zum Importieren von Projekten."
  },
  "Geen rechten om projecten te verwijderen.": {
    "en": "No permission to delete projects.",
    "de": "Keine Berechtigung zum Löschen von Projekten."
  },
  "Geen rechten": {
    "en": "No permission",
    "de": "Keine Berechtigung"
  },
  "Geen regels aangepast": {
    "en": "No rows changed",
    "de": "Keine Zeilen geändert"
  },
  "Geen resources of taken voor deze filters. Beheer resources bij Instellingen.": {
    "en": "No resources or tasks match these filters. Manage resources in Settings.",
    "de": "Keine Ressourcen oder Aufgaben für diese Filter. Ressourcen unter Einstellungen verwalten."
  },
  "Geen resultaten. Zoek op projectnummer, projectnaam, opdrachtgever, taaknaam, werknemer, afdeling, weeknummer of documentnaam.": {
    "en": "No results. Search by project number, project name, client, task name, employee, department, week number or document name.",
    "de": "Keine Ergebnisse. Suchen Sie nach Projektnummer, Projektname, Auftraggeber, Aufgabenname, Person, Abteilung, Kalenderwoche oder Dokumentname."
  },
  "Geen state JSON aangeleverd.": {
    "en": "No state JSON supplied.",
    "de": "Kein Datenstand als JSON angegeben."
  },
  "Geen taken binnen deze afdeling en filters. Kies een andere afdeling of alle projectregels.": {
    "en": "No tasks within this department and filters. Choose another department or all project rows.",
    "de": "Keine Aufgaben innerhalb dieser Abteilung und Filter. Wählen Sie eine andere Abteilung oder alle Projektzeilen."
  },
  "Geen taken binnen deze selectie.": {
    "en": "No tasks within this selection.",
    "de": "Keine Aufgaben innerhalb dieser Auswahl."
  },
  "Geen terugkoppeling": {
    "en": "No feedback",
    "de": "Keine Rückmeldung"
  },
  "Geen verschuiving toegepast": {
    "en": "No shift applied",
    "de": "Keine Verschiebung angewendet"
  },
  "Geen werkbare dag gevonden in de ingestelde kalender.": {
    "en": "No working day found in the configured calendar.",
    "de": "Kein Arbeitstag im eingestellten Kalender gefunden."
  },
  "Geen werkdag": {
    "en": "Non-working day",
    "de": "Kein Arbeitstag"
  },
  "Geen werkvoorraad buiten planning gevonden.": {
    "en": "No unscheduled backlog found.",
    "de": "Kein ungeplanter Arbeitsvorrat gefunden."
  },
  "Geen werkvoorraad voor deze selectie.": {
    "en": "No backlog for this selection.",
    "de": "Kein Arbeitsvorrat für diese Auswahl."
  },
  "Geen zichtbare rijen geselecteerd.": {
    "en": "No visible rows selected.",
    "de": "Keine sichtbaren Zeilen ausgewählt."
  },
  "Gegeven": {
    "en": "Field",
    "de": "Feld"
  },
  "Gegevens importeren, exporteren en herstellen": {
    "en": "Import, export and restore data",
    "de": "Daten importieren, exportieren und wiederherstellen"
  },
  "Gegevens van dit project": {
    "en": "Data for this project",
    "de": "Daten dieses Projekts"
  },
  "Gegevensbeheer": {
    "en": "Data management",
    "de": "Datenverwaltung"
  },
  "Gekopieerd": {
    "en": "Copied",
    "de": "Kopiert"
  },
  "Gekozen periode": {
    "en": "Selected period",
    "de": "Ausgewählter Zeitraum"
  },
  "Gekozen periode: {0} · {1} dagen. Wijzig de beschikbare uren per dag; het periodetotaal wordt berekend. Leeg = standaard; nul = bewust nul. Een handmatige afdelingswaarde is de eindcapaciteit.": {
    "en": "Selected period: {0} · {1} days. Change available hours per day; the period total is calculated. Empty = default; zero = intentionally zero. A manual department value is the final capacity.",
    "de": "Ausgewählter Zeitraum: {0} · {1} Tage. Verfügbare Stunden je Tag ändern; die Zeitraumssumme wird berechnet. Leer = Standard; Null = bewusst Null. Ein manueller Abteilungswert ist die endgültige Kapazität."
  },
  "Gekozen versie {0}. Wijzigingen na dit moment worden vervangen. Herstel is nog niet uitgevoerd.": {
    "en": "Selected version {0}. Changes after this moment will be replaced. Recovery has not been performed yet.",
    "de": "Ausgewählte Version {0}. Spätere Änderungen werden ersetzt. Die Wiederherstellung wurde noch nicht ausgeführt."
  },
  "Genereer fasen / taken": {
    "en": "Generate phases / tasks",
    "de": "Phasen / Aufgaben generieren"
  },
  "Dit project heeft nog geen opgeslagen planning. De getoonde fasen zijn een voorbeeld. Kies Genereer fasen om ze als planning op te slaan.": {
    "en": "This project has no saved schedule yet. The phases shown are a preview. Choose Generate phases to save them.",
    "de": "Für dieses Projekt ist noch kein Terminplan gespeichert. Die angezeigten Phasen sind eine Vorschau. Wählen Sie „Phasen generieren“, um sie zu speichern."
  },
  "Genereer fasen": {
    "en": "Generate phases",
    "de": "Phasen generieren"
  },
  "Genereer standaard fasen/taken": {
    "en": "Generate standard phases/tasks",
    "de": "Standardphasen/-aufgaben generieren"
  },
  "Gepland": {
    "en": "Scheduled",
    "de": "Eingeplant"
  },
  "Geplande taakuren (Gantt)": {
    "en": "Scheduled task hours (Gantt)",
    "de": "Geplante Aufgabenstunden (Gantt)"
  },
  "Geplande taakuren, inclusief dagcorrecties. Wijzigen verdeelt dit totaal opnieuw over werkdagen en vervangt dagcorrecties. Bewerk één dag in Capaciteit.": {
    "en": "Scheduled task hours, including daily corrections. Changing this redistributes the total across working days and replaces daily corrections. Edit a single day in Capacity.",
    "de": "Geplante Aufgabenstunden einschließlich Tageskorrekturen. Änderungen verteilen die Summe erneut auf Arbeitstage und ersetzen Tageskorrekturen. Einen einzelnen Tag unter Kapazität bearbeiten."
  },
  "Geplande taakuren": {
    "en": "Scheduled task hours",
    "de": "Geplante Aufgabenstunden"
  },
  "Gereed": {
    "en": "Completed",
    "de": "Abgeschlossen"
  },
  "Gereedheidsrapport": {
    "en": "Completion report",
    "de": "Fertigstellungsbericht"
  },
  "Geregistreerd; niet verzonden": {
    "en": "Registered; not sent",
    "de": "Registriert; nicht versendet"
  },
  "Geregistreerde uitnodigingen": {
    "en": "Registered invitations",
    "de": "Registrierte Einladungen"
  },
  "Gereserveerd": {
    "en": "Reserved",
    "de": "Reserviert"
  },
  "Geselecteerde rijen om te kopiëren": {
    "en": "Selected rows to copy",
    "de": "Ausgewählte Zeilen zum Kopieren"
  },
  "Geselecteerde taken indelen": {
    "en": "Assign selected tasks",
    "de": "Ausgewählte Aufgaben zuordnen"
  },
  "Geselecteerde versie printen": {
    "en": "Print selected version",
    "de": "Ausgewählte Version drucken"
  },
  "Gezien": {
    "en": "Seen",
    "de": "Gesehen"
  },
  "Gezondheid": {
    "en": "Health",
    "de": "Systemzustand"
  },
  "Geïsoleerde testgegevens": {
    "en": "Isolated test data",
    "de": "Isolierte Testdaten"
  },
  "Globale zoekterm": {
    "en": "Global search term",
    "de": "Globaler Suchbegriff"
  },
  "Goedemorgen": {
    "en": "Good morning",
    "de": "Guten Morgen"
  },
  "Grijs": {
    "en": "Grey",
    "de": "Grau"
  },
  "Groen": {
    "en": "Green",
    "de": "Grün"
  },
  "Groepeert dezelfde datums per dag, week of maand. Totalen blijven gelijk.": {
    "en": "Groups the same dates by day, week or month. Totals remain unchanged.",
    "de": "Gruppiert dieselben Datumswerte nach Tag, Woche oder Monat. Summen bleiben unverändert."
  },
  "Haal eerst de subtaken uit deze fase.": {
    "en": "Remove the subtasks from this phase first.",
    "de": "Rücken Sie zuerst die Unteraufgaben aus dieser Phase aus."
  },
  "Handeling": {
    "en": "Operation",
    "de": "Vorgang"
  },
  "Handmatig": {
    "en": "Manual",
    "de": "Manuell"
  },
  "Handmatige capaciteitsafwijkingen": {
    "en": "Manual capacity adjustments",
    "de": "Manuelle Kapazitätsabweichungen"
  },
  "Handmatige override": {
    "en": "Manual override",
    "de": "Manuelle Überschreibung"
  },
  "Handmatige planning": {
    "en": "Manual planning",
    "de": "Manuelle Planung"
  },
  "Handtekening": {
    "en": "Signature",
    "de": "Unterschrift"
  },
  "Help": {
    "en": "Help",
    "de": "Hilfe"
  },
  "Hemelsblauw": {
    "en": "Sky blue",
    "de": "Himmelblau"
  },
  "Herbereken planning": {
    "en": "Recalculate schedule",
    "de": "Planung neu berechnen"
  },
  "Herstel uitvoeren": {
    "en": "Perform recovery",
    "de": "Wiederherstellung ausführen"
  },
  "Herstel voorbereiden · {0}": {
    "en": "Prepare recovery · {0}",
    "de": "Wiederherstellung vorbereiten · {0}"
  },
  "Herstel zet de bijbehorende planning, uren en ritten terug.": {
    "en": "Recovery restores the related planning, hours and trips.",
    "de": "Die Wiederherstellung setzt die zugehörige Planung, Stunden und Fahrten zurück."
  },
  "Herstelbeveiliging aan": {
    "en": "Recovery protection on",
    "de": "Wiederherstellungsschutz ein"
  },
  "Herstelbeveiliging actief": {
    "en": "Recovery protection active",
    "de": "Wiederherstellungsschutz aktiv"
  },
  "Herstelbeveiliging is uitgeschakeld.": {
    "en": "Recovery protection is disabled.",
    "de": "Der Wiederherstellungsschutz ist deaktiviert."
  },
  "Herstelbeveiliging uit": {
    "en": "Recovery protection off",
    "de": "Wiederherstellungsschutz aus"
  },
  "Herstelbeveiliging uitgezet": {
    "en": "Recovery protection disabled",
    "de": "Wiederherstellungsschutz ausgeschaltet"
  },
  "Hersteld; opslag nog niet bevestigd.": {
    "en": "Restored; saving not yet confirmed.",
    "de": "Wiederhergestellt; Speicherung noch nicht bestätigt."
  },
  "Herstelgegevens konden niet worden geladen.": {
    "en": "Could not load recovery data.",
    "de": "Wiederherstellungsdaten konnten nicht geladen werden."
  },
  "Herstelkopie downloaden": {
    "en": "Download recovery copy",
    "de": "Wiederherstellungskopie herunterladen"
  },
  "Herstelkopie gemaakt": {
    "en": "Recovery copy created",
    "de": "Wiederherstellungskopie erstellt"
  },
  "Herstelkopie hersteld": {
    "en": "Recovery copy restored",
    "de": "Wiederherstellungskopie wiederhergestellt"
  },
  "Herstelkopie is niet meer aanwezig.": {
    "en": "The recovery copy is no longer available.",
    "de": "Die Wiederherstellungskopie ist nicht mehr vorhanden."
  },
  "Herstelkopie lezen is mislukt.": {
    "en": "Could not read recovery copy.",
    "de": "Die Wiederherstellungskopie konnte nicht gelesen werden."
  },
  "Herstelkopie maken": {
    "en": "Create recovery copy",
    "de": "Wiederherstellungskopie erstellen"
  },
  "Herstelkopie mislukt": {
    "en": "Recovery copy failed",
    "de": "Wiederherstellungskopie fehlgeschlagen"
  },
  "Herstelkopie schrijven is mislukt.": {
    "en": "Could not write recovery copy.",
    "de": "Die Wiederherstellungskopie konnte nicht geschrieben werden."
  },
  "Herstelkopie wijkt af na teruglezen.": {
    "en": "Recovery copy differs after reading it back.",
    "de": "Die Wiederherstellungskopie weicht nach dem Rücklesen ab."
  },
  "Herstellen zou bestaande projectgegevens overschrijven.": {
    "en": "Recovery would overwrite existing project data.",
    "de": "Die Wiederherstellung würde bestehende Projektdaten überschreiben."
  },
  "Herstellen": {
    "en": "Restore",
    "de": "Wiederherstellen"
  },
  "Herstelopslag kon niet worden geopend.": {
    "en": "Could not open recovery storage.",
    "de": "Der Wiederherstellungsspeicher konnte nicht geöffnet werden."
  },
  "Herstelopslag reageert niet op tijd.": {
    "en": "Recovery storage did not respond in time.",
    "de": "Der Wiederherstellungsspeicher reagiert nicht rechtzeitig."
  },
  "Herstelopslag wordt door een ander tabblad geblokkeerd.": {
    "en": "Recovery storage is blocked by another tab.",
    "de": "Der Wiederherstellungsspeicher wird durch eine andere Registerkarte blockiert."
  },
  "Herstelpunt vergelijken": {
    "en": "Compare recovery point",
    "de": "Wiederherstellungspunkt vergleichen"
  },
  "Herstelpunten bedrijfsplanning": {
    "en": "Company planning recovery points",
    "de": "Wiederherstellungspunkte der Unternehmensplanung"
  },
  "Herstelpunten van de bedrijfsplanning": {
    "en": "Company planning recovery points",
    "de": "Wiederherstellungspunkte der Unternehmensplanung"
  },
  "Herstelpunten · {0}": {
    "en": "Recovery points · {0}",
    "de": "Wiederherstellungspunkte · {0}"
  },
  "Herstelstatus": {
    "en": "Recovery status",
    "de": "Wiederherstellungsstatus"
  },
  "Het afdrukvoorbeeld is leeg.": {
    "en": "The print preview is empty.",
    "de": "Die Druckvorschau ist leer."
  },
  "Het bedrijfslogo wordt gedeeld met de planning en verschijnt rechtsboven op afdrukken.": {
    "en": "The company logo is shared with the schedule and appears at the top right of printouts.",
    "de": "Das Unternehmenslogo wird mit der Planung geteilt und erscheint oben rechts auf Ausdrucken."
  },
  "Het bereik volgt automatisch de inbegrepen taken, met 14 kalenderdagen vóór en ná.": {
    "en": "The range automatically follows included tasks, with 14 calendar days before and after.",
    "de": "Der Bereich folgt automatisch den enthaltenen Aufgaben, mit jeweils 14 Kalendertagen davor und danach."
  },
  "Het bestand bevat geen gegevensregels.": {
    "en": "The file contains no data rows.",
    "de": "Die Datei enthält keine Datenzeilen."
  },
  "Het gedeelde capaciteitsmodel is niet beschikbaar.": {
    "en": "The shared capacity model is unavailable.",
    "de": "Das gemeinsame Kapazitätsmodell ist nicht verfügbar."
  },
  "Het gedeelde capaciteitsmodel is nog niet beschikbaar.": {
    "en": "The shared capacity model is not yet available.",
    "de": "Das gemeinsame Kapazitätsmodell ist noch nicht verfügbar."
  },
  "Het gedeelde capaciteitsmodel is nog niet geladen. Probeer opnieuw.": {
    "en": "The shared capacity model has not loaded yet. Try again.",
    "de": "Das gemeinsame Kapazitätsmodell ist noch nicht geladen. Bitte erneut versuchen."
  },
  "Het nieuwe taaknummer is niet uniek.": {
    "en": "The new task number is not unique.",
    "de": "Die neue Aufgabennummer ist nicht eindeutig."
  },
  "Het nieuwe totaal wordt naar verhouding over de ingevulde dagen verdeeld. Andere perioden blijven gelijk. Enter of Tab slaat op; Escape annuleert.": {
    "en": "The new total is distributed proportionally across entered days. Other periods stay unchanged. Enter or Tab saves; Escape cancels.",
    "de": "Die neue Summe wird anteilig auf die eingetragenen Tage verteilt. Andere Zeiträume bleiben unverändert. Eingabe oder Tab speichert; Escape bricht ab."
  },
  "Het projectnummer is inmiddels in gebruik. Kies eerst een ander nummer voor dat project.": {
    "en": "The project number is now in use. First choose another number for that project.",
    "de": "Die Projektnummer wird inzwischen verwendet. Wählen Sie zuerst eine andere Nummer für dieses Projekt."
  },
  "Hier is je planning overzicht.": {
    "en": "Here is your planning overview.",
    "de": "Hier ist Ihre Planungsübersicht."
  },
  "Historie voortgang": {
    "en": "Progress history",
    "de": "Fortschrittsverlauf"
  },
  "Historie": {
    "en": "History",
    "de": "Verlauf"
  },
  "Historische uren en oorspronkelijke notities blijven behouden, ook wanneer een afdeling is verwijderd.": {
    "en": "Historical hours and original notes are retained, even when a department is removed.",
    "de": "Historische Stunden und ursprüngliche Notizen bleiben erhalten, auch wenn eine Abteilung entfernt wurde."
  },
  "Hoofdnavigatie": {
    "en": "Main navigation",
    "de": "Hauptnavigation"
  },
  "Horizontaal scrollen voor meer resources": {
    "en": "Scroll horizontally for more resources",
    "de": "Horizontal scrollen, um weitere Ressourcen zu sehen"
  },
  "Huidig": {
    "en": "Current",
    "de": "Aktuell"
  },
  "Huidige datumfilter": {
    "en": "Current date filter",
    "de": "Aktueller Datumsfilter"
  },
  "Huidige periode": {
    "en": "Current period",
    "de": "Aktueller Zeitraum"
  },
  "Huidige planning": {
    "en": "Current schedule",
    "de": "Aktuelle Planung"
  },
  "Huidige resource- en zoekfilters": {
    "en": "Current resource and search filters",
    "de": "Aktuelle Ressourcen- und Suchfilter"
  },
  "Huidige selectie met de gekozen filters en periode.": {
    "en": "Current selection with chosen filters and period.",
    "de": "Aktuelle Auswahl mit gewählten Filtern und Zeitraum."
  },
  "Hulp bij CWS Planning": {
    "en": "CWS Planning help",
    "de": "Hilfe zu CWS Planning"
  },
  "ID": {
    "en": "ID",
    "de": "ID"
  },
  "Icon": {
    "en": "Icon",
    "de": "Symbol"
  },
  "Identiteit & toewijzing": {
    "en": "Identity & assignment",
    "de": "Identität und Zuordnung"
  },
  "Ik heb de actuele export gedownload.": {
    "en": "I have downloaded the current export.",
    "de": "Ich habe den aktuellen Export heruntergeladen."
  },
  "Ik heb het verschiloverzicht bekeken.": {
    "en": "I have reviewed the comparison.",
    "de": "Ich habe den Vergleich geprüft."
  },
  "Import / Export": {
    "en": "Import / Export",
    "de": "Import / Export"
  },
  "Import Excel": {
    "en": "Import Excel",
    "de": "Excel importieren"
  },
  "Import bevat een circulaire structuur.": {
    "en": "Import contains a circular structure.",
    "de": "Der Import enthält eine zyklische Struktur."
  },
  "Import bevat een te grote lijst.": {
    "en": "Import contains an oversized list.",
    "de": "Der Import enthält eine zu große Liste."
  },
  "Import bevat een te lange tekstwaarde.": {
    "en": "Import contains an overly long text value.",
    "de": "Der Import enthält einen zu langen Textwert."
  },
  "Import bevat te veel onderdelen.": {
    "en": "Import contains too many components.",
    "de": "Der Import enthält zu viele Bestandteile."
  },
  "Import en gegevensbeheer": {
    "en": "Import and data management",
    "de": "Import und Datenverwaltung"
  },
  "Import gereed:": {
    "en": "Import completed:",
    "de": "Import abgeschlossen:"
  },
  "Import is te diep genest.": {
    "en": "Import nesting is too deep.",
    "de": "Der Import ist zu tief verschachtelt."
  },
  "Import is te groot (maximaal 8 MB).": {
    "en": "Import is too large (maximum 8 MB).",
    "de": "Der Import ist zu groß (maximal 8 MB)."
  },
  "Import mislukt: ontbrekende kolommen:": {
    "en": "Import failed: missing columns:",
    "de": "Import fehlgeschlagen: fehlende Spalten:"
  },
  "Import niet toegepast": {
    "en": "Import not applied",
    "de": "Import nicht angewendet"
  },
  "Import, demo data en veilig leegmaken": {
    "en": "Import, demo data and safe clearing",
    "de": "Import, Demodaten und sicheres Leeren"
  },
  "Import": {
    "en": "Import",
    "de": "Import"
  },
  "Import/Export profielen": {
    "en": "Import/Export profiles",
    "de": "Import-/Exportprofile"
  },
  "Import/Export, audit en integraties.": {
    "en": "Import/Export, audit and integrations.",
    "de": "Import/Export, Protokoll und Schnittstellen."
  },
  "Import/Export": {
    "en": "Import/Export",
    "de": "Import/Export"
  },
  "Importbestand kon niet worden gelezen.": {
    "en": "Could not read the import file.",
    "de": "Die Importdatei konnte nicht gelesen werden."
  },
  "Importeer planning": {
    "en": "Import schedule",
    "de": "Planung importieren"
  },
  "Importeer projecten vanuit Excel. Je krijgt eerst een preview; pas na de importknop in de preview worden projecten toegevoegd of bijgewerkt.": {
    "en": "Import projects from Excel. A preview is shown first; projects are only added or updated after pressing the import button in the preview.",
    "de": "Projekte aus Excel importieren. Zunächst erscheint eine Vorschau; Projekte werden erst nach Betätigen der Importschaltfläche hinzugefügt oder aktualisiert."
  },
  "Importeer projecten": {
    "en": "Import projects",
    "de": "Projekte importieren"
  },
  "Importeren en herstelkopieën beheren.": {
    "en": "Manage imports and recovery copies.",
    "de": "Importe und Wiederherstellungskopien verwalten."
  },
  "Importeren, herstelkopieën en testgegevens beheren.": {
    "en": "Manage imports, recovery copies and test data.",
    "de": "Importe, Wiederherstellungskopien und Testdaten verwalten."
  },
  "In deze oefenomgeving worden geen uitnodigingen of accountrechten aangemaakt.": {
    "en": "This training environment does not create invitations or account permissions.",
    "de": "Diese Übungsumgebung erstellt keine Einladungen oder Kontoberechtigungen."
  },
  "In een eigen bedrijfsomgeving maak je hier een persoonlijke uitnodiging. De ontvanger krijgt toegang na het accepteren met het juiste account.": {
    "en": "In your own company workspace, you create a personal invitation here. The recipient gains access after accepting with the correct account.",
    "de": "In der eigenen Unternehmensumgebung erstellen Sie hier eine persönliche Einladung. Der Empfänger erhält nach Annahme mit dem richtigen Konto Zugriff."
  },
  "In taakbalk": {
    "en": "Inside task bar",
    "de": "Im Aufgabenbalken"
  },
  "In te plannen": {
    "en": "To be scheduled",
    "de": "Einzuplanen"
  },
  "In uitvoering": {
    "en": "In progress",
    "de": "In Bearbeitung"
  },
  "Inactieve accounts": {
    "en": "Inactive accounts",
    "de": "Inaktive Konten"
  },
  "Indigo": {
    "en": "Indigo",
    "de": "Indigo"
  },
  "Ingepland": {
    "en": "Scheduled",
    "de": "Eingeplant"
  },
  "Ingetrokken": {
    "en": "Revoked",
    "de": "Zurückgezogen"
  },
  "Inhoud": {
    "en": "Content",
    "de": "Inhalt"
  },
  "Inklappen": {
    "en": "Collapse",
    "de": "Einklappen"
  },
  "Inplannen volgt de opgeslagen Gantt-fasen. Kies Gereed om dit project af te ronden.": {
    "en": "Scheduling follows the saved Gantt phases. Choose Completed to finish this project.",
    "de": "Die Einplanung folgt den gespeicherten Gantt-Phasen. Wählen Sie Abgeschlossen, um dieses Projekt abzuschließen."
  },
  "Instellingen lokaal bewaard; nog niet gedeeld": {
    "en": "Settings saved locally; not yet shared",
    "de": "Einstellungen lokal gespeichert; noch nicht geteilt"
  },
  "Instellingen onderdelen": {
    "en": "Settings sections",
    "de": "Einstellungsbereiche"
  },
  "Instellingen opgeslagen": {
    "en": "Settings saved",
    "de": "Einstellungen gespeichert"
  },
  "Instellingen opslaan": {
    "en": "Save settings",
    "de": "Einstellungen speichern"
  },
  "Instellingen – Standaard tabellen": {
    "en": "Settings – Standard tables",
    "de": "Einstellungen – Standardtabellen"
  },
  "Instellingen": {
    "en": "Settings",
    "de": "Einstellungen"
  },
  "Integratie": {
    "en": "Integration",
    "de": "Schnittstelle"
  },
  "Integraties": {
    "en": "Integrations",
    "de": "Schnittstellen"
  },
  "Interactielaag niet geladen.": {
    "en": "Interaction layer not loaded.",
    "de": "Die Interaktionsebene ist nicht geladen."
  },
  "Item": {
    "en": "Item",
    "de": "Eintrag"
  },
  "JSON geëxporteerd": {
    "en": "JSON exported",
    "de": "JSON exportiert"
  },
  "JSON- of SQL-bestand met planning": {
    "en": "JSON or SQL file containing planning",
    "de": "JSON- oder SQL-Datei mit Planung"
  },
  "Ja": {
    "en": "Yes",
    "de": "Ja"
  },
  "Jaar": {
    "en": "Year",
    "de": "Jahr"
  },
  "Jaaruitzonderingen herstellen": {
    "en": "Restore annual exceptions",
    "de": "Jahresausnahmen wiederherstellen"
  },
  "Jaarweergave": {
    "en": "Year view",
    "de": "Jahresansicht"
  },
  "Je bedrijf is nog niet actief. Open bedrijfsbeheer.": {
    "en": "Your company is not yet active. Open company management.",
    "de": "Ihr Unternehmen ist noch nicht aktiv. Öffnen Sie die Unternehmensverwaltung."
  },
  "Je bekijkt een revisie. Ga eerst terug naar live planning.": {
    "en": "You are viewing a revision. Return to live planning first.",
    "de": "Sie betrachten eine Revision. Wechseln Sie zuerst zur aktuellen Planung zurück."
  },
  "Je browser kan de demo niet bewaren. Sta lokale browseropslag toe en probeer opnieuw.": {
    "en": "Your browser cannot save the demo. Allow local browser storage and try again.",
    "de": "Ihr Browser kann die Demo nicht speichern. Erlauben Sie lokalen Browserspeicher und versuchen Sie es erneut."
  },
  "Je doorzoekt:": {
    "en": "You are searching:",
    "de": "Sie durchsuchen:"
  },
  "Juli": {
    "en": "July",
    "de": "Juli"
  },
  "Juni": {
    "en": "June",
    "de": "Juni"
  },
  "KVK": {
    "en": "KVK",
    "de": "KVK"
  },
  "Kalender en medewerkers": {
    "en": "Calendar and staff",
    "de": "Kalender und Mitarbeitende"
  },
  "Kalender kon niet worden opgeslagen.": {
    "en": "Could not save calendar.",
    "de": "Der Kalender konnte nicht gespeichert werden."
  },
  "Kalender per dag": {
    "en": "Daily calendar",
    "de": "Kalender je Tag"
  },
  "Kalender": {
    "en": "Calendar",
    "de": "Kalender"
  },
  "Kies afdeling": {
    "en": "Choose department",
    "de": "Abteilung wählen"
  },
  "Kies alle afdelingen of de taken van één afdeling. Bijbehorende fasen blijven zichtbaar.": {
    "en": "Choose all departments or tasks from one department. Related phases remain visible.",
    "de": "Wählen Sie alle Abteilungen oder die Aufgaben einer Abteilung. Zugehörige Phasen bleiben sichtbar."
  },
  "Kies de actieve status om dit project opnieuw te openen.": {
    "en": "Choose the active status to reopen this project.",
    "de": "Wählen Sie den aktiven Status, um dieses Projekt erneut zu öffnen."
  },
  "Kies de afdeling van deze medewerker.": {
    "en": "Choose this employee's department.",
    "de": "Wählen Sie die Abteilung dieser Person."
  },
  "Kies de instellingen en controleer het voorbeeld.": {
    "en": "Choose settings and check the preview.",
    "de": "Wählen Sie die Einstellungen und prüfen Sie die Vorschau."
  },
  "Kies de taak waarvan u het bereik naar deze dag wilt uitbreiden. Bestaande daguren blijven behouden; eventuele tussenliggende dagen krijgen nul uur.": {
    "en": "Choose the task whose range you want to extend to this day. Existing daily hours are retained; intermediate days receive zero hours.",
    "de": "Wählen Sie die Aufgabe, deren Zeitraum Sie bis zu diesem Tag erweitern möchten. Bestehende Tagesstunden bleiben erhalten; Zwischentage erhalten null Stunden."
  },
  "Kies de taak waarvoor u de uren wilt invullen.": {
    "en": "Choose the task for which you want to enter hours.",
    "de": "Wählen Sie die Aufgabe, für die Sie Stunden eintragen möchten."
  },
  "Kies een actieve afdeling om beschikbare uren te wijzigen.": {
    "en": "Choose an active department to change available hours.",
    "de": "Wählen Sie eine aktive Abteilung, um verfügbare Stunden zu ändern."
  },
  "Kies een afdeling uit deze projectplanning.": {
    "en": "Choose a department from this project schedule.",
    "de": "Wählen Sie eine Abteilung aus dieser Projektplanung."
  },
  "Kies een bestaand project.": {
    "en": "Choose an existing project.",
    "de": "Wählen Sie ein bestehendes Projekt."
  },
  "Kies een bestaande afdeling. Nieuwe afdelingen maakt u bij Instellingen.": {
    "en": "Choose an existing department. Create new departments in Settings.",
    "de": "Wählen Sie eine bestehende Abteilung. Neue Abteilungen werden unter Einstellungen angelegt."
  },
  "Kies een bestaande afdeling.": {
    "en": "Choose an existing department.",
    "de": "Wählen Sie eine bestehende Abteilung."
  },
  "Kies een bestaande taak of planningregel voor deze dag.": {
    "en": "Choose an existing task or planning row for this day.",
    "de": "Wählen Sie eine bestehende Aufgabe oder Planungszeile für diesen Tag."
  },
  "Kies een bestaande taak": {
    "en": "Choose an existing task",
    "de": "Bestehende Aufgabe wählen"
  },
  "Kies een capaciteitsperiode van maximaal 1.100 dagen.": {
    "en": "Choose a capacity period of at most 1,100 days.",
    "de": "Wählen Sie einen Kapazitätszeitraum von höchstens 1.100 Tagen."
  },
  "Kies een geldige begin- en einddatum voor de capaciteit.": {
    "en": "Choose valid capacity start and end dates.",
    "de": "Wählen Sie gültige Start- und Enddaten für die Kapazität."
  },
  "Kies een geldige begindatum voor de capaciteit.": {
    "en": "Choose a valid capacity start date.",
    "de": "Wählen Sie ein gültiges Startdatum für die Kapazität."
  },
  "Kies een geldige datum en een eindtijd na de start op dezelfde dag.": {
    "en": "Choose a valid date and an end time after the start on the same day.",
    "de": "Wählen Sie ein gültiges Datum und eine Endzeit nach dem Beginn am selben Tag."
  },
  "Kies een geldige planningsdatum.": {
    "en": "Choose a valid planning date.",
    "de": "Wählen Sie ein gültiges Planungsdatum."
  },
  "Kies een geldige tijdzone, bijvoorbeeld Europe/Amsterdam.": {
    "en": "Choose a valid time zone, for example Europe/Amsterdam.",
    "de": "Wählen Sie eine gültige Zeitzone, zum Beispiel Europe/Amsterdam."
  },
  "Kies een ingestelde afdeling": {
    "en": "Choose a configured department",
    "de": "Eingerichtete Abteilung wählen"
  },
  "Kies een project en vul de taakomschrijving in.": {
    "en": "Choose a project and enter the task description.",
    "de": "Wählen Sie ein Projekt und geben Sie die Aufgabenbeschreibung ein."
  },
  "Kies een vervolgactie. De wizard wijzigt niets zonder expliciete keuze.": {
    "en": "Choose the next action. The wizard changes nothing without an explicit choice.",
    "de": "Wählen Sie die nächste Aktion. Der Assistent ändert nichts ohne ausdrückliche Auswahl."
  },
  "Kies een werkmap, controleer het werkblad en bekijk de herkende projectregels voordat u importeert.": {
    "en": "Choose a workbook, check the worksheet and review recognised project rows before importing.",
    "de": "Wählen Sie eine Arbeitsmappe, prüfen Sie das Arbeitsblatt und die erkannten Projektzeilen vor dem Import."
  },
  "Kies eerst een revisie om te exporteren.": {
    "en": "Select a revision to export first.",
    "de": "Wählen Sie zuerst eine zu exportierende Revision."
  },
  "Kies eerst een taak voor deze uren.": {
    "en": "Choose a task for these hours first.",
    "de": "Wählen Sie zuerst eine Aufgabe für diese Stunden."
  },
  "Kies eerst het project en de afdeling.": {
    "en": "Choose the project and department first.",
    "de": "Wählen Sie zuerst das Projekt und die Abteilung."
  },
  "Kies eerst je bedrijfsomgeving.": {
    "en": "Choose your company workspace first.",
    "de": "Wählen Sie zuerst Ihre Unternehmensumgebung."
  },
  "Kies geldige datums voor de daguren.": {
    "en": "Choose valid dates for daily hours.",
    "de": "Wählen Sie gültige Datumswerte für Tagesstunden."
  },
  "Kies hierna je printer of ‘Opslaan als PDF’ in het afdrukvenster.": {
    "en": "Next choose your printer or ‘Save as PDF’ in the print dialog.",
    "de": "Wählen Sie anschließend im Druckdialog den Drucker oder „Als PDF speichern“."
  },
  "Kies project…": {
    "en": "Choose project…",
    "de": "Projekt wählen…"
  },
  "Kies welke kolommen zichtbaar zijn in de linker Gantt-tabel. Na opslaan wordt elke zichtbare kolom automatisch exact op de inhoud berekend: niet smaller dan de tekst, en niet breder dan nodig.": {
    "en": "Choose which columns are visible in the left Gantt table. After saving, every visible column is fitted exactly to its content: never narrower than the text, and no wider than needed.",
    "de": "Wählen Sie die sichtbaren Spalten der linken Gantt-Tabelle. Nach dem Speichern wird jede sichtbare Spalte genau an den Inhalt angepasst: nicht schmaler als der Text und nicht breiter als nötig."
  },
  "Kies welke projecturen u wilt wijzigen.": {
    "en": "Choose which project hours you want to change.",
    "de": "Wählen Sie die zu ändernden Projektstunden."
  },
  "Kies welke tabelinformatie rond de taakbalk zichtbaar is. Tekst vóór en achter de balk wordt zwart getoond. Tekst in de taakbalk wordt wit getoond. Lange tekst wordt automatisch afgekapt met … zodat het diagram leesbaar blijft.": {
    "en": "Choose which table information is visible around the task bar. Text before and after the bar is black. Text inside the bar is white. Long text is automatically shortened with … to keep the chart readable.",
    "de": "Wählen Sie die Tabelleninformationen am Aufgabenbalken. Text vor und hinter dem Balken ist schwarz, Text im Balken weiß. Lange Texte werden automatisch mit … gekürzt, damit das Diagramm lesbar bleibt."
  },
  "Kies één of meerdere voorgangers. De Gantt-tabel toont deze als regelnummers; intern blijven de taak-id's bewaard voor planning en afhankelijkheden.": {
    "en": "Choose one or more predecessors. The Gantt table shows row numbers; task IDs are retained internally for planning and dependencies.",
    "de": "Wählen Sie einen oder mehrere Vorgänger. Die Gantt-Tabelle zeigt Zeilennummern; intern bleiben Aufgaben-IDs für Planung und Abhängigkeiten erhalten."
  },
  "Kies": {
    "en": "Choose",
    "de": "Wählen"
  },
  "Kies…": {
    "en": "Choose…",
    "de": "Wählen…"
  },
  "Klant BV": {
    "en": "Client Ltd",
    "de": "Kunde GmbH"
  },
  "Klantportaal": {
    "en": "Customer portal",
    "de": "Kundenportal"
  },
  "Kleur kiezen": {
    "en": "Choose colour",
    "de": "Farbe wählen"
  },
  "Kleur voor selectie": {
    "en": "Colour for selection",
    "de": "Farbe für die Auswahl"
  },
  "Kleur wijzigen": {
    "en": "Change colour",
    "de": "Farbe ändern"
  },
  "Kleur": {
    "en": "Colour",
    "de": "Farbe"
  },
  "Kleur{0}": {
    "en": "Colour{0}",
    "de": "Farbe{0}"
  },
  "Klik om te plannen": {
    "en": "Click to schedule",
    "de": "Zum Einplanen klicken"
  },
  "Klik op de uren om te wijzigen": {
    "en": "Click the hours to change them",
    "de": "Zum Ändern auf die Stunden klicken"
  },
  "Klik op een uurcel om te wijzigen · Rechtsklik / …: bronregels en acties": {
    "en": "Click an hour cell to edit · Right-click / …: source rows and actions",
    "de": "Stundenzelle zum Bearbeiten anklicken · Rechtsklick / …: Quellzeilen und Aktionen"
  },
  "Klik voor details": {
    "en": "Click for details",
    "de": "Für Details klicken"
  },
  "Kolom 1": {
    "en": "Column 1",
    "de": "Spalte 1"
  },
  "Kolom 2": {
    "en": "Column 2",
    "de": "Spalte 2"
  },
  "Kolom 3": {
    "en": "Column 3",
    "de": "Spalte 3"
  },
  "Kolom 4": {
    "en": "Column 4",
    "de": "Spalte 4"
  },
  "Kolom sleutel": {
    "en": "Column key",
    "de": "Spaltenschlüssel"
  },
  "Kolom toegevoegd": {
    "en": "Column added",
    "de": "Spalte hinzugefügt"
  },
  "Kolom verplaatst": {
    "en": "Column moved",
    "de": "Spalte verschoben"
  },
  "Kolom verwijderd": {
    "en": "Column removed",
    "de": "Spalte entfernt"
  },
  "Kolom verwijderen": {
    "en": "Remove column",
    "de": "Spalte entfernen"
  },
  "Kolombreedte capaciteit": {
    "en": "Capacity column width",
    "de": "Kapazitätsspaltenbreite"
  },
  "Kolombreedte": {
    "en": "Column width",
    "de": "Spaltenbreite"
  },
  "Kolomkeuze geldt voor dit scherm; de browser kon de voorkeur niet bewaren.": {
    "en": "The column selection applies to this screen; the browser could not save the preference.",
    "de": "Die Spaltenauswahl gilt für diese Ansicht; der Browser konnte die Einstellung nicht speichern."
  },
  "Kolommen beheren": {
    "en": "Manage columns",
    "de": "Spalten verwalten"
  },
  "Kolommen bijgewerkt": {
    "en": "Columns updated",
    "de": "Spalten aktualisiert"
  },
  "Kolommen verslepen, hernoemen en (de)selecteren. Wijzigingen worden opgeslagen.": {
    "en": "Drag, rename and select/deselect columns. Changes are saved.",
    "de": "Spalten verschieben, umbenennen und auswählen/abwählen. Änderungen werden gespeichert."
  },
  "Kolommen": {
    "en": "Columns",
    "de": "Spalten"
  },
  "Kolommenbeheer": {
    "en": "Column management",
    "de": "Spaltenverwaltung"
  },
  "Kolomvolgorde opgeslagen": {
    "en": "Column order saved",
    "de": "Spaltenreihenfolge gespeichert"
  },
  "Kopie": {
    "en": "Copy",
    "de": "Kopie"
  },
  "Kopieer cel (📋)": {
    "en": "Copy cell (📋)",
    "de": "Zelle kopieren (📋)"
  },
  "Kopieer de geselecteerde tekst.": {
    "en": "Copy the selected text.",
    "de": "Kopieren Sie den ausgewählten Text."
  },
  "Kopieer": {
    "en": "Copy",
    "de": "Kopieren"
  },
  "Kopiëren": {
    "en": "Copy",
    "de": "Kopieren"
  },
  "Koppelingen met externe systemen.": {
    "en": "Connections to external systems.",
    "de": "Verbindungen zu externen Systemen."
  },
  "Koppelingsgegevens registreren. Een endpoint invullen activeert nog geen externe verbinding.": {
    "en": "Record integration details. Entering an endpoint does not activate an external connection.",
    "de": "Schnittstellendaten erfassen. Das Eintragen eines Endpunkts aktiviert noch keine externe Verbindung."
  },
  "Korte notitie": {
    "en": "Short note",
    "de": "Kurze Notiz"
  },
  "Korte terugkoppeling / WHY": {
    "en": "Short feedback / WHY",
    "de": "Kurze Rückmeldung / WHY"
  },
  "Korte uitleg": {
    "en": "Short explanation",
    "de": "Kurze Erläuterung"
  },
  "Kritiek pad aan / uit": {
    "en": "Critical path on / off",
    "de": "Kritischer Pfad ein / aus"
  },
  "Kritiek pad": {
    "en": "Critical path",
    "de": "Kritischer Pfad"
  },
  "Laag 4 - Gantt Planning": {
    "en": "Layer 4 - Gantt Planning",
    "de": "Ebene 4 – Gantt-Planung"
  },
  "Laag 4 — Gantt Planning": {
    "en": "Layer 4 — Gantt Planning",
    "de": "Ebene 4 — Gantt-Planung"
  },
  "Laat de beheerder het e-mailadres of de medewerkerkoppeling controleren. Er worden geen werkzaamheden van anderen getoond.": {
    "en": "Ask the administrator to check the email address or employee link. Other people's work is not shown.",
    "de": "Lassen Sie die E-Mail-Adresse oder Mitarbeiterverknüpfung durch den Administrator prüfen. Arbeiten anderer Personen werden nicht angezeigt."
  },
  "Laatste goede kopie herstellen": {
    "en": "Restore last valid copy",
    "de": "Letzte gültige Kopie wiederherstellen"
  },
  "Laatste goede kopie": {
    "en": "Last valid copy",
    "de": "Letzte gültige Kopie"
  },
  "Laatste terugkoppeling": {
    "en": "Latest feedback",
    "de": "Letzte Rückmeldung"
  },
  "Laatste wijziging": {
    "en": "Last change",
    "de": "Letzte Änderung"
  },
  "Label": {
    "en": "Label",
    "de": "Bezeichnung"
  },
  "Labels en kleuren.": {
    "en": "Labels and colours.",
    "de": "Bezeichnungen und Farben."
  },
  "Labels, kleuren, workflow.": {
    "en": "Labels, colours, workflow.",
    "de": "Bezeichnungen, Farben, Ablauf."
  },
  "Labels": {
    "en": "Labels",
    "de": "Bezeichnungen"
  },
  "Laden…": {
    "en": "Loading…",
    "de": "Wird geladen…"
  },
  "Land": {
    "en": "Country",
    "de": "Land"
  },
  "Lange perioden worden over meerdere bladen verdeeld.": {
    "en": "Long periods are spread over multiple sheets.",
    "de": "Lange Zeiträume werden auf mehrere Blätter verteilt."
  },
  "Leeg": {
    "en": "Empty",
    "de": "Leer"
  },
  "Leegmaken": {
    "en": "Clear",
    "de": "Leeren"
  },
  "Legenda": {
    "en": "Legend",
    "de": "Legende"
  },
  "Let op: je werkt nu met lokale browserdata. Collega's zien deze wijzigingen niet.": {
    "en": "Note: you are working with local browser data. Colleagues cannot see these changes.",
    "de": "Hinweis: Sie arbeiten mit lokalen Browserdaten. Kollegen sehen diese Änderungen nicht."
  },
  "Liggend": {
    "en": "Landscape",
    "de": "Querformat"
  },
  "Lijst": {
    "en": "List",
    "de": "Liste"
  },
  "Lime": {
    "en": "Lime",
    "de": "Limettengrün"
  },
  "Live planning geopend": {
    "en": "Live schedule opened",
    "de": "Aktuelle Planung geöffnet"
  },
  "Live planning": {
    "en": "Live schedule",
    "de": "Live-Planung"
  },
  "Lock": {
    "en": "Lock",
    "de": "Sperre"
  },
  "Logo HTTP": {
    "en": "Logo HTTP",
    "de": "Logo HTTP"
  },
  "Logo blijft te groot na verkleinen. Kies een kleiner bestand.": {
    "en": "The logo is still too large after resizing. Choose a smaller file.",
    "de": "Das Logo ist nach dem Verkleinern noch zu groß. Wählen Sie eine kleinere Datei."
  },
  "Logo hoort bij een andere bedrijfsomgeving.": {
    "en": "The logo belongs to another company workspace.",
    "de": "Das Logo gehört zu einer anderen Unternehmensumgebung."
  },
  "Logo is te groot. Gebruik maximaal 3 MB bronbestand.": {
    "en": "The logo is too large. Use a source file of at most 3 MB.",
    "de": "Das Logo ist zu groß. Verwenden Sie eine Quelldatei mit höchstens 3 MB."
  },
  "Logo kon niet als data-URL worden gelezen.": {
    "en": "The logo could not be read as a data URL.",
    "de": "Das Logo konnte nicht als Daten-URL gelesen werden."
  },
  "Logo opgeslagen": {
    "en": "Logo saved",
    "de": "Logo gespeichert"
  },
  "Logo uploaden": {
    "en": "Upload logo",
    "de": "Logo hochladen"
  },
  "Logo verwijderd": {
    "en": "Logo removed",
    "de": "Logo entfernt"
  },
  "Logo verwijderen": {
    "en": "Remove logo",
    "de": "Logo entfernen"
  },
  "Logo-upload kon niet openen": {
    "en": "Could not open logo upload",
    "de": "Logo-Upload konnte nicht geöffnet werden"
  },
  "Lokale kopie": {
    "en": "Local copy",
    "de": "Lokale Kopie"
  },
  "Lokale testmodus": {
    "en": "Local test mode",
    "de": "Lokaler Testmodus"
  },
  "Lokale testmodus. U werkt met testgegevens in dit browservenster; deze wijzigingen worden niet gedeeld.": {
    "en": "Local test mode. You are using test data in this browser window; these changes are not shared.",
    "de": "Lokaler Testmodus. Sie verwenden Testdaten in diesem Browserfenster; diese Änderungen werden nicht geteilt."
  },
  "Lokale wijzigingen downloaden": {
    "en": "Download local changes",
    "de": "Lokale Änderungen herunterladen"
  },
  "Losse planning": {
    "en": "Independent schedule",
    "de": "Unabhängige Planung"
  },
  "Ma (u)": {
    "en": "Mon (h)",
    "de": "Mo (Std.)"
  },
  "Ma": {
    "en": "Mon",
    "de": "Mo"
  },
  "Maak eerst een actuele export voordat je herstelt.": {
    "en": "Create a current export before restoring.",
    "de": "Erstellen Sie vor der Wiederherstellung einen aktuellen Export."
  },
  "Maak eerst een afdeling aan bij Instellingen → Afdelingen.": {
    "en": "Create a department in Settings → Departments first.",
    "de": "Legen Sie zuerst eine Abteilung unter Einstellungen → Abteilungen an."
  },
  "Maak eerst een project.": {
    "en": "Create a project first.",
    "de": "Erstellen Sie zuerst ein Projekt."
  },
  "Maand, week en dag per afdeling en resource": {
    "en": "Month, week and day by department and resource",
    "de": "Monat, Woche und Tag je Abteilung und Ressource"
  },
  "Maand, week en dagplanning voor afdelingen en resources.": {
    "en": "Monthly, weekly and daily planning for departments and resources.",
    "de": "Monats-, Wochen- und Tagesplanung für Abteilungen und Ressourcen."
  },
  "Maand": {
    "en": "Month",
    "de": "Monat"
  },
  "Maandag t/m vrijdag": {
    "en": "Monday to Friday",
    "de": "Montag bis Freitag"
  },
  "Maandag t/m zaterdag": {
    "en": "Monday to Saturday",
    "de": "Montag bis Samstag"
  },
  "Maart": {
    "en": "March",
    "de": "März"
  },
  "Magenta": {
    "en": "Magenta",
    "de": "Magenta"
  },
  "Markeer als gereed": {
    "en": "Mark as completed",
    "de": "Als abgeschlossen markieren"
  },
  "Markeer in behandeling": {
    "en": "Mark as in progress",
    "de": "Als in Bearbeitung markieren"
  },
  "Medewerker uitnodigen": {
    "en": "Invite employee",
    "de": "Mitarbeiter einladen"
  },
  "Medewerker": {
    "en": "Employee",
    "de": "Mitarbeiter"
  },
  "Medewerkers beheren": {
    "en": "Manage employees",
    "de": "Mitarbeitende verwalten"
  },
  "Medewerkers en werkweek": {
    "en": "Staff and working week",
    "de": "Mitarbeitende und Arbeitswoche"
  },
  "Medewerkers, materieel en beschikbaarheid": {
    "en": "Staff, equipment and availability",
    "de": "Mitarbeitende, Geräte und Verfügbarkeit"
  },
  "Medewerkers, materieel, gereedschap en beschikbaarheid": {
    "en": "Staff, equipment, tools and availability",
    "de": "Mitarbeitende, Geräte, Werkzeuge und Verfügbarkeit"
  },
  "Medewerkers, materieel, gereedschap en beschikbaarheid.": {
    "en": "Staff, equipment, tools and availability.",
    "de": "Mitarbeitende, Geräte, Werkzeuge und Verfügbarkeit."
  },
  "Medewerkers, skills, werkweek.": {
    "en": "Staff, skills, working week.",
    "de": "Mitarbeitende, Qualifikationen, Arbeitswoche."
  },
  "Medewerkers, werkweken en persoonlijke kalender": {
    "en": "Staff, working weeks and personal calendar",
    "de": "Mitarbeitende, Arbeitswochen und persönlicher Kalender"
  },
  "Medewerkers": {
    "en": "Staff",
    "de": "Mitarbeitende"
  },
  "Meer acties": {
    "en": "More actions",
    "de": "Weitere Aktionen"
  },
  "Meer dan 50.000 regels: verklein het datumfilter.": {
    "en": "More than 50,000 rows: reduce the date filter.",
    "de": "Mehr als 50.000 Zeilen: Datumsfilter einschränken."
  },
  "Meer gebeurtenissen laden": {
    "en": "Load more events",
    "de": "Weitere Ereignisse laden"
  },
  "Meer modules": {
    "en": "More modules",
    "de": "Weitere Module"
  },
  "Meer": {
    "en": "More",
    "de": "Mehr"
  },
  "Meer-menu sluiten": {
    "en": "Close More menu",
    "de": "Mehr-Menü schließen"
  },
  "Meerdere voorgangers mogelijk. Alleen eerdere regelnummers kunnen gekozen worden. In templates en Gantt worden regelnummers getoond; intern blijven taak-id's bewaard.": {
    "en": "Multiple predecessors are possible. Only earlier row numbers can be selected. Templates and Gantt display row numbers; task IDs are retained internally.",
    "de": "Mehrere Vorgänger sind möglich. Nur frühere Zeilennummern sind auswählbar. Vorlagen und Gantt zeigen Zeilennummern; intern bleiben Aufgaben-IDs erhalten."
  },
  "Meerdere voorgangers mogelijk. In de tabel worden regelnummers getoond.": {
    "en": "Multiple predecessors are possible. The table displays row numbers.",
    "de": "Mehrere Vorgänger sind möglich. Die Tabelle zeigt Zeilennummern."
  },
  "Mei": {
    "en": "May",
    "de": "Mai"
  },
  "Meldingen": {
    "en": "Notifications",
    "de": "Meldungen"
  },
  "Meta": {
    "en": "Meta",
    "de": "Metadaten"
  },
  "Mijlpaal": {
    "en": "Milestone",
    "de": "Meilenstein"
  },
  "Mijn werk": {
    "en": "My work",
    "de": "Meine Arbeit"
  },
  "Mobiele afdeling": {
    "en": "Mobile department",
    "de": "Mobile Abteilungsauswahl"
  },
  "Mobiele capaciteitsperiode": {
    "en": "Mobile capacity period",
    "de": "Mobiler Kapazitätszeitraum"
  },
  "Mobiele capaciteitsweergave": {
    "en": "Mobile capacity view",
    "de": "Mobile Kapazitätsansicht"
  },
  "Mobiele kolombreedte capaciteit": {
    "en": "Mobile capacity column width",
    "de": "Mobile Kapazitätsspaltenbreite"
  },
  "Mobiele projectstatus": {
    "en": "Mobile project status",
    "de": "Mobiler Projektstatus"
  },
  "Mobiele snelnavigatie": {
    "en": "Mobile quick navigation",
    "de": "Mobile Schnellnavigation"
  },
  "Mobiele weergave": {
    "en": "Mobile view",
    "de": "Mobile Ansicht"
  },
  "Module": {
    "en": "Module",
    "de": "Modul"
  },
  "Moment": {
    "en": "Time",
    "de": "Zeitpunkt"
  },
  "Montage": {
    "en": "Assembly",
    "de": "Montage"
  },
  "N.v.t.": {
    "en": "N/A",
    "de": "Nicht zutreffend"
  },
  "NVT": {
    "en": "N/A",
    "de": "Nicht zutreffend"
  },
  "Na herstel": {
    "en": "After recovery",
    "de": "Nach Wiederherstellung"
  },
  "Na vandaag": {
    "en": "After today",
    "de": "Nach heute"
  },
  "Naam medewerker": {
    "en": "Employee name",
    "de": "Name der Person"
  },
  "Naam opgeslagen": {
    "en": "Name saved",
    "de": "Name gespeichert"
  },
  "Naam · Afdeling · UrenPerDag": {
    "en": "Name · Department · HoursPerDay",
    "de": "Name · Abteilung · StundenProTag"
  },
  "Naam, adres, KVK, BTW.": {
    "en": "Name, address, KVK, VAT.",
    "de": "Name, Adresse, KVK, USt."
  },
  "Naam, contactgegevens, handtekening.": {
    "en": "Name, contact details, signature.",
    "de": "Name, Kontaktdaten, Unterschrift."
  },
  "Naam": {
    "en": "Name",
    "de": "Name"
  },
  "Naar": {
    "en": "To",
    "de": "Nach"
  },
  "Nee": {
    "en": "No",
    "de": "Nein"
  },
  "Niet aanwezig": {
    "en": "Not present",
    "de": "Nicht vorhanden"
  },
  "Niet alle wijzigingen zijn gedeeld opgeslagen. Als u nu uitlogt, kunnen uw laatste wijzigingen verloren gaan. Toch uitloggen?": {
    "en": "Not all changes have been saved to shared storage. Signing out now may lose your latest changes. Sign out anyway?",
    "de": "Nicht alle Änderungen wurden im gemeinsamen Speicher gespeichert. Beim Abmelden können letzte Änderungen verloren gehen. Trotzdem abmelden?"
  },
  "Niet gestart": {
    "en": "Not started",
    "de": "Nicht begonnen"
  },
  "Niet toegewezen": {
    "en": "Unassigned",
    "de": "Nicht zugewiesen"
  },
  "Niet van toepassing": {
    "en": "Not applicable",
    "de": "Nicht zutreffend"
  },
  "Niet werkbare dagen": {
    "en": "Non-working days",
    "de": "Arbeitsfreie Tage"
  },
  "Niet-werkbare dagen": {
    "en": "Non-working days",
    "de": "Arbeitsfreie Tage"
  },
  "Niet-werkdag": {
    "en": "Non-working day",
    "de": "Arbeitsfreier Tag"
  },
  "Niets om redo te doen": {
    "en": "Nothing to redo",
    "de": "Nichts zum Wiederholen"
  },
  "Niets om undo te doen": {
    "en": "Nothing to undo",
    "de": "Nichts zum Rückgängigmachen"
  },
  "Nieuw item": {
    "en": "New item",
    "de": "Neuer Eintrag"
  },
  "Nieuw project": {
    "en": "New project",
    "de": "Neues Projekt"
  },
  "Nieuw projectnummer": {
    "en": "New project number",
    "de": "Neue Projektnummer"
  },
  "Nieuw template": {
    "en": "New template",
    "de": "Neue Vorlage"
  },
  "Nieuw": {
    "en": "New",
    "de": "Neu"
  },
  "Nieuwe afdelingen maakt u bij Instellingen → Afdelingen.": {
    "en": "Create new departments in Settings → Departments.",
    "de": "Neue Abteilungen unter Einstellungen → Abteilungen anlegen."
  },
  "Nieuwe fase toevoegen": {
    "en": "Add new phase",
    "de": "Neue Phase hinzufügen"
  },
  "Nieuwe fase": {
    "en": "New phase",
    "de": "Neue Phase"
  },
  "Nieuwe mijlpaal toevoegen": {
    "en": "Add new milestone",
    "de": "Neuen Meilenstein hinzufügen"
  },
  "Nieuwe mijlpaal": {
    "en": "New milestone",
    "de": "Neuer Meilenstein"
  },
  "Nieuwe opdracht": {
    "en": "New order",
    "de": "Neuer Auftrag"
  },
  "Nieuwe opdrachtgever": {
    "en": "New client",
    "de": "Neuer Auftraggeber"
  },
  "Nieuwe planning": {
    "en": "New schedule",
    "de": "Neue Planung"
  },
  "Nieuwe projecten starten als In te plannen. Een opgeslagen Gantt-fase zet het project op Ingepland.": {
    "en": "New projects start as To be scheduled. A saved Gantt phase sets the project to Scheduled.",
    "de": "Neue Projekte beginnen mit Einzuplanen. Eine gespeicherte Gantt-Phase setzt das Projekt auf Eingeplant."
  },
  "Nieuwe projectnaam": {
    "en": "New project name",
    "de": "Neuer Projektname"
  },
  "Nieuwe projectstartdatum": {
    "en": "New project start date",
    "de": "Neues Projektstartdatum"
  },
  "Nieuwe projectstatus": {
    "en": "New project status",
    "de": "Neuer Projektstatus"
  },
  "Nieuwe rit": {
    "en": "New trip",
    "de": "Neue Fahrt"
  },
  "Nieuwe rol": {
    "en": "New role",
    "de": "Neue Rolle"
  },
  "Nieuwe taak toevoegen": {
    "en": "Add new task",
    "de": "Neue Aufgabe hinzufügen"
  },
  "Nieuwe taak": {
    "en": "New task",
    "de": "Neue Aufgabe"
  },
  "Nieuwe waarde": {
    "en": "New value",
    "de": "Neuer Wert"
  },
  "Nodig een nieuwe collega uit via Medewerker uitnodigen. In bedrijfsbeheer staan de persoonlijke uitnodigingslink, verzendstatus en accountrechten bij elkaar. Hieronder kun je bestaande toegang rechtstreeks aanpassen.": {
    "en": "Invite a new colleague using Invite employee. Company management groups the personal invitation link, delivery status and account permissions together. You can adjust existing access directly below.",
    "de": "Laden Sie neue Kollegen über Mitarbeiter einladen ein. In der Unternehmensverwaltung finden Sie den persönlichen Einladungslink, Versandstatus und die Kontoberechtigungen zusammen. Vorhandene Zugriffe können Sie unten direkt anpassen."
  },
  "Nog geen bestand geladen.": {
    "en": "No file loaded yet.",
    "de": "Noch keine Datei geladen."
  },
  "Nog geen logo ingesteld.": {
    "en": "No logo set yet.",
    "de": "Noch kein Logo eingestellt."
  },
  "Nog geen revisies opgeslagen.": {
    "en": "No revisions saved yet.",
    "de": "Noch keine Revisionen gespeichert."
  },
  "Nog geen terugkoppeling": {
    "en": "No feedback yet",
    "de": "Noch keine Rückmeldung"
  },
  "Nog niet opgeslagen": {
    "en": "Not saved yet",
    "de": "Noch nicht gespeichert"
  },
  "Nog te plannen taken, blokkades en ontbrekende resources.": {
    "en": "Unscheduled tasks, blockers and missing resources.",
    "de": "Noch zu planende Aufgaben, Blockaden und fehlende Ressourcen."
  },
  "Nog te plannen werk, blokkades en ontbrekende resources": {
    "en": "Unscheduled work, blockers and missing resources",
    "de": "Noch zu planende Arbeit, Blockaden und fehlende Ressourcen"
  },
  "Normaal · 100%": {
    "en": "Normal · 100%",
    "de": "Normal · 100 %"
  },
  "Notitie / WHY toevoegen": {
    "en": "Add note / reason",
    "de": "Notiz / Begründung hinzufügen"
  },
  "Notitie opgeslagen": {
    "en": "Note saved",
    "de": "Notiz gespeichert"
  },
  "Notitie": {
    "en": "Note",
    "de": "Notiz"
  },
  "Notities": {
    "en": "Notes",
    "de": "Notizen"
  },
  "November": {
    "en": "November",
    "de": "November"
  },
  "Nr": {
    "en": "No",
    "de": "Nr"
  },
  "Nr.": {
    "en": "No.",
    "de": "Nr."
  },
  "Nu": {
    "en": "Now",
    "de": "Jetzt"
  },
  "OK": {
    "en": "OK",
    "de": "OK"
  },
  "Oktober": {
    "en": "October",
    "de": "Oktober"
  },
  "Olijf": {
    "en": "Olive",
    "de": "Olivgrün"
  },
  "Omschrijving": {
    "en": "Description",
    "de": "Beschreibung"
  },
  "Omvang": {
    "en": "Size",
    "de": "Umfang"
  },
  "Onbekend": {
    "en": "Unknown",
    "de": "Unbekannt"
  },
  "Ondersteuning · Alleen lezen ·": {
    "en": "Support · Read only ·",
    "de": "Support · Schreibgeschützt ·"
  },
  "Ondersteunt projectlijsten met kolommen zoals Nummer, Projectomschr., Opdrachtgever, Tekenaar, Status, Actie, Montage, Planning.": {
    "en": "Supports project lists with columns such as Nummer, Projectomschr., Opdrachtgever, Tekenaar, Status, Actie, Montage, Planning.",
    "de": "Unterstützt Projektlisten mit Spalten wie Nummer, Projectomschr., Opdrachtgever, Tekenaar, Status, Actie, Montage, Planning."
  },
  "Onderweg": {
    "en": "En route",
    "de": "Unterwegs"
  },
  "Ongedaan maken": {
    "en": "Undo",
    "de": "Rückgängig"
  },
  "Ongeldig .xlsx-bestand.": {
    "en": "Invalid .xlsx file.",
    "de": "Ungültige .xlsx-Datei."
  },
  "Ongeldig .xlsx-bestand: ZIP-eindblok ontbreekt.": {
    "en": "Invalid .xlsx file: ZIP end block is missing.",
    "de": "Ungültige .xlsx-Datei: ZIP-Endblock fehlt."
  },
  "Ongeldig .xlsx-bestand: ZIP-index valt buiten het bestand.": {
    "en": "Invalid .xlsx file: ZIP index lies outside the file.",
    "de": "Ungültige .xlsx-Datei: ZIP-Index liegt außerhalb der Datei."
  },
  "Ongeldig .xlsx-bestand: central directory corrupt.": {
    "en": "Invalid .xlsx file: corrupt central directory.",
    "de": "Ungültige .xlsx-Datei: zentrales Verzeichnis beschädigt."
  },
  "Ongeldig logoformaat. Alleen PNG/JPG/JPEG wordt opgeslagen.": {
    "en": "Invalid logo format. Only PNG/JPG/JPEG is stored.",
    "de": "Ungültiges Logoformat. Nur PNG/JPG/JPEG wird gespeichert."
  },
  "Ongeldige datum": {
    "en": "Invalid date",
    "de": "Ungültiges Datum"
  },
  "Ongeldige planningsdatum.": {
    "en": "Invalid planning date.",
    "de": "Ungültiges Planungsdatum."
  },
  "Ontbrekende kolommen:": {
    "en": "Missing columns:",
    "de": "Fehlende Spalten:"
  },
  "Ontgrendel de taak of fase eerst.": {
    "en": "Unlock the task or phase first.",
    "de": "Entsperren Sie zuerst die Aufgabe oder Phase."
  },
  "Ontgrendelen": {
    "en": "Unlock",
    "de": "Entsperren"
  },
  "Oorzaak, betrokken planning en gerichte acties": {
    "en": "Cause, affected planning and targeted actions",
    "de": "Ursache, betroffene Planung und gezielte Maßnahmen"
  },
  "Oorzaak": {
    "en": "Cause",
    "de": "Ursache"
  },
  "Op schema": {
    "en": "On schedule",
    "de": "Im Zeitplan"
  },
  "Opdrachtgever (projectbron)": {
    "en": "Client (project source)",
    "de": "Auftraggeber (Projektquelle)"
  },
  "Opdrachtgever bijgewerkt": {
    "en": "Client updated",
    "de": "Auftraggeber aktualisiert"
  },
  "Opdrachtgever": {
    "en": "Client",
    "de": "Auftraggeber"
  },
  "Opdrachtgevers en contactpersonen": {
    "en": "Clients and contacts",
    "de": "Auftraggeber und Ansprechpartner"
  },
  "Opdrachtgevers": {
    "en": "Clients",
    "de": "Auftraggeber"
  },
  "Open Afdelingen": {
    "en": "Open Departments",
    "de": "Abteilungen öffnen"
  },
  "Open Capaciteit": {
    "en": "Open Capacity",
    "de": "Kapazität öffnen"
  },
  "Open Gantt": {
    "en": "Open Gantt",
    "de": "Gantt öffnen"
  },
  "Open Preflight": {
    "en": "Open Preflight",
    "de": "Vorabprüfung öffnen"
  },
  "Open Projectoverzicht": {
    "en": "Open project overview",
    "de": "Projektübersicht öffnen"
  },
  "Open afdelingsplanning": {
    "en": "Open department planning",
    "de": "Abteilungsplanung öffnen"
  },
  "Open capaciteit": {
    "en": "Open capacity",
    "de": "Kapazität öffnen"
  },
  "Open conflicten": {
    "en": "Open conflicts",
    "de": "Konflikte öffnen"
  },
  "Open dagplanning": {
    "en": "Open daily planning",
    "de": "Tagesplanung öffnen"
  },
  "Open een lokale kopie met 76 voorbeeldprojecten. Wijzigingen in deze testmodus worden alleen in dit browsertabblad bewaard.": {
    "en": "Open a local copy with 76 example projects. Changes in this test mode are saved only in this browser tab.",
    "de": "Öffnen Sie eine lokale Kopie mit 76 Beispielprojekten. Änderungen in diesem Testmodus werden nur in diesem Browser-Tab gespeichert."
  },
  "Open instellingen →": {
    "en": "Open settings →",
    "de": "Einstellungen öffnen →"
  },
  "Open kalender": {
    "en": "Open calendar",
    "de": "Kalender öffnen"
  },
  "Open module": {
    "en": "Open module",
    "de": "Modul öffnen"
  },
  "Open project": {
    "en": "Open project",
    "de": "Projekt öffnen"
  },
  "Open projectplanning": {
    "en": "Open project planning",
    "de": "Projektplanung öffnen"
  },
  "Open taak": {
    "en": "Open task",
    "de": "Aufgabe öffnen"
  },
  "Open tabel →": {
    "en": "Open table →",
    "de": "Tabelle öffnen →"
  },
  "Open weekplanning": {
    "en": "Open weekly planning",
    "de": "Wochenplanung öffnen"
  },
  "Open": {
    "en": "Open",
    "de": "Öffnen"
  },
  "Operationele planning en resource-indeling.": {
    "en": "Operational planning and resource allocation.",
    "de": "Operative Planung und Ressourcenzuordnung."
  },
  "Opgeslagen": {
    "en": "Saved",
    "de": "Gespeichert"
  },
  "Opgetelde ingeplande uren in de gekozen periode. Klik om deze daguren te wijzigen.": {
    "en": "Total scheduled hours in the selected period. Click to change these daily hours.",
    "de": "Summe der geplanten Stunden im gewählten Zeitraum. Klicken Sie, um diese Tagesstunden zu ändern."
  },
  "Opmaakinstellingen onthouden voor dit overzicht": {
    "en": "Remember layout settings for this view",
    "de": "Layouteinstellungen für diese Ansicht merken"
  },
  "Opmerking / reden afwijking": {
    "en": "Comment / reason for deviation",
    "de": "Kommentar / Grund der Abweichung"
  },
  "Opmerking / reden wijziging": {
    "en": "Comment / reason for change",
    "de": "Kommentar / Grund der Änderung"
  },
  "Opmerking": {
    "en": "Comment",
    "de": "Kommentar"
  },
  "Opmerkingen": {
    "en": "Comments",
    "de": "Kommentare"
  },
  "Opnieuw laden": {
    "en": "Reload",
    "de": "Neu laden"
  },
  "Opnieuw openen": {
    "en": "Reopen",
    "de": "Erneut öffnen"
  },
  "Opnieuw uitvoeren": {
    "en": "Redo",
    "de": "Wiederholen"
  },
  "Opnieuw verbinden": {
    "en": "Reconnect",
    "de": "Erneut verbinden"
  },
  "De planning is intussen gewijzigd. Je invoer staat nog in dit venster. Kies Opnieuw vergelijken om verder te gaan.": {
    "en": "The shared plan has changed. Your entries are still in this window. Choose Compare again to continue.",
    "de": "Die gemeinsame Planung hat sich geändert. Ihre Eingaben stehen weiterhin in diesem Fenster. Wählen Sie Erneut vergleichen, um fortzufahren."
  },
  "Dezelfde gegevens zijn verschillend gewijzigd. Uw wijzigingen blijven in dit scherm; er is niets overschreven.": {
    "en": "The same data was edited differently. Your changes remain in this window. No data has been overwritten.",
    "de": "Dieselben Daten wurden unterschiedlich geändert. Ihre Änderungen bleiben in diesem Fenster. Es wurden keine Daten überschrieben."
  },
  "Opnieuw vergelijken": {
    "en": "Compare again",
    "de": "Erneut vergleichen"
  },
  "Opnieuw ↷": {
    "en": "Redo ↷",
    "de": "Wiederholen ↷"
  },
  "Opnieuw": {
    "en": "Redo",
    "de": "Wiederholen"
  },
  "Opslaan als revisie": {
    "en": "Save as revision",
    "de": "Als Revision speichern"
  },
  "Opslaan geblokkeerd: lokale fallback mag productie-D1 niet automatisch overschrijven.": {
    "en": "Saving blocked: local fallback must not automatically overwrite production D1.",
    "de": "Speichern blockiert: Die lokale Ersatzkopie darf die produktive D1-Datenbank nicht automatisch überschreiben."
  },
  "Opslaan is niet gelukt.": {
    "en": "Saving was unsuccessful.",
    "de": "Speichern war nicht erfolgreich."
  },
  "Opslaan mislukt.": {
    "en": "Save failed.",
    "de": "Speichern fehlgeschlagen."
  },
  "Opslaan naam": {
    "en": "Save name",
    "de": "Name speichern"
  },
  "Opslaan": {
    "en": "Save",
    "de": "Speichern"
  },
  "Opslaan…": {
    "en": "Saving…",
    "de": "Wird gespeichert…"
  },
  "Opslag controleren…": {
    "en": "Checking storage…",
    "de": "Speicher wird geprüft…"
  },
  "Opslag en actuele aandachtspunten": {
    "en": "Storage and current issues",
    "de": "Speicher und aktuelle Hinweise"
  },
  "Opslagstatus bekijken": {
    "en": "View storage status",
    "de": "Speicherstatus anzeigen"
  },
  "Opstartcontrole": {
    "en": "Startup check",
    "de": "Startprüfung"
  },
  "Oranje": {
    "en": "Orange",
    "de": "Orange"
  },
  "Oude waarde": {
    "en": "Old value",
    "de": "Alter Wert"
  },
  "Overlappingen": {
    "en": "Overlaps",
    "de": "Überschneidungen"
  },
  "Overschrijding": {
    "en": "Overrun",
    "de": "Überschreitung"
  },
  "P": {
    "en": "P",
    "de": "P"
  },
  "P-1005": {
    "en": "P-1005",
    "de": "P-1005"
  },
  "PNG/JPG/JPEG. SVG wordt bewust niet opgeslagen vanwege veiligheid; gebruik PNG voor vectorlogo’s. Maximaal 1,5 MB na optimalisatie. JPG/PNG worden automatisch passend verkleind.": {
    "en": "PNG/JPG/JPEG. SVG is not stored for security reasons; use PNG for vector logos. Maximum 1.5 MB after optimisation. JPG/PNG are automatically resized to fit.",
    "de": "PNG/JPG/JPEG. SVG wird aus Sicherheitsgründen nicht gespeichert; verwenden Sie PNG für Vektorlogos. Höchstens 1,5 MB nach Optimierung. JPG/PNG werden automatisch passend verkleinert."
  },
  "PROJECTEN": {
    "en": "PROJECTS",
    "de": "PROJEKTE"
  },
  "PROJECTUREN": {
    "en": "PROJECT HOURS",
    "de": "PROJEKTSTUNDEN"
  },
  "Paars": {
    "en": "Purple",
    "de": "Violett"
  },
  "Pagina's met conflicten": {
    "en": "Pages with conflicts",
    "de": "Seiten mit Konflikten"
  },
  "Papier · liggend": {
    "en": "Paper · landscape",
    "de": "Papier · Querformat"
  },
  "Papierformaat": {
    "en": "Paper size",
    "de": "Papierformat"
  },
  "Pas je zoekterm of filter aan.": {
    "en": "Adjust your search term or filter.",
    "de": "Passen Sie Ihren Suchbegriff oder Filter an."
  },
  "Periode": {
    "en": "Period",
    "de": "Zeitraum"
  },
  "Periodekolommen {0}–{1} van {2}: {3} t/m {4}. De samenvatting telt de volledige gekozen periode; vaste projectkolommen gelden voor de hele projectplanning.": {
    "en": "Period columns {0}–{1} of {2}: {3} to {4}. The summary covers the entire selected period; fixed project columns apply to the entire project plan.",
    "de": "Zeitraumspalten {0}–{1} von {2}: {3} bis {4}. Die Zusammenfassung umfasst den gesamten gewählten Zeitraum; feste Projektspalten gelten für die gesamte Projektplanung."
  },
  "Permissies": {
    "en": "Permissions",
    "de": "Berechtigungen"
  },
  "Permission": {
    "en": "Permission",
    "de": "Berechtigung"
  },
  "Personeelscapaciteit (u)": {
    "en": "Staff capacity (h)",
    "de": "Personalkapazität (Std.)"
  },
  "Personeelscapaciteit bijna vol": {
    "en": "Staff capacity nearly full",
    "de": "Personalkapazität fast ausgeschöpft"
  },
  "Personeelscapaciteit wijzigen voor {0}": {
    "en": "Change staff capacity for {0}",
    "de": "Personalkapazität für {0} ändern"
  },
  "Personeelscapaciteit wijzigen": {
    "en": "Change staff capacity",
    "de": "Personalkapazität ändern"
  },
  "Personeelscapaciteit": {
    "en": "Staff capacity",
    "de": "Personalkapazität"
  },
  "Personeelsuren {0} op {1}": {
    "en": "Staff hours {0} on {1}",
    "de": "Personalstunden {0} am {1}"
  },
  "Persoonlijke uitnodigingen en hun werkelijke verzendstatus beheer je via Medewerker uitnodigen. Een geregistreerde notitie hieronder verleent geen accounttoegang.": {
    "en": "Manage personal invitations and their actual delivery status via Invite employee. A note registered below does not grant account access.",
    "de": "Verwalten Sie persönliche Einladungen und ihren tatsächlichen Versandstatus über Mitarbeiter einladen. Eine unten erfasste Notiz gewährt keinen Kontozugriff."
  },
  "Phase 14": {
    "en": "Phase 14",
    "de": "Phase 14"
  },
  "Pijlen kiezen een resultaat; Enter opent het. De knoppen openen direct Project, Gantt, Resource, Capaciteit, Project 360 of Bestanden.": {
    "en": "Use arrow keys to select a result; Enter opens it. The buttons directly open Project, Gantt, Resource, Capacity, Project 360 or Files.",
    "de": "Wählen Sie mit den Pfeiltasten ein Ergebnis; Enter öffnet es. Die Schaltflächen öffnen direkt Projekt, Gantt, Ressource, Kapazität, Projekt 360 oder Dateien."
  },
  "Plaats": {
    "en": "City",
    "de": "Ort"
  },
  "Plan deze taak": {
    "en": "Schedule this task",
    "de": "Diese Aufgabe planen"
  },
  "Planbord doorzoeken": {
    "en": "Search planning board",
    "de": "Plantafel durchsuchen"
  },
  "Planbord op afdeling filteren": {
    "en": "Filter planning board by department",
    "de": "Plantafel nach Abteilung filtern"
  },
  "Planbord op status filteren": {
    "en": "Filter planning board by status",
    "de": "Plantafel nach Status filtern"
  },
  "Planbord overzicht": {
    "en": "Planning board overview",
    "de": "Plantafelübersicht"
  },
  "Planbord week": {
    "en": "Weekly planning board",
    "de": "Wochenplantafel"
  },
  "Planbord": {
    "en": "Planning board",
    "de": "Plantafel"
  },
  "Planbordweergave selecteren": {
    "en": "Select planning board view",
    "de": "Plantafelansicht auswählen"
  },
  "Plannen": {
    "en": "Schedule",
    "de": "Planen"
  },
  "Planning & uren": {
    "en": "Planning & hours",
    "de": "Planung und Stunden"
  },
  "Planning beheren": {
    "en": "Manage planning",
    "de": "Planung verwalten"
  },
  "Planning herberekenen": {
    "en": "Recalculate planning",
    "de": "Planung neu berechnen"
  },
  "Planning importeren (JSON / SQL)": {
    "en": "Import planning (JSON / SQL)",
    "de": "Planung importieren (JSON / SQL)"
  },
  "Planning laden": {
    "en": "Load planning",
    "de": "Planung laden"
  },
  "Planning laden...": {
    "en": "Loading planning...",
    "de": "Planung wird geladen..."
  },
  "Planning opslaan als revisie": {
    "en": "Save planning as revision",
    "de": "Planung als Revision speichern"
  },
  "Planning toevoegen": {
    "en": "Add planning",
    "de": "Planung hinzufügen"
  },
  "Planning voldoet aan de afhankelijkheden": {
    "en": "Planning satisfies the dependencies",
    "de": "Planung erfüllt die Abhängigkeiten"
  },
  "Planning, fasen, taken, afhankelijkheden en voortgang.": {
    "en": "Planning, phases, tasks, dependencies and progress.",
    "de": "Planung, Phasen, Aufgaben, Abhängigkeiten und Fortschritt."
  },
  "Planning, voortgang en aandachtspunten": {
    "en": "Planning, progress and issues",
    "de": "Planung, Fortschritt und Hinweise"
  },
  "Planning": {
    "en": "Planning",
    "de": "Planung"
  },
  "Planningcheck": {
    "en": "Planning check",
    "de": "Planungsprüfung"
  },
  "Planningregel": {
    "en": "Planning row",
    "de": "Planungszeile"
  },
  "Planningrevisies": {
    "en": "Planning revisions",
    "de": "Planungsrevisionen"
  },
  "Planningsdatum": {
    "en": "Planning date",
    "de": "Planungsdatum"
  },
  "Planningsweek": {
    "en": "Planning week",
    "de": "Planungswoche"
  },
  "Planningtoewijzingen": {
    "en": "Planning assignments",
    "de": "Planungszuordnungen"
  },
  "Portfolio en Project 360": {
    "en": "Portfolio and Project 360",
    "de": "Portfolio und Projekt 360"
  },
  "Portfolio-overzicht, risico's en Project 360.": {
    "en": "Portfolio overview, risks and Project 360.",
    "de": "Portfolioübersicht, Risiken und Projekt 360."
  },
  "Postcode": {
    "en": "Postal code",
    "de": "Postleitzahl"
  },
  "Preflight / planningcontrole": {
    "en": "Preflight / planning check",
    "de": "Vorab- / Planungsprüfung"
  },
  "Preflight V29 compatibel": {
    "en": "Preflight V29 compatible",
    "de": "Vorabprüfung V29-kompatibel"
  },
  "Preflight": {
    "en": "Preflight",
    "de": "Vorabprüfung"
  },
  "Preview": {
    "en": "Preview",
    "de": "Vorschau"
  },
  "Print A3": {
    "en": "Print A3",
    "de": "A3 drucken"
  },
  "Print conflicten": {
    "en": "Print conflicts",
    "de": "Konflikte drucken"
  },
  "Print dag": {
    "en": "Print day",
    "de": "Tag drucken"
  },
  "Print resources": {
    "en": "Print resources",
    "de": "Ressourcen drucken"
  },
  "Print rollen": {
    "en": "Print roles",
    "de": "Rollen drucken"
  },
  "Print taak": {
    "en": "Print task",
    "de": "Aufgabe drucken"
  },
  "Print week": {
    "en": "Print week",
    "de": "Woche drucken"
  },
  "Print werkvoorraad": {
    "en": "Print backlog",
    "de": "Arbeitsvorrat drucken"
  },
  "Print": {
    "en": "Print",
    "de": "Drucken"
  },
  "Prioriteit": {
    "en": "Priority",
    "de": "Priorität"
  },
  "Profiel": {
    "en": "Profile",
    "de": "Profil"
  },
  "Project (ID)": {
    "en": "Project (ID)",
    "de": "Projekt (ID)"
  },
  "Project / afdeling": {
    "en": "Project / department",
    "de": "Projekt / Abteilung"
  },
  "Project / naam": {
    "en": "Project / name",
    "de": "Projekt / Name"
  },
  "Project 360": {
    "en": "Project 360",
    "de": "Projekt 360"
  },
  "Project KPI overzicht": {
    "en": "Project KPI overview",
    "de": "Projektkennzahlenübersicht"
  },
  "Project bijgewerkt": {
    "en": "Project updated",
    "de": "Projekt aktualisiert"
  },
  "Project bijgewerkt; dubbele urenregels zijn ongewijzigd. Controleer Uren per afdeling.": {
    "en": "Project updated; duplicate hours rows are unchanged. Check Hours per department.",
    "de": "Projekt aktualisiert; doppelte Stundenzeilen bleiben unverändert. Prüfen Sie Stunden je Abteilung."
  },
  "Project fallback": {
    "en": "Project fallback",
    "de": "Projektersatz"
  },
  "Project fuzzy zoeken": {
    "en": "Fuzzy project search",
    "de": "Ungefähre Projektsuche"
  },
  "Project gereed gemeld; zichtbaar onder Gereed.": {
    "en": "Project marked complete; visible under Completed.",
    "de": "Projekt als abgeschlossen markiert; unter Abgeschlossen sichtbar."
  },
  "Project hersteld en opgeslagen.": {
    "en": "Project restored and saved.",
    "de": "Projekt wiederhergestellt und gespeichert."
  },
  "Project is niet meer aanwezig.": {
    "en": "Project no longer exists.",
    "de": "Projekt ist nicht mehr vorhanden."
  },
  "Project kiezen": {
    "en": "Choose project",
    "de": "Projekt auswählen"
  },
  "Project niet gevonden.": {
    "en": "Project not found.",
    "de": "Projekt nicht gefunden."
  },
  "Project opnieuw geopend.": {
    "en": "Project reopened.",
    "de": "Projekt erneut geöffnet."
  },
  "Project toegevoegd": {
    "en": "Project added",
    "de": "Projekt hinzugefügt"
  },
  "Project toevoegen": {
    "en": "Add project",
    "de": "Projekt hinzufügen"
  },
  "Project verwijderd en opgeslagen.": {
    "en": "Project deleted and saved.",
    "de": "Projekt gelöscht und gespeichert."
  },
  "Project verwijderd; opslag wordt bevestigd…": {
    "en": "Project deleted; storage confirmation pending…",
    "de": "Projekt gelöscht; Speicherbestätigung steht aus…"
  },
  "Project verwijderen": {
    "en": "Delete project",
    "de": "Projekt löschen"
  },
  "Project wijzigen": {
    "en": "Edit project",
    "de": "Projekt bearbeiten"
  },
  "Project zoeken": {
    "en": "Search project",
    "de": "Projekt suchen"
  },
  "Project zonder Gantt-planning": {
    "en": "Project without Gantt planning",
    "de": "Projekt ohne Gantt-Planung"
  },
  "Project zonder afdelingsuren": {
    "en": "Project without department hours",
    "de": "Projekt ohne Abteilungsstunden"
  },
  "Project, opdrachtgever of status": {
    "en": "Project, client or status",
    "de": "Projekt, Auftraggeber oder Status"
  },
  "Project": {
    "en": "Project",
    "de": "Projekt"
  },
  "Projectacties": {
    "en": "Project actions",
    "de": "Projektaktionen"
  },
  "Projectafdeling": {
    "en": "Project department",
    "de": "Projektabteilung"
  },
  "Projectbudget wijzigen": {
    "en": "Change project budget",
    "de": "Projektbudget ändern"
  },
  "Projectbudget {0} {1} regel {2}": {
    "en": "Project budget {0} {1} row {2}",
    "de": "Projektbudget {0} {1} Zeile {2}"
  },
  "Projectbudget, benodigde uren en verschil": {
    "en": "Project budget, required hours and difference",
    "de": "Projektbudget, benötigte Stunden und Differenz"
  },
  "Projectcategorieën": {
    "en": "Project categories",
    "de": "Projektkategorien"
  },
  "Projecteigenschappen": {
    "en": "Project properties",
    "de": "Projekteigenschaften"
  },
  "Projecten en overdracht per week": {
    "en": "Projects and handover per week",
    "de": "Projekte und Übergaben je Woche"
  },
  "Projecten en taakstatussen": {
    "en": "Projects and task statuses",
    "de": "Projekte und Aufgabenstatus"
  },
  "Projecten inklappen": {
    "en": "Collapse projects",
    "de": "Projekte einklappen"
  },
  "Projecten per status": {
    "en": "Projects by status",
    "de": "Projekte nach Status"
  },
  "Projecten uitklappen": {
    "en": "Expand projects",
    "de": "Projekte ausklappen"
  },
  "Projecten zoeken op mobiel": {
    "en": "Search projects on mobile",
    "de": "Projekte auf dem Mobilgerät suchen"
  },
  "Projecten zoeken": {
    "en": "Search projects",
    "de": "Projekte suchen"
  },
  "Projecten —": {
    "en": "Projects —",
    "de": "Projekte —"
  },
  "Projecten, taken en instellingen": {
    "en": "Projects, tasks and settings",
    "de": "Projekte, Aufgaben und Einstellungen"
  },
  "Projecten": {
    "en": "Projects",
    "de": "Projekte"
  },
  "Projectfasen, statussen, kolommen.": {
    "en": "Project phases, statuses, columns.",
    "de": "Projektphasen, Status und Spalten."
  },
  "Projectgegevens en uren per afdeling": {
    "en": "Project details and hours per department",
    "de": "Projektdaten und Stunden je Abteilung"
  },
  "Projectgegevens, afdelingsuren en projectstatus beheren.": {
    "en": "Manage project details, department hours and project status.",
    "de": "Projektdaten, Abteilungsstunden und Projektstatus verwalten."
  },
  "Projectgegevens": {
    "en": "Project details",
    "de": "Projektdaten"
  },
  "Projectgezondheid": {
    "en": "Project health",
    "de": "Projektzustand"
  },
  "Projectmatrix tonen": {
    "en": "Show project matrix",
    "de": "Projektmatrix anzeigen"
  },
  "Projectnaam bijgewerkt": {
    "en": "Project name updated",
    "de": "Projektname aktualisiert"
  },
  "Projectnaam ontbreekt bij het nieuwe project.": {
    "en": "Project name is missing for the new project.",
    "de": "Beim neuen Projekt fehlt der Projektname."
  },
  "Projectnaam": {
    "en": "Project name",
    "de": "Projektname"
  },
  "Projectnotities": {
    "en": "Project notes",
    "de": "Projektnotizen"
  },
  "Projectnummer ontbreekt.": {
    "en": "Project number is missing.",
    "de": "Projektnummer fehlt."
  },
  "Projectnummer · Projectnaam · Opdrachtgever · Status · Startdatum (optioneel)": {
    "en": "Project number · Project name · Client · Status · Start date (optional)",
    "de": "Projektnummer · Projektname · Auftraggeber · Status · Startdatum (optional)"
  },
  "Projectnummer": {
    "en": "Project number",
    "de": "Projektnummer"
  },
  "Projectoverzicht doorzoeken": {
    "en": "Search project overview",
    "de": "Projektübersicht durchsuchen"
  },
  "Projectoverzicht": {
    "en": "Project overview",
    "de": "Projektübersicht"
  },
  "Projectplanning en detailafstemming.": {
    "en": "Project planning and detailed coordination.",
    "de": "Projektplanung und Detailabstimmung."
  },
  "Projectplanning": {
    "en": "Project planning",
    "de": "Projektplanung"
  },
  "Projectregels": {
    "en": "Project rows",
    "de": "Projektzeilen"
  },
  "Projectstatus filteren": {
    "en": "Filter project status",
    "de": "Projektstatus filtern"
  },
  "Projectstatus filtert benodigde uren en projectregels. De beschikbare capaciteit volgt de gekozen afdeling en kalender.": {
    "en": "Project status filters required hours and project rows. Available capacity follows the selected department and calendar.",
    "de": "Der Projektstatus filtert benötigte Stunden und Projektzeilen. Die verfügbare Kapazität richtet sich nach der gewählten Abteilung und dem Kalender."
  },
  "Projectstatus": {
    "en": "Project status",
    "de": "Projektstatus"
  },
  "Projectstatussen zijn In te plannen, Ingepland en Gereed. Gebruik voor taakstatussen de scope taak.": {
    "en": "Project statuses are To schedule, Scheduled and Completed. Use the task scope for task statuses.",
    "de": "Projektstatus sind Zu planen, Geplant und Abgeschlossen. Verwenden Sie für Aufgabenstatus den Bereich Aufgabe."
  },
  "Projecttotalen · daguren in de gekozen periode": {
    "en": "Project totals · daily hours in the selected period",
    "de": "Projektsummen · Tagesstunden im gewählten Zeitraum"
  },
  "Projecturen bijgewerkt. Opslag wordt automatisch bevestigd.": {
    "en": "Project hours updated. Storage will be confirmed automatically.",
    "de": "Projektstunden aktualisiert. Die Speicherung wird automatisch bestätigt."
  },
  "Projecturen per afdeling": {
    "en": "Project hours per department",
    "de": "Projektstunden je Abteilung"
  },
  "Projecturen zijn voor uw rol alleen leesbaar.": {
    "en": "Project hours are read-only for your role.",
    "de": "Projektstunden sind für Ihre Rolle schreibgeschützt."
  },
  "Projecturen": {
    "en": "Project hours",
    "de": "Projektstunden"
  },
  "R01": {
    "en": "R01",
    "de": "R01"
  },
  "Rand: datumuitzondering": {
    "en": "Border: date exception",
    "de": "Rand: Datumausnahme"
  },
  "Rapport niet beschikbaar": {
    "en": "Report unavailable",
    "de": "Bericht nicht verfügbar"
  },
  "Rapport templates": {
    "en": "Report templates",
    "de": "Berichtsvorlagen"
  },
  "Rapport": {
    "en": "Report",
    "de": "Bericht"
  },
  "Rapportages vanuit dezelfde planning": {
    "en": "Reports from the same planning data",
    "de": "Berichte aus denselben Planungsdaten"
  },
  "Rapportages, signaleringen en exports.": {
    "en": "Reports, alerts and exports.",
    "de": "Berichte, Hinweise und Exporte."
  },
  "Rapportbereik selecteren": {
    "en": "Select report scope",
    "de": "Berichtsumfang auswählen"
  },
  "Rapporten fuzzy zoeken": {
    "en": "Fuzzy report search",
    "de": "Ungefähre Berichtssuche"
  },
  "Rapporten gebruiken de gekozen periode, projecten en het geselecteerde scenario.": {
    "en": "Reports use the selected period, projects and scenario.",
    "de": "Berichte verwenden den gewählten Zeitraum, die Projekte und das gewählte Szenario."
  },
  "Rapporten tonen concrete metingen en foutregels. Een rapport vervangt de controle van de werkstromen niet.": {
    "en": "Reports show concrete measurements and error rows. A report does not replace checking the workflows.",
    "de": "Berichte zeigen konkrete Messwerte und Fehlerzeilen. Ein Bericht ersetzt nicht die Prüfung der Arbeitsabläufe."
  },
  "Rapporten": {
    "en": "Reports",
    "de": "Berichte"
  },
  "Rapportprojecten filteren": {
    "en": "Filter report projects",
    "de": "Berichtsprojekte filtern"
  },
  "Rapportscenario selecteren": {
    "en": "Select report scenario",
    "de": "Berichtsszenario auswählen"
  },
  "Rapporttemplate zoeken": {
    "en": "Find report template",
    "de": "Berichtsvorlage suchen"
  },
  "Raster": {
    "en": "Grid",
    "de": "Raster"
  },
  "Eigen planning, werkbonnen en urenregistratie.": {
    "en": "Your schedule, work orders and time records.",
    "de": "Eigene Planung, Arbeitsaufträge und Zeiterfassung."
  },
  "Read-only medewerkerportaal met dag- en weekoverzicht.": {
    "en": "Read-only employee portal with daily and weekly views.",
    "de": "Schreibgeschütztes Mitarbeiterportal mit Tages- und Wochenübersicht."
  },
  "Rechtenmatrix, uitnodigingen en viewerrollen.": {
    "en": "Permissions matrix, invitations and viewer roles.",
    "de": "Berechtigungsmatrix, Einladungen und Betrachterrollen."
  },
  "Rechtenmatrix": {
    "en": "Permissions matrix",
    "de": "Berechtigungsmatrix"
  },
  "Rechtenoverzicht": {
    "en": "Permissions overview",
    "de": "Berechtigungsübersicht"
  },
  "Reden": {
    "en": "Reason",
    "de": "Grund"
  },
  "Redo": {
    "en": "Redo",
    "de": "Wiederholen"
  },
  "Regel nr": {
    "en": "Row no.",
    "de": "Zeilennr."
  },
  "Registratie van beveiligingsafspraken; aanmelden en tweestapsverificatie worden beheerd door de aanmeldprovider.": {
    "en": "Record of security agreements; sign-in and two-step verification are managed by the sign-in provider.",
    "de": "Dokumentation der Sicherheitsvereinbarungen; Anmeldung und Zwei-Faktor-Authentifizierung werden vom Anmeldedienst verwaltet."
  },
  "Relatie met {0}": {
    "en": "Relationship with {0}",
    "de": "Beziehung zu {0}"
  },
  "Relatie": {
    "en": "Relationship",
    "de": "Beziehung"
  },
  "Remote save geblokkeerd: printmodus is actief.": {
    "en": "Remote save blocked: print mode is active.",
    "de": "Speichern auf dem Server blockiert: Druckmodus ist aktiv."
  },
  "Reset default": {
    "en": "Restore defaults",
    "de": "Standard wiederherstellen"
  },
  "Reset geblokkeerd: de gedeelde planning is niet bereikbaar.": {
    "en": "Reset blocked: the shared planning is unreachable.",
    "de": "Zurücksetzen blockiert: Die gemeinsame Planung ist nicht erreichbar."
  },
  "Reset roles naar default?": {
    "en": "Reset roles to defaults?",
    "de": "Rollen auf Standard zurücksetzen?"
  },
  "Resource / team": {
    "en": "Resource / team",
    "de": "Ressource / Team"
  },
  "Resource belasting (week)": {
    "en": "Resource load (week)",
    "de": "Ressourcenauslastung (Woche)"
  },
  "Resource regel {0}": {
    "en": "Resource row {0}",
    "de": "Ressource Zeile {0}"
  },
  "Resource selecteren": {
    "en": "Select resource",
    "de": "Ressource auswählen"
  },
  "Resource voor {0}": {
    "en": "Resource for {0}",
    "de": "Ressource für {0}"
  },
  "Resource wijzigen": {
    "en": "Change resource",
    "de": "Ressource ändern"
  },
  "Resource": {
    "en": "Resource",
    "de": "Ressource"
  },
  "Resource-uren uit Planbord; taakuren staan in Geplande taakuren (Gantt)": {
    "en": "Resource hours from Planning board; task hours are listed in Planned task hours (Gantt)",
    "de": "Ressourcenstunden aus der Plantafel; Aufgabenstunden stehen unter Geplante Aufgabenstunden (Gantt)"
  },
  "Resourcenaam ontbreekt.": {
    "en": "Resource name is missing.",
    "de": "Ressourcenname fehlt."
  },
  "Resources": {
    "en": "Resources",
    "de": "Ressourcen"
  },
  "Revisie als live planning hersteld": {
    "en": "Revision restored as live planning",
    "de": "Revision als aktuelle Planung wiederhergestellt"
  },
  "Revisie-PDF": {"en":"Revision PDF","de":"Revisions-PDF"},
  "Bij delen automatisch maken": {"en":"Create automatically when sharing","de":"Beim Teilen automatisch erstellen"},
  "PDF laden mislukt.": {"en":"Could not load the PDF renderer.","de":"Die PDF-Erstellung konnte nicht geladen werden."},
  "Kies een geldige afdrukperiode.": {"en":"Choose a valid print period.","de":"Wählen Sie einen gültigen Druckzeitraum."},
  "Sla de planning eerst op.": {"en":"Save the schedule first.","de":"Speichern Sie zuerst die Planung."},
  "Delen en revisie maken": {
    "en": "Share and create revision",
    "de": "Teilen und Revision erstellen"
  },
  "Revisie opslaan": {
    "en": "Save revision",
    "de": "Revision speichern"
  },
  "Revisie verwijderd": {
    "en": "Revision deleted",
    "de": "Revision gelöscht"
  },
  "Revisie": {
    "en": "Revision",
    "de": "Revision"
  },
  "Revisiedatum": {
    "en": "Revision date",
    "de": "Revisionsdatum"
  },
  "Revisies konden niet worden geladen: {0}": {
    "en": "Revisions could not be loaded: {0}",
    "de": "Revisionen konnten nicht geladen werden: {0}"
  },
  "Revisies openen / bekijken": {
    "en": "Open / view revisions",
    "de": "Revisionen öffnen / ansehen"
  },
  "Revisies zijn vaste snapshots. Bekijken en printen is alleen-lezen. Met": {
    "en": "Revisions are fixed snapshots. Viewing and printing is read-only. With",
    "de": "Revisionen sind feste Momentaufnahmen. Ansicht und Druck sind schreibgeschützt. Mit"
  },
  "Revisies": {
    "en": "Revisions",
    "de": "Revisionen"
  },
  "Richting": {
    "en": "Direction",
    "de": "Richtung"
  },
  "Rij exporteren": {
    "en": "Export row",
    "de": "Zeile exportieren"
  },
  "Rij gedupliceerd": {
    "en": "Row duplicated",
    "de": "Zeile dupliziert"
  },
  "Rij kopiëren": {
    "en": "Copy row",
    "de": "Zeile kopieren"
  },
  "Rij toegevoegd": {
    "en": "Row added",
    "de": "Zeile hinzugefügt"
  },
  "Rij verplaatst": {
    "en": "Row moved",
    "de": "Zeile verschoben"
  },
  "Rij verwijderd": {
    "en": "Row deleted",
    "de": "Zeile gelöscht"
  },
  "Rij verwijderen?": {
    "en": "Delete row?",
    "de": "Zeile löschen?"
  },
  "Rij": {
    "en": "Row",
    "de": "Zeile"
  },
  "Rijen gekopieerd.": {
    "en": "Rows copied.",
    "de": "Zeilen kopiert."
  },
  "Rijen kopiëren": {
    "en": "Copy rows",
    "de": "Zeilen kopieren"
  },
  "Rijen": {
    "en": "Rows",
    "de": "Zeilen"
  },
  "Rijselectie": {
    "en": "Row selection",
    "de": "Zeilenauswahl"
  },
  "Rijtijd (min)": {
    "en": "Driving time (min)",
    "de": "Fahrzeit (Min.)"
  },
  "Rijtijd moet tussen 0 en de beschikbare minuten van deze rit liggen.": {
    "en": "Driving time must be between 0 and the available minutes of this trip.",
    "de": "Die Fahrzeit muss zwischen 0 und den verfügbaren Minuten dieser Fahrt liegen."
  },
  "Rijtijd": {
    "en": "Driving time",
    "de": "Fahrzeit"
  },
  "Rijvolgorde opgeslagen": {
    "en": "Row order saved",
    "de": "Zeilenreihenfolge gespeichert"
  },
  "Rit bewerken": {
    "en": "Edit trip",
    "de": "Fahrt bearbeiten"
  },
  "Rit verwijderen": {
    "en": "Delete trip",
    "de": "Fahrt löschen"
  },
  "Rit verwijderen? Deze actie kan met Ongedaan maken worden hersteld.": {
    "en": "Delete trip? This action can be reversed with Undo.",
    "de": "Fahrt löschen? Diese Aktion lässt sich mit Rückgängig wiederherstellen."
  },
  "Ritlijst, projectkoppeling en overlapcontrole": {
    "en": "Trip list, project links and overlap checks",
    "de": "Fahrtenliste, Projektverknüpfungen und Überschneidungsprüfung"
  },
  "Ritstatus": {
    "en": "Trip status",
    "de": "Fahrtstatus"
  },
  "Ritten, voertuigen en chauffeurs": {
    "en": "Trips, vehicles and drivers",
    "de": "Fahrten, Fahrzeuge und Fahrer"
  },
  "Rol verwijderen?": {
    "en": "Delete role?",
    "de": "Rolle löschen?"
  },
  "Rol": {
    "en": "Role",
    "de": "Rolle"
  },
  "Rol-ID": {
    "en": "Role ID",
    "de": "Rollen-ID"
  },
  "Rol:": {
    "en": "Role:",
    "de": "Rolle:"
  },
  "Rolbeschrijving toevoegen": {
    "en": "Add role description",
    "de": "Rollenbeschreibung hinzufügen"
  },
  "Rolbeschrijvingen en werkafspraken": {
    "en": "Role descriptions and working agreements",
    "de": "Rollenbeschreibungen und Arbeitsvereinbarungen"
  },
  "Rolbeschrijvingen meenemen": {
    "en": "Include role descriptions",
    "de": "Rollenbeschreibungen einschließen"
  },
  "Role": {
    "en": "Role",
    "de": "Rolle"
  },
  "Rollen & Rechten": {
    "en": "Roles & Permissions",
    "de": "Rollen und Berechtigungen"
  },
  "Rollen & rechten": {
    "en": "Roles & permissions",
    "de": "Rollen und Berechtigungen"
  },
  "Rollen": {
    "en": "Roles",
    "de": "Rollen"
  },
  "Rolnaam opgeslagen": {
    "en": "Role name saved",
    "de": "Rollenname gespeichert"
  },
  "Rolnaam {0}": {
    "en": "Role name {0}",
    "de": "Rollenname {0}"
  },
  "Rolnaam": {
    "en": "Role name",
    "de": "Rollenname"
  },
  "Rood": {
    "en": "Red",
    "de": "Rot"
  },
  "Roze": {
    "en": "Pink",
    "de": "Rosa"
  },
  "Roze: niet-werkdag": {
    "en": "Pink: non-working day",
    "de": "Rosa: arbeitsfreier Tag"
  },
  "Ruim · 125%": {
    "en": "Spacious · 125%",
    "de": "Großzügig · 125 %"
  },
  "Ruim": {
    "en": "Spacious",
    "de": "Großzügig"
  },
  "SSOT-koppeling: Projecturen per afdeling → Gantt-taakplanning → Capaciteit.": {
    "en": "Shared source link: Project hours per department → Gantt task planning → Capacity.",
    "de": "Verknüpfung der gemeinsamen Datenquelle: Projektstunden je Abteilung → Gantt-Aufgabenplanung → Kapazität."
  },
  "SVG is uitgeschakeld voor veilige opslag. Gebruik PNG of JPG.": {
    "en": "SVG is disabled for secure storage. Use PNG or JPG.",
    "de": "SVG ist für die sichere Speicherung deaktiviert. Verwenden Sie PNG oder JPG."
  },
  "Samenvatting en projectregels": {
    "en": "Summary and project rows",
    "de": "Zusammenfassung und Projektzeilen"
  },
  "Samenvatting gebaseerd op huidige state": {
    "en": "Summary based on current state",
    "de": "Zusammenfassung auf Basis des aktuellen Datenstands"
  },
  "Samenvatting per afdeling": {
    "en": "Summary per department",
    "de": "Zusammenfassung je Abteilung"
  },
  "Samenvatting per datumkolom: beschikbare afdelingsuren, benodigde uren en verschil. Vaste projectkolommen: projectbudget en totaal geplande uren over de hele planning.": {
    "en": "Summary per date column: available department hours, required hours and difference. Fixed project columns: project budget and total planned hours across the entire plan.",
    "de": "Zusammenfassung je Datumsspalte: verfügbare Abteilungsstunden, benötigte Stunden und Differenz. Feste Projektspalten: Projektbudget und insgesamt geplante Stunden der gesamten Planung."
  },
  "Scenario A": {
    "en": "Scenario A",
    "de": "Szenario A"
  },
  "Scenario B": {
    "en": "Scenario B",
    "de": "Szenario B"
  },
  "Scenario: Live": {
    "en": "Scenario: Live",
    "de": "Szenario: Aktuell"
  },
  "Scheidingslijn slepen · Muiswiel: verticaal · Shift + wiel: tijd · Ctrl/Cmd + klik: selectie": {
    "en": "Drag divider · Mouse wheel: vertical · Shift + wheel: time · Ctrl/Cmd + click: selection",
    "de": "Trennlinie ziehen · Mausrad: vertikal · Umschalt + Rad: Zeit · Strg/Cmd + Klick: Auswahl"
  },
  "Scope": {
    "en": "Scope",
    "de": "Bereich"
  },
  "Selecteer de projecten en controleer de wijziging": {
    "en": "Select the projects and review the change",
    "de": "Wählen Sie die Projekte aus und prüfen Sie die Änderung"
  },
  "Selecteer een .xlsx bestand.": {
    "en": "Select an .xlsx file.",
    "de": "Wählen Sie eine .xlsx-Datei aus."
  },
  "Selecteer een geldig .xlsx-bestand.": {
    "en": "Select a valid .xlsx file.",
    "de": "Wählen Sie eine gültige .xlsx-Datei aus."
  },
  "Selecteer een taak of balk om details te zien.": {
    "en": "Select a task or bar to see details.",
    "de": "Wählen Sie eine Aufgabe oder einen Balken, um Details zu sehen."
  },
  "Selecteer eerst een of meer taken of fases": {
    "en": "Select one or more tasks or phases first",
    "de": "Wählen Sie zuerst eine oder mehrere Aufgaben oder Phasen aus"
  },
  "Selecteer eerst een of meer taken/fases": {
    "en": "Select one or more tasks/phases first",
    "de": "Wählen Sie zuerst eine oder mehrere Aufgaben/Phasen aus"
  },
  "Selecteer eerst projecten of kies de standaardtemplate.": {
    "en": "Select projects first or choose the default template.",
    "de": "Wählen Sie zuerst Projekte oder die Standardvorlage aus."
  },
  "Selecteer eerst regels om te exporteren.": {
    "en": "Select rows to export first.",
    "de": "Wählen Sie zuerst Zeilen zum Exportieren aus."
  },
  "Selecteer eerst één of meer zichtbare rijen.": {
    "en": "Select one or more visible rows first.",
    "de": "Wählen Sie zuerst eine oder mehrere sichtbare Zeilen aus."
  },
  "Selecteer {0}": {
    "en": "Select {0}",
    "de": "{0} auswählen"
  },
  "Selectie exporteren": {
    "en": "Export selection",
    "de": "Auswahl exportieren"
  },
  "Selectie gekopieerd": {
    "en": "Selection copied",
    "de": "Auswahl kopiert"
  },
  "Selectie gewist": {
    "en": "Selection cleared",
    "de": "Auswahl aufgehoben"
  },
  "Selectie inspringen": {
    "en": "Indent selection",
    "de": "Auswahl einrücken"
  },
  "Selectie kopiëren": {
    "en": "Copy selection",
    "de": "Auswahl kopieren"
  },
  "Selectie omhoog": {
    "en": "Move selection up",
    "de": "Auswahl nach oben"
  },
  "Selectie omlaag": {
    "en": "Move selection down",
    "de": "Auswahl nach unten"
  },
  "Selectie uitspringen": {
    "en": "Outdent selection",
    "de": "Auswahl ausrücken"
  },
  "Selectie verwijderd": {
    "en": "Selection deleted",
    "de": "Auswahl gelöscht"
  },
  "Selectie verwijderen": {
    "en": "Delete selection",
    "de": "Auswahl löschen"
  },
  "Selectie wissen": {
    "en": "Clear selection",
    "de": "Auswahl aufheben"
  },
  "Selectie": {
    "en": "Selection",
    "de": "Auswahl"
  },
  "Self-test / Preflight": {
    "en": "Self-test / Preflight",
    "de": "Selbsttest / Vorabprüfung"
  },
  "September": {
    "en": "September",
    "de": "September"
  },
  "Serverversie laden": {
    "en": "Load server version",
    "de": "Serverversion laden"
  },
  "Sessies actief": {
    "en": "Active sessions",
    "de": "Aktive Sitzungen"
  },
  "Sla de huidige live planning op als vaste snapshot. Deze revisie verandert daarna niet meer mee met de live planning.": {
    "en": "Save the current live plan as a fixed snapshot. This revision will no longer change with the live plan.",
    "de": "Speichern Sie die aktuelle Planung als feste Momentaufnahme. Diese Revision verändert sich anschließend nicht mehr mit der aktuellen Planung."
  },
  "Sla de openstaande wijzigingen eerst op voordat je een herstelpunt vergelijkt.": {
    "en": "Save outstanding changes before comparing a restore point.",
    "de": "Speichern Sie offene Änderungen, bevor Sie einen Wiederherstellungspunkt vergleichen."
  },
  "Sleep kolom": {
    "en": "Drag column",
    "de": "Spalte ziehen"
  },
  "Sleutel": {
    "en": "Key",
    "de": "Schlüssel"
  },
  "Sluiten ×": {
    "en": "Close ×",
    "de": "Schließen ×"
  },
  "Sluiten": {
    "en": "Close",
    "de": "Schließen"
  },
  "Snelle keuze": {
    "en": "Quick choice",
    "de": "Schnellauswahl"
  },
  "Staand": {
    "en": "Portrait",
    "de": "Hochformat"
  },
  "Stamgegevens beheren.": {
    "en": "Manage master data.",
    "de": "Stammdaten verwalten."
  },
  "Standaard (%)": {
    "en": "Default (%)",
    "de": "Standard (%)"
  },
  "Standaard fasen/taken, templates.": {
    "en": "Default phases/tasks, templates.",
    "de": "Standardphasen/-aufgaben und Vorlagen."
  },
  "Standaard herstellen": {
    "en": "Restore defaults",
    "de": "Standard wiederherstellen"
  },
  "Standaard projectstatussen": {
    "en": "Default project statuses",
    "de": "Standardprojektstatus"
  },
  "Standaard taken": {
    "en": "Default tasks",
    "de": "Standardaufgaben"
  },
  "Standaard werkweek": {
    "en": "Default working week",
    "de": "Standardarbeitswoche"
  },
  "Standaard": {
    "en": "Default",
    "de": "Standard"
  },
  "Standaardinstellingen": {
    "en": "Default settings",
    "de": "Standardeinstellungen"
  },
  "Standaardoverzicht · 29 weken": {
    "en": "Standard view · 29 weeks",
    "de": "Standardübersicht · 29 Wochen"
  },
  "Standaardweergave planning": {
    "en": "Default planning view",
    "de": "Standardansicht der Planung"
  },
  "Start / eind": {
    "en": "Start / end",
    "de": "Beginn / Ende"
  },
  "Start en einde gelden op dezelfde datum. Overlap wordt gecontroleerd voor hetzelfde voertuig of dezelfde chauffeur.": {
    "en": "Start and end are on the same date. Overlaps are checked for the same vehicle or driver.",
    "de": "Beginn und Ende liegen am selben Datum. Überschneidungen werden für dasselbe Fahrzeug oder denselben Fahrer geprüft."
  },
  "Start": {
    "en": "Start",
    "de": "Beginn"
  },
  "Start: {0} · Status: {1}": {
    "en": "Start: {0} · Status: {1}",
    "de": "Beginn: {0} · Status: {1}"
  },
  "Startdatum bijgewerkt": {
    "en": "Start date updated",
    "de": "Startdatum aktualisiert"
  },
  "Startdatum regel {0}": {
    "en": "Start date row {0}",
    "de": "Startdatum Zeile {0}"
  },
  "Startdatum": {
    "en": "Start date",
    "de": "Startdatum"
  },
  "State JSON / SQL": {
    "en": "State JSON / SQL",
    "de": "Datenstand JSON / SQL"
  },
  "State JSON of SQL-importtekst": {
    "en": "State JSON or SQL import text",
    "de": "Datenstand als JSON oder SQL-Importtext"
  },
  "State is gewijzigd door een andere gebruiker.": {
    "en": "State was changed by another user.",
    "de": "Der Datenstand wurde von einem anderen Benutzer geändert."
  },
  "Status & voortgang": {
    "en": "Status & progress",
    "de": "Status und Fortschritt"
  },
  "Status en bron": {
    "en": "Status and source",
    "de": "Status und Quelle"
  },
  "Status uit Gantt": {
    "en": "Status from Gantt",
    "de": "Status aus Gantt"
  },
  "Status voor bulkbewerking": {
    "en": "Status for bulk editing",
    "de": "Status für Sammelbearbeitung"
  },
  "Status {0}": {
    "en": "Status {0}",
    "de": "Status {0}"
  },
  "Status ▾": {
    "en": "Status ▾",
    "de": "Status ▾"
  },
  "Status, benodigde en ingeplande uren per project.": {
    "en": "Status, required and scheduled hours per project.",
    "de": "Status sowie benötigte und geplante Stunden je Projekt."
  },
  "Status": {
    "en": "Status",
    "de": "Status"
  },
  "Status...": {
    "en": "Status...",
    "de": "Status..."
  },
  "Statussen": {
    "en": "Statuses",
    "de": "Statuswerte"
  },
  "Stel afdelingen en beschikbaarheid in bij Instellingen.": {
    "en": "Set up departments and availability in Settings.",
    "de": "Richten Sie Abteilungen und Verfügbarkeit unter Einstellungen ein."
  },
  "Straat": {
    "en": "Street",
    "de": "Straße"
  },
  "Subtaak toevoegen is hier niet mogelijk.": {
    "en": "Adding a subtask is not possible here.",
    "de": "Hier kann keine Unteraufgabe hinzugefügt werden."
  },
  "Subtaak toevoegen": {
    "en": "Add subtask",
    "de": "Unteraufgabe hinzufügen"
  },
  "Suggestie": {
    "en": "Suggestion",
    "de": "Vorschlag"
  },
  "Supportsessie beëindigen": {
    "en": "End support session",
    "de": "Support-Sitzung beenden"
  },
  "Taak / fase": {
    "en": "Task / phase",
    "de": "Aufgabe / Phase"
  },
  "Taak aangepast. Uren opnieuw verdeeld over werkbare dagen. Capaciteit bijgewerkt.": {
    "en": "Task updated. Hours redistributed across working days. Capacity updated.",
    "de": "Aufgabe angepasst. Stunden auf Arbeitstage neu verteilt. Kapazität aktualisiert."
  },
  "Taak bewerken": {
    "en": "Edit task",
    "de": "Aufgabe bearbeiten"
  },
  "Taak dupliceren": {
    "en": "Duplicate task",
    "de": "Aufgabe duplizieren"
  },
  "Taak en toewijzing": {
    "en": "Task and assignment",
    "de": "Aufgabe und Zuordnung"
  },
  "Taak geblokkeerd/aandacht": {
    "en": "Task blocked / needs attention",
    "de": "Aufgabe blockiert / beachten"
  },
  "Taak openen": {
    "en": "Open task",
    "de": "Aufgabe öffnen"
  },
  "Taak toevoegen binnen fase": {
    "en": "Add task within phase",
    "de": "Aufgabe innerhalb der Phase hinzufügen"
  },
  "Taak toevoegen onder deze regel": {
    "en": "Add task below this row",
    "de": "Aufgabe unter dieser Zeile hinzufügen"
  },
  "Taak toevoegen": {
    "en": "Add task",
    "de": "Aufgabe hinzufügen"
  },
  "Taak verlopen": {
    "en": "Task overdue",
    "de": "Aufgabe überfällig"
  },
  "Taak verplaatst. Capaciteit opnieuw berekend. Opslaan wordt verwerkt.": {
    "en": "Task moved. Capacity recalculated. Saving is in progress.",
    "de": "Aufgabe verschoben. Kapazität neu berechnet. Speicherung wird verarbeitet."
  },
  "Taak verwijderen": {
    "en": "Delete task",
    "de": "Aufgabe löschen"
  },
  "Taak zonder afdeling": {
    "en": "Task without department",
    "de": "Aufgabe ohne Abteilung"
  },
  "Taak zonder resource": {
    "en": "Task without resource",
    "de": "Aufgabe ohne Ressource"
  },
  "Taak {0} vergrendelen": {
    "en": "Lock task {0}",
    "de": "Aufgabe {0} sperren"
  },
  "Taak": {
    "en": "Task",
    "de": "Aufgabe"
  },
  "Taakbalk-teksten bijgewerkt": {
    "en": "Task bar texts updated",
    "de": "Aufgabenbalkentexte aktualisiert"
  },
  "Taakbereik uitbreiden naar {0}": {
    "en": "Extend task range to {0}",
    "de": "Aufgabenzeitraum bis {0} erweitern"
  },
  "Taakblokken delen hun planning met Afdelingsplanning en Capaciteit. Vrije weeknotities blijven apart.": {
    "en": "Task blocks share their planning with Department planning and Capacity. Free weekly notes remain separate.",
    "de": "Aufgabenblöcke teilen ihre Planung mit Abteilungsplanung und Kapazität. Freie Wochennotizen bleiben getrennt."
  },
  "Taakdetail": {
    "en": "Task detail",
    "de": "Aufgabendetail"
  },
  "Taakdetails / WHY": {
    "en": "Task details / reason",
    "de": "Aufgabendetails / Begründung"
  },
  "Taakindeling aangepast": {
    "en": "Task structure updated",
    "de": "Aufgabenstruktur angepasst"
  },
  "Taakindeling is nog niet geladen. Vernieuw de pagina.": {
    "en": "Task structure is not loaded yet. Refresh the page.",
    "de": "Aufgabenstruktur noch nicht geladen. Aktualisieren Sie die Seite."
  },
  "Taakindeling kon niet worden aangepast.": {
    "en": "Task structure could not be updated.",
    "de": "Aufgabenstruktur konnte nicht angepasst werden."
  },
  "Taakkleur kiezen": {
    "en": "Choose task colour",
    "de": "Aufgabenfarbe wählen"
  },
  "Taaknaam regel {0}": {
    "en": "Task name row {0}",
    "de": "Aufgabenname Zeile {0}"
  },
  "Taaknaam {0}": {
    "en": "Task name {0}",
    "de": "Aufgabenname {0}"
  },
  "Taaknaam": {
    "en": "Task name",
    "de": "Aufgabenname"
  },
  "Taakomschrijving": {
    "en": "Task description",
    "de": "Aufgabenbeschreibung"
  },
  "Taakstatus voor {0}": {
    "en": "Task status for {0}",
    "de": "Aufgabenstatus für {0}"
  },
  "Taakuren uit Gantt en Afdelingsplanning per project, gelijk aan Capaciteit.": {
    "en": "Task hours from Gantt and Department planning per project, matching Capacity.",
    "de": "Aufgabenstunden aus Gantt und Abteilungsplanung je Projekt, entsprechend Kapazität."
  },
  "Taakuren uit Gantt en Afdelingsplanning, gelijk aan Capaciteit": {
    "en": "Task hours from Gantt and Department planning, matching Capacity",
    "de": "Aufgabenstunden aus Gantt und Abteilungsplanung, entsprechend Kapazität"
  },
  "Taakvoortgang, gezondheid en terugkoppeling uit dezelfde planning": {
    "en": "Task progress, health and feedback from the same planning data",
    "de": "Aufgabenfortschritt, Zustand und Rückmeldungen aus denselben Planungsdaten"
  },
  "Taal, tijdzone, datumformat.": {
    "en": "Language, time zone, date format.",
    "de": "Sprache, Zeitzone, Datumsformat."
  },
  "Taal, tijdzone, thema.": {
    "en": "Language, time zone, theme.",
    "de": "Sprache, Zeitzone, Design."
  },
  "Taal": {
    "en": "Language",
    "de": "Sprache"
  },
  "Taal- en datumvoorkeuren; de planning houdt haar bestaande datums": {
    "en": "Language and date preferences; existing planning dates are retained",
    "de": "Sprach- und Datumspräferenzen; vorhandene Planungsdaten bleiben erhalten"
  },
  "Tabel": {
    "en": "Table",
    "de": "Tabelle"
  },
  "Tabelkolommen (16 velden)": {
    "en": "Table columns (16 fields)",
    "de": "Tabellenspalten (16 Felder)"
  },
  "Tabellen": {
    "en": "Tables",
    "de": "Tabellen"
  },
  "Taken & fasen": {
    "en": "Tasks & phases",
    "de": "Aufgaben und Phasen"
  },
  "Taken ingesprongen": {
    "en": "Tasks indented",
    "de": "Aufgaben eingerückt"
  },
  "Taken omhoog verplaatst": {
    "en": "Tasks moved up",
    "de": "Aufgaben nach oben verschoben"
  },
  "Taken omlaag verplaatst": {
    "en": "Tasks moved down",
    "de": "Aufgaben nach unten verschoben"
  },
  "Taken uitgesprongen": {
    "en": "Tasks outdented",
    "de": "Aufgaben ausgerückt"
  },
  "Taken, fasen, afhankelijkheden en voortgang": {
    "en": "Tasks, phases, dependencies and progress",
    "de": "Aufgaben, Phasen, Abhängigkeiten und Fortschritt"
  },
  "Taken": {
    "en": "Tasks",
    "de": "Aufgaben"
  },
  "Te laat": {
    "en": "Late",
    "de": "Verspätet"
  },
  "Teams en afdelingen.": {
    "en": "Teams and departments.",
    "de": "Teams und Abteilungen."
  },
  "Teams": {
    "en": "Teams",
    "de": "Teams"
  },
  "Technische controles voor release en beheer.": {
    "en": "Technical checks for release and administration.",
    "de": "Technische Prüfungen für Veröffentlichung und Verwaltung."
  },
  "Tekort personeelscapaciteit": {
    "en": "Staff capacity shortage",
    "de": "Personalkapazitätsmangel"
  },
  "Tekst balken": {
    "en": "Bar text",
    "de": "Balkentext"
  },
  "Tekst voor / in / achter taakbalk": {
    "en": "Text before / inside / after task bar",
    "de": "Text vor / im / nach dem Aufgabenbalken"
  },
  "Tekst vóór / in / achter balk": {
    "en": "Text before / inside / after bar",
    "de": "Text vor / im / nach dem Balken"
  },
  "Telefoon": {
    "en": "Telephone",
    "de": "Telefon"
  },
  "Template Projecten": {
    "en": "Projects template",
    "de": "Projektvorlage"
  },
  "Template Resources": {
    "en": "Resources template",
    "de": "Ressourcenvorlage"
  },
  "Template Toewijzingen": {
    "en": "Assignments template",
    "de": "Zuordnungsvorlage"
  },
  "Template gedownload": {
    "en": "Template downloaded",
    "de": "Vorlage heruntergeladen"
  },
  "Template naam": {
    "en": "Template name",
    "de": "Vorlagenname"
  },
  "Template toepassen": {
    "en": "Apply template",
    "de": "Vorlage anwenden"
  },
  "Template verwijderen?": {
    "en": "Delete template?",
    "de": "Vorlage löschen?"
  },
  "Template": {
    "en": "Template",
    "de": "Vorlage"
  },
  "Template: Standaard": {
    "en": "Template: Default",
    "de": "Vorlage: Standard"
  },
  "Template: {0}": {
    "en": "Template: {0}",
    "de": "Vorlage: {0}"
  },
  "Template:": {
    "en": "Template:",
    "de": "Vorlage:"
  },
  "Templatenaam": {
    "en": "Template name",
    "de": "Vorlagenname"
  },
  "Templates – Taken & Fasen": {
    "en": "Templates – Tasks & Phases",
    "de": "Vorlagen – Aufgaben und Phasen"
  },
  "Templates": {
    "en": "Templates",
    "de": "Vorlagen"
  },
  "Ter controle": {
    "en": "For review",
    "de": "Zur Prüfung"
  },
  "Terug naar gedeelde planning": {
    "en": "Back to shared planning",
    "de": "Zurück zur gemeinsamen Planung"
  },
  "Terug naar live planning": {
    "en": "Back to live planning",
    "de": "Zurück zur aktuellen Planung"
  },
  "Terug naar live": {
    "en": "Back to live",
    "de": "Zurück zur aktuellen Ansicht"
  },
  "Terug naar open": {
    "en": "Reopen",
    "de": "Erneut öffnen"
  },
  "Terugkeren is niet gelukt.": {
    "en": "Returning failed.",
    "de": "Rückkehr fehlgeschlagen."
  },
  "Terugkoppeling / WHY": {
    "en": "Feedback / reason",
    "de": "Rückmeldung / Begründung"
  },
  "Terugkoppeling ouder dan 7 dagen": {
    "en": "Feedback older than 7 days",
    "de": "Rückmeldung älter als 7 Tage"
  },
  "Terugkoppeling {0}": {
    "en": "Feedback {0}",
    "de": "Rückmeldung {0}"
  },
  "Terugkoppeling": {
    "en": "Feedback",
    "de": "Rückmeldung"
  },
  "Testgegevens lokaal laden": {
    "en": "Load test data locally",
    "de": "Testdaten lokal laden"
  },
  "Thema, dichtheid en raster voor het programma": {
    "en": "Theme, density and grid for the application",
    "de": "Design, Dichte und Raster für die Anwendung"
  },
  "Thema, dichtheid, raster.": {
    "en": "Theme, density, grid.",
    "de": "Design, Dichte, Raster."
  },
  "Thema": {
    "en": "Theme",
    "de": "Design"
  },
  "Tijd nog te bepalen": {
    "en": "Time to be determined",
    "de": "Uhrzeit noch festzulegen"
  },
  "Tijd te bepalen": {
    "en": "Time to be determined",
    "de": "Uhrzeit festzulegen"
  },
  "Tijd": {
    "en": "Time",
    "de": "Zeit"
  },
  "Tijdens bewaren zijn nieuwe wijzigingen ingevoerd. Probeer opnieuw wanneer u klaar bent met invoeren.": {
    "en": "New changes were entered while saving. Try again when you have finished editing.",
    "de": "Während des Speicherns wurden neue Änderungen eingegeben. Versuchen Sie es erneut, wenn Sie die Eingabe abgeschlossen haben."
  },
  "Tijdlijn": {
    "en": "Timeline",
    "de": "Zeitachse"
  },
  "Tijdschaal onderzijde": {
    "en": "Bottom time scale",
    "de": "Untere Zeitskala"
  },
  "Tijdschaal": {
    "en": "Time scale",
    "de": "Zeitskala"
  },
  "Tijdzone": {
    "en": "Time zone",
    "de": "Zeitzone"
  },
  "Tip: dubbelklik om te editten • Sleep kolomheaders om te ordenen": {
    "en": "Tip: double-click to edit • Drag column headers to reorder",
    "de": "Tipp: Doppelklicken zum Bearbeiten • Spaltenüberschriften zum Umsortieren ziehen"
  },
  "Tip: dubbelklik op een cel om een blok toe te voegen.": {
    "en": "Tip: double-click a cell to add a block.",
    "de": "Tipp: Doppelklicken Sie auf eine Zelle, um einen Block hinzuzufügen."
  },
  "Tip: sleep via ☰ om volgorde te wijzigen.": {
    "en": "Tip: drag using ☰ to change the order.",
    "de": "Tipp: Mit ☰ ziehen, um die Reihenfolge zu ändern."
  },
  "Titel": {
    "en": "Title",
    "de": "Titel"
  },
  "Toch plannen?": {
    "en": "Schedule anyway?",
    "de": "Trotzdem planen?"
  },
  "Toch verplaatsen?": {
    "en": "Move anyway?",
    "de": "Trotzdem verschieben?"
  },
  "Toegang voor klanten per module.": {
    "en": "Customer access per module.",
    "de": "Kundenzugriff je Modul."
  },
  "Toegang": {
    "en": "Access",
    "de": "Zugriff"
  },
  "Toegewezen afdelingen": {
    "en": "Assigned departments",
    "de": "Zugewiesene Abteilungen"
  },
  "Toepassen op projecten": {
    "en": "Apply to projects",
    "de": "Auf Projekte anwenden"
  },
  "Toepassen": {
    "en": "Apply",
    "de": "Anwenden"
  },
  "Toevoegen": {
    "en": "Add",
    "de": "Hinzufügen"
  },
  "Toewijzingen": {
    "en": "Assignments",
    "de": "Zuordnungen"
  },
  "Token intrekken": {
    "en": "Revoke token",
    "de": "Token widerrufen"
  },
  "Tot en met": {
    "en": "Through",
    "de": "Bis einschließlich"
  },
  "Totaal benodigd: 0 uur": {
    "en": "Total required: 0 hours",
    "de": "Insgesamt benötigt: 0 Stunden"
  },
  "Totaal benodigd:": {
    "en": "Total required:",
    "de": "Insgesamt benötigt:"
  },
  "Totaal gekozen periode": {
    "en": "Total selected period",
    "de": "Summe gewählter Zeitraum"
  },
  "Totaal gereed": {
    "en": "Total completed",
    "de": "Insgesamt abgeschlossen"
  },
  "Totaal": {
    "en": "Total",
    "de": "Gesamt"
  },
  "Totaal/week (u)": {
    "en": "Total/week (h)",
    "de": "Gesamt/Woche (Std.)"
  },
  "Totaal/week": {
    "en": "Total/week",
    "de": "Gesamt/Woche"
  },
  "Totaaluren": {
    "en": "Total hours",
    "de": "Gesamtstunden"
  },
  "Transportdatum filteren": {
    "en": "Filter transport date",
    "de": "Transportdatum filtern"
  },
  "Transportplanning en logistieke voorbereiding.": {
    "en": "Transport planning and logistics preparation.",
    "de": "Transportplanung und Logistikvorbereitung."
  },
  "Transportplanning": {
    "en": "Transport planning",
    "de": "Transportplanung"
  },
  "Turquoise": {
    "en": "Turquoise",
    "de": "Türkis"
  },
  "Typ ter bevestiging:": {
    "en": "Type to confirm:",
    "de": "Zur Bestätigung eingeben:"
  },
  "Type": {
    "en": "Type",
    "de": "Typ"
  },
  "U kunt deze actie later herstellen.": {
    "en": "You can undo this action later.",
    "de": "Sie können diese Aktion später rückgängig machen."
  },
  "U kunt deze planning alleen bekijken.": {
    "en": "You can only view this planning.",
    "de": "Sie können diese Planung nur ansehen."
  },
  "U kunt onderstaande berichttekst kopiëren. Een beheerder beheert de daadwerkelijke toegang via Accounts en afdelingstoegang.": {
    "en": "You can copy the message below. An administrator manages actual access via Accounts and department access.",
    "de": "Sie können den folgenden Nachrichtentext kopieren. Ein Administrator verwaltet den tatsächlichen Zugriff über Konten und Abteilungszugriff."
  },
  "U werkt met lokale testgegevens in dit browservenster. Wijzigingen worden niet naar de gedeelde planning verstuurd.": {
    "en": "You are working with local test data in this browser window. Changes are not sent to the shared planning.",
    "de": "Sie arbeiten in diesem Browserfenster mit lokalen Testdaten. Änderungen werden nicht an die gemeinsame Planung gesendet."
  },
  "Uitklappen": {
    "en": "Expand",
    "de": "Ausklappen"
  },
  "Uitloggen": {
    "en": "Sign out",
    "de": "Abmelden"
  },
  "Uitnodigen": {
    "en": "Invite",
    "de": "Einladen"
  },
  "Uitnodiging registreren": {
    "en": "Register invitation",
    "de": "Einladung erfassen"
  },
  "Uitnodigingen / toegang klanten.": {
    "en": "Customer invitations / access.",
    "de": "Kundeneinladungen / -zugriff."
  },
  "Uitnodigingen": {
    "en": "Invitations",
    "de": "Einladungen"
  },
  "Uitnodigingsnotitie maken": {
    "en": "Create invitation note",
    "de": "Einladungsnotiz erstellen"
  },
  "Uitnodigingsnotities en eerdere registraties": {
    "en": "Invitation notes and previous records",
    "de": "Einladungsnotizen und frühere Einträge"
  },
  "Uitvoer": {
    "en": "Output",
    "de": "Ausgabe"
  },
  "Undo": {
    "en": "Undo",
    "de": "Rückgängig"
  },
  "Unlock": {
    "en": "Unlock",
    "de": "Entsperren"
  },
  "Uren benodigd": {
    "en": "Required hours",
    "de": "Benötigte Stunden"
  },
  "Uren bijgewerkt. Opslag wordt automatisch bevestigd.": {
    "en": "Hours updated. Storage will be confirmed automatically.",
    "de": "Stunden aktualisiert. Die Speicherung wird automatisch bestätigt."
  },
  "Uren ingepland per project in geselecteerde week.": {
    "en": "Scheduled hours per project in the selected week.",
    "de": "Geplante Stunden je Projekt in der gewählten Woche."
  },
  "Uren ingepland per project over alle weken.": {
    "en": "Scheduled hours per project across all weeks.",
    "de": "Geplante Stunden je Projekt über alle Wochen."
  },
  "Uren ingepland": {
    "en": "Scheduled hours",
    "de": "Geplante Stunden"
  },
  "Uren konden niet worden bijgewerkt.": {
    "en": "Hours could not be updated.",
    "de": "Stunden konnten nicht aktualisiert werden."
  },
  "Uren moet een getal van 0 tot en met 24 zijn.": {
    "en": "Hours must be a number from 0 to 24.",
    "de": "Stunden müssen eine Zahl zwischen 0 und 24 sein."
  },
  "Uren per afdeling": {
    "en": "Hours per department",
    "de": "Stunden je Abteilung"
  },
  "Uren per resource in geselecteerde week.": {
    "en": "Hours per resource in the selected week.",
    "de": "Stunden je Ressource in der gewählten Woche."
  },
  "Uren regel {0}": {
    "en": "Hours row {0}",
    "de": "Stunden Zeile {0}"
  },
  "Uren {0} op {1}": {
    "en": "Hours {0} on {1}",
    "de": "Stunden {0} am {1}"
  },
  "Uren": {
    "en": "Hours",
    "de": "Stunden"
  },
  "Uren/dag": {
    "en": "Hours/day",
    "de": "Stunden/Tag"
  },
  "UrenPerDag moet een getal van 0 tot en met 24 zijn.": {
    "en": "UrenPerDag must be a number from 0 to 24.",
    "de": "UrenPerDag muss eine Zahl zwischen 0 und 24 sein."
  },
  "Urenbron wijzigen verdeelt de taakuren opnieuw en vervangt dagcorrecties.": {
    "en": "Changing the hours source redistributes task hours and replaces daily corrections.",
    "de": "Das Ändern der Stundenquelle verteilt die Aufgabenstunden neu und ersetzt Tageskorrekturen."
  },
  "Urenbron": {
    "en": "Hours source",
    "de": "Stundenquelle"
  },
  "Urenbron...": {
    "en": "Hours source...",
    "de": "Stundenquelle..."
  },
  "Urenmodus voor bulkbewerking": {
    "en": "Hours mode for bulk editing",
    "de": "Stundenmodus für Sammelbearbeitung"
  },
  "User": {
    "en": "User",
    "de": "Benutzer"
  },
  "Uurtype": {
    "en": "Hours type",
    "de": "Stundenart"
  },
  "Uurtypen, targets, overuren.": {
    "en": "Hours types, targets, overtime.",
    "de": "Stundenarten, Ziele, Überstunden."
  },
  "Uw aanmelding is verlopen. Uw lokale wijzigingen blijven behouden. Meld opnieuw aan om te synchroniseren.": {
    "en": "Your session has expired. Your local changes are preserved. Sign in again to synchronise.",
    "de": "Ihre Anmeldung ist abgelaufen. Ihre lokalen Änderungen bleiben erhalten. Melden Sie sich erneut an, um zu synchronisieren."
  },
  "Uw account is nog niet aan een medewerker gekoppeld.": {
    "en": "Your account is not linked to an employee yet.",
    "de": "Ihr Konto ist noch keinem Mitarbeiter zugeordnet."
  },
  "Uw dag- en weekplanning": {
    "en": "Your daily and weekly planning",
    "de": "Ihre Tages- und Wochenplanung"
  },
  "Uw eigen dag- en weekplanning": {
    "en": "Your own daily and weekly planning",
    "de": "Ihre eigene Tages- und Wochenplanung"
  },
  "Uw rol heeft alleen leesrechten.": {
    "en": "Your role has read-only permissions.",
    "de": "Ihre Rolle hat nur Leserechte."
  },
  "Uw wijziging wordt opgeslagen. Bij een tijdelijke onderbreking probeert de planning dit automatisch opnieuw.": {
    "en": "Your change is being saved. During a temporary interruption, the planning automatically tries again.",
    "de": "Ihre Änderung wird gespeichert. Bei einer vorübergehenden Unterbrechung versucht die Planung dies automatisch erneut."
  },
  "Uw wijzigingen worden vergeleken met de actuele planning.": {
    "en": "Your changes are being compared with the current planning.",
    "de": "Ihre Änderungen werden mit der aktuellen Planung verglichen."
  },
  "Validatie": {
    "en": "Validation",
    "de": "Validierung"
  },
  "Van": {
    "en": "From",
    "de": "Von"
  },
  "Vanaf": {
    "en": "From",
    "de": "Ab"
  },
  "Vandaag tonen": {
    "en": "Show today",
    "de": "Heute anzeigen"
  },
  "Vandaag · {0}": {
    "en": "Today · {0}",
    "de": "Heute · {0}"
  },
  "Vandaag": {
    "en": "Today",
    "de": "Heute"
  },
  "Vaste datumregels. Expliciete uitzonderingen in de bedrijfskalender gaan voor deze tabel.": {
    "en": "Fixed date rules. Explicit exceptions in the company calendar take precedence over this table.",
    "de": "Feste Datumsregeln. Ausdrückliche Ausnahmen im Betriebskalender haben Vorrang vor dieser Tabelle."
  },
  "Vaste kolommen vergelijken het projectbudget met alle geplande uren. Datumkolommen tonen de benodigde uren in de gekozen periode.": {
    "en": "Fixed columns compare the project budget with all scheduled hours. Date columns show required hours in the selected period.",
    "de": "Feste Spalten vergleichen das Projektbudget mit allen geplanten Stunden. Datumsspalten zeigen die benötigten Stunden im gewählten Zeitraum."
  },
  "Vaste kolommen · uren": {
    "en": "Fixed columns · hours",
    "de": "Feste Spalten · Stunden"
  },
  "Vaste regelhoogte van 8 mm. Alleen bij ruimtegebrek verkleinen om op één pagina te passen. Groter papier geeft meer ruimte.": {
    "en": "Fixed row height of 8 mm. Only shrink to fit one page when space is limited. Larger paper provides more room.",
    "de": "Feste Zeilenhöhe von 8 mm. Nur bei Platzmangel zum Einpassen auf eine Seite verkleinern. Größeres Papier bietet mehr Platz."
  },
  "Veld": {
    "en": "Field",
    "de": "Feld"
  },
  "Venster sluiten": {
    "en": "Close window",
    "de": "Fenster schließen"
  },
  "Verbinding controleren": {
    "en": "Check connection",
    "de": "Verbindung prüfen"
  },
  "Verbinding herstellen…": {
    "en": "Restoring connection…",
    "de": "Verbindung wird wiederhergestellt…"
  },
  "Verdeling": {
    "en": "Distribution",
    "de": "Verteilung"
  },
  "Vergrendelen": {
    "en": "Lock",
    "de": "Sperren"
  },
  "Vernieuwen": {
    "en": "Refresh",
    "de": "Aktualisieren"
  },
  "Verplaatsen kan alleen binnen uw toegewezen afdeling.": {
    "en": "Moving is only allowed within your assigned department.",
    "de": "Verschieben ist nur innerhalb Ihrer zugewiesenen Abteilung möglich."
  },
  "Verschil beoordelen": {
    "en": "Review difference",
    "de": "Differenz prüfen"
  },
  "Verschil {0} u": {
    "en": "Difference {0} h",
    "de": "Differenz {0} Std."
  },
  "Verschil": {
    "en": "Difference",
    "de": "Differenz"
  },
  "Verschiloverzicht downloaden": {
    "en": "Download comparison",
    "de": "Differenzübersicht herunterladen"
  },
  "Verschuif": {
    "en": "Shift",
    "de": "Verschieben"
  },
  "Versie {0}": {
    "en": "Version {0}",
    "de": "Version {0}"
  },
  "Versleutelde Excelbestanden worden niet ondersteund.": {
    "en": "Encrypted Excel files are not supported.",
    "de": "Verschlüsselte Excel-Dateien werden nicht unterstützt."
  },
  "Vertraging in werkdagen bij {0}": {
    "en": "Delay in working days for {0}",
    "de": "Verzögerung in Arbeitstagen bei {0}"
  },
  "Vervallen": {
    "en": "Expired",
    "de": "Abgelaufen"
  },
  "Vervangt de huidige planning ({0} projecten). Vooraf wordt automatisch een recovery snapshot gemaakt. Toepassen kan alleen door exact": {
    "en": "Replaces the current planning ({0} projects). A recovery snapshot is automatically created beforehand. Applying requires typing exactly",
    "de": "Ersetzt die aktuelle Planung ({0} Projekte). Zuvor wird automatisch eine Wiederherstellungskopie erstellt. Zum Anwenden müssen Sie exakt Folgendes eingeben:"
  },
  "Ververs": {
    "en": "Refresh",
    "de": "Aktualisieren"
  },
  "Verwijder fase": {
    "en": "Delete phase",
    "de": "Phase löschen"
  },
  "Verwijder rij (🗑)": {
    "en": "Delete row (🗑)",
    "de": "Zeile löschen (🗑)"
  },
  "Verwijder rol": {
    "en": "Delete role",
    "de": "Rolle löschen"
  },
  "Verwijder taak": {
    "en": "Delete task",
    "de": "Aufgabe löschen"
  },
  "Verwijder template": {
    "en": "Delete template",
    "de": "Vorlage löschen"
  },
  "Verwijder": {
    "en": "Delete",
    "de": "Löschen"
  },
  "Verwijderd": {
    "en": "Deleted",
    "de": "Gelöscht"
  },
  "Verwijderde projecten": {
    "en": "Deleted projects",
    "de": "Gelöschte Projekte"
  },
  "Verwijderen": {
    "en": "Delete",
    "de": "Löschen"
  },
  "Verwijdert alle CWS Planning-data. Vooraf wordt automatisch een recovery snapshot gemaakt. Toepassen kan alleen door exact": {
    "en": "Deletes all CWS Planning data. A recovery snapshot is automatically created beforehand. Applying requires typing exactly",
    "de": "Löscht alle CWS-Planning-Daten. Zuvor wird automatisch eine Wiederherstellungskopie erstellt. Zum Anwenden müssen Sie exakt Folgendes eingeben:"
  },
  "Verzonden": {
    "en": "Sent",
    "de": "Gesendet"
  },
  "Vink de vaste werkdagen aan. Klik op een datum om een uitzondering in te stellen. Alle wijzigingen werken door in de beschikbaarheid.": {
    "en": "Select regular working days. Click a date to set an exception. All changes affect availability.",
    "de": "Wählen Sie die regelmäßigen Arbeitstage. Klicken Sie auf ein Datum, um eine Ausnahme festzulegen. Alle Änderungen wirken sich auf die Verfügbarkeit aus."
  },
  "Vink rijen aan · Shift: bereik · Ctrl/Cmd: meerdere · ⋯: rijacties": {
    "en": "Select rows · Shift: range · Ctrl/Cmd: multiple · ⋯: row actions",
    "de": "Zeilen auswählen · Umschalt: Bereich · Strg/Cmd: mehrere · ⋯: Zeilenaktionen"
  },
  "Voertuig": {
    "en": "Vehicle",
    "de": "Fahrzeug"
  },
  "Volgend jaar": {
    "en": "Next year",
    "de": "Nächstes Jahr"
  },
  "Volgende pagina": {
    "en": "Next page",
    "de": "Nächste Seite"
  },
  "Volgende periode": {
    "en": "Next period",
    "de": "Nächster Zeitraum"
  },
  "Volgende week · 1 taak": {
    "en": "Next week · 1 task",
    "de": "Nächste Woche · 1 Aufgabe"
  },
  "Volgende week · {0} taken": {
    "en": "Next week · {0} tasks",
    "de": "Nächste Woche · {0} Aufgaben"
  },
  "Volgende week ›": {
    "en": "Next week ›",
    "de": "Nächste Woche ›"
  },
  "Volgende ›": {
    "en": "Next ›",
    "de": "Weiter ›"
  },
  "Volgorde": {
    "en": "Order",
    "de": "Reihenfolge"
  },
  "Volledige lijst met de huidige filters.": {
    "en": "Complete list with current filters.",
    "de": "Vollständige Liste mit den aktuellen Filtern."
  },
  "Volledige oorspronkelijke metadata": {
    "en": "Full original metadata",
    "de": "Vollständige ursprüngliche Metadaten"
  },
  "Volledige taaklijst": {
    "en": "Full task list",
    "de": "Vollständige Aufgabenliste"
  },
  "Voor deze gebeurtenis zijn geen afzonderlijke oude en nieuwe veldwaarden vastgelegd.": {
    "en": "No separate old and new field values were recorded for this event.",
    "de": "Für dieses Ereignis wurden keine getrennten alten und neuen Feldwerte erfasst."
  },
  "Voor dit project zijn nog geen Gantt-taken aanwezig. Genereer eerst fasen/taken in de Gantt.": {
    "en": "This project has no Gantt tasks yet. Generate phases/tasks in Gantt first.",
    "de": "Für dieses Projekt sind noch keine Gantt-Aufgaben vorhanden. Erzeugen Sie zuerst Phasen/Aufgaben in Gantt."
  },
  "Voor een afdelingsplanner is minimaal één afdeling nodig. Een account toevoegen verstuurt geen uitnodiging.": {
    "en": "A department planner needs at least one department. Adding an account does not send an invitation.",
    "de": "Ein Abteilungsplaner benötigt mindestens eine Abteilung. Das Hinzufügen eines Kontos versendet keine Einladung."
  },
  "Voor taakbalk": {
    "en": "Before task bar",
    "de": "Vor dem Aufgabenbalken"
  },
  "Voorbeeld bekijken": {
    "en": "View preview",
    "de": "Vorschau ansehen"
  },
  "Voorbeeld gereed": {
    "en": "Preview ready",
    "de": "Vorschau bereit"
  },
  "Voorbeeld voorbereiden…": {
    "en": "Preparing preview…",
    "de": "Vorschau wird vorbereitet…"
  },
  "Voorbeeld · nog niet ingepland": {
    "en": "Preview · not scheduled yet",
    "de": "Vorschau · noch nicht geplant"
  },
  "Voorbeeldweergave": {
    "en": "Preview",
    "de": "Vorschau"
  },
  "Voorganger instellen": {
    "en": "Set predecessor",
    "de": "Vorgänger festlegen"
  },
  "Voorganger": {
    "en": "Predecessor",
    "de": "Vorgänger"
  },
  "Voorgangers bijgewerkt": {
    "en": "Predecessors updated",
    "de": "Vorgänger aktualisiert"
  },
  "Voorgangers kiezen - regel {0}": {
    "en": "Choose predecessors - row {0}",
    "de": "Vorgänger wählen - Zeile {0}"
  },
  "Voorgangers kiezen": {
    "en": "Choose predecessors",
    "de": "Vorgänger wählen"
  },
  "Voorgangers": {
    "en": "Predecessors",
    "de": "Vorgänger"
  },
  "Voorkeuren opgeslagen": {
    "en": "Preferences saved",
    "de": "Präferenzen gespeichert"
  },
  "Voorstel": {
    "en": "Proposal",
    "de": "Vorschlag"
  },
  "Voortgang %": {
    "en": "Progress %",
    "de": "Fortschritt %"
  },
  "Voortgang & toelichting": {
    "en": "Progress & explanation",
    "de": "Fortschritt und Erläuterung"
  },
  "Voortgang Gantt-taken bijwerken": {
    "en": "Update Gantt task progress",
    "de": "Fortschritt der Gantt-Aufgaben aktualisieren"
  },
  "Voortgang bijwerken": {
    "en": "Update progress",
    "de": "Fortschritt aktualisieren"
  },
  "Voortgang in procenten voor {0}": {
    "en": "Progress percentage for {0}",
    "de": "Fortschritt in Prozent für {0}"
  },
  "Voortgang instellen": {
    "en": "Set progress",
    "de": "Fortschritt festlegen"
  },
  "Voortgang opgeslagen en teruggekoppeld naar Gantt": {
    "en": "Progress saved and sent back to Gantt",
    "de": "Fortschritt gespeichert und an Gantt zurückgemeldet"
  },
  "Voortgang {0} in procenten": {
    "en": "Progress {0} in percent",
    "de": "Fortschritt {0} in Prozent"
  },
  "Voortgang {0}% · Status {1}": {
    "en": "Progress {0}% · Status {1}",
    "de": "Fortschritt {0}% · Status {1}"
  },
  "Voortgang {0}%": {
    "en": "Progress {0}%",
    "de": "Fortschritt {0}%"
  },
  "Voortgang": {
    "en": "Progress",
    "de": "Fortschritt"
  },
  "Voortgang/status": {
    "en": "Progress/status",
    "de": "Fortschritt/Status"
  },
  "Vorig jaar": {
    "en": "Previous year",
    "de": "Vorjahr"
  },
  "Vorige pagina": {
    "en": "Previous page",
    "de": "Vorherige Seite"
  },
  "Vorige periode": {
    "en": "Previous period",
    "de": "Vorheriger Zeitraum"
  },
  "Vorige week overnemen": {
    "en": "Copy previous week",
    "de": "Vorwoche übernehmen"
  },
  "Vr (u)": {
    "en": "Fri (h)",
    "de": "Fr (Std.)"
  },
  "Vr": {
    "en": "Fri",
    "de": "Fr"
  },
  "Vrijdag": {
    "en": "Friday",
    "de": "Freitag"
  },
  "Vrije capaciteitsperiode": {
    "en": "Custom capacity period",
    "de": "Freier Kapazitätszeitraum"
  },
  "Vrije periode": {
    "en": "Custom period",
    "de": "Freier Zeitraum"
  },
  "Vrije rijen, kolommen en weeknotities per afdeling. Gekoppelde taakblokken staan in de weekweergave.": {
    "en": "Free rows, columns and weekly notes per department. Linked task blocks are in the weekly view.",
    "de": "Freie Zeilen, Spalten und Wochennotizen je Abteilung. Verknüpfte Aufgabenblöcke stehen in der Wochenansicht."
  },
  "Vul een bedrijfsnaam in.": {
    "en": "Enter a company name.",
    "de": "Geben Sie einen Firmennamen ein."
  },
  "Vul een geldig e-mailadres in.": {
    "en": "Enter a valid email address.",
    "de": "Geben Sie eine gültige E-Mail-Adresse ein."
  },
  "Vul geldige daguren in: nul of een positief getal met maximaal zes decimalen.": {
    "en": "Enter valid daily hours: zero or a positive number with up to six decimal places.",
    "de": "Geben Sie gültige Tagesstunden ein: null oder eine positive Zahl mit höchstens sechs Dezimalstellen."
  },
  "Vul geldige projecturen in: nul of een positief getal.": {
    "en": "Enter valid project hours: zero or a positive number.",
    "de": "Geben Sie gültige Projektstunden ein: null oder eine positive Zahl."
  },
  "W--": {
    "en": "W--",
    "de": "W--"
  },
  "WHY / notitie": {
    "en": "Reason / note",
    "de": "Begründung / Notiz"
  },
  "Waar": {
    "en": "Where",
    "de": "Wo"
  },
  "Waarom aandacht?": {
    "en": "Why attention?",
    "de": "Warum beachten?"
  },
  "Wacht op materiaal": {
    "en": "Waiting for material",
    "de": "Wartet auf Material"
  },
  "Wachtwoord, 2FA, sessies.": {
    "en": "Password, 2FA, sessions.",
    "de": "Passwort, 2FA, Sitzungen."
  },
  "Wat is de reden van deze revisie?": {
    "en": "What is the reason for this revision?",
    "de": "Was ist der Grund für diese Revision?"
  },
  "Website": {
    "en": "Website",
    "de": "Website"
  },
  "Week (YYYY-Www) · Projectnummer · ResourceNaam · Dag (1–5) · Uren": {
    "en": "Week (YYYY-Www) · Projectnummer · ResourceNaam · Dag (1–5) · Uren",
    "de": "Week (YYYY-Www) · Projectnummer · ResourceNaam · Dag (1–5) · Uren"
  },
  "Week (huidige)": {
    "en": "Week (current)",
    "de": "Woche (aktuell)"
  },
  "Week 15 - 2026": {
    "en": "Week 15 - 2026",
    "de": "Woche 15 - 2026"
  },
  "Week moet het formaat YYYY-Www hebben.": {
    "en": "Week must use the format YYYY-Www.",
    "de": "Die Woche muss das Format YYYY-Www haben."
  },
  "Week start": {
    "en": "Week start",
    "de": "Wochenbeginn"
  },
  "Week ›": {
    "en": "Week ›",
    "de": "Woche ›"
  },
  "Week": {
    "en": "Week",
    "de": "Woche"
  },
  "Weekenden markeren": {
    "en": "Highlight weekends",
    "de": "Wochenenden markieren"
  },
  "Weekenden niet planbaar": {
    "en": "Weekends cannot be scheduled",
    "de": "Wochenenden nicht planbar"
  },
  "Weekgebonden, configureerbare projecttabel met autosave": {
    "en": "Weekly, configurable project table with autosave",
    "de": "Wochenbezogene, konfigurierbare Projekttabelle mit automatischer Speicherung"
  },
  "Weeknotitie verplaatst": {
    "en": "Weekly note moved",
    "de": "Wochennotiz verschoben"
  },
  "Weekoverzicht": {
    "en": "Weekly overview",
    "de": "Wochenübersicht"
  },
  "Weekpatroon herstellen": {
    "en": "Restore weekly pattern",
    "de": "Wochenmuster wiederherstellen"
  },
  "Weergave ▾": {
    "en": "View ▾",
    "de": "Ansicht ▾"
  },
  "Weergave": {
    "en": "View",
    "de": "Ansicht"
  },
  "Welkom": {
    "en": "Welcome",
    "de": "Willkommen"
  },
  "Werk dat nog moet worden gepland": {
    "en": "Work still to be scheduled",
    "de": "Noch zu planende Arbeit"
  },
  "Werk indelen per resource en werkdag": {
    "en": "Allocate work by resource and working day",
    "de": "Arbeit je Ressource und Arbeitstag einteilen"
  },
  "Werkdag": {
    "en": "Working day",
    "de": "Arbeitstag"
  },
  "Werkdag/Niet-werkdag per weekdag.": {
    "en": "Working/non-working day per weekday.",
    "de": "Arbeitstag/arbeitsfreier Tag je Wochentag."
  },
  "Werkdag?": {
    "en": "Working day?",
    "de": "Arbeitstag?"
  },
  "Werkdagen +/−": {
    "en": "Working days +/−",
    "de": "Arbeitstage +/−"
  },
  "Werknemers, werkweken en kalenders.": {
    "en": "Employees, working weeks and calendars.",
    "de": "Mitarbeiter, Arbeitswochen und Kalender."
  },
  "Werknemers": {
    "en": "Employees",
    "de": "Mitarbeiter"
  },
  "Werkoverzicht is gemarkeerd als gezien voor deze sessie.": {
    "en": "Work overview marked as seen for this session.",
    "de": "Arbeitsübersicht für diese Sitzung als gesehen markiert."
  },
  "Werkvoorbereider": {
    "en": "Work planner",
    "de": "Arbeitsvorbereiter"
  },
  "Werkvoorraad doorzoeken": {
    "en": "Search backlog",
    "de": "Arbeitsvorrat durchsuchen"
  },
  "Werkvoorraad · klik of sleep naar een dag en resource": {
    "en": "Backlog · click or drag to a day and resource",
    "de": "Arbeitsvorrat · klicken oder auf einen Tag und eine Ressource ziehen"
  },
  "Werkvoorraad": {
    "en": "Backlog",
    "de": "Arbeitsvorrat"
  },
  "Werkweek & kalender": {
    "en": "Working week & calendar",
    "de": "Arbeitswoche und Kalender"
  },
  "Werkweek beheren": {
    "en": "Manage working week",
    "de": "Arbeitswoche verwalten"
  },
  "Werkweek en kalender per medewerker": {
    "en": "Working week and calendar per employee",
    "de": "Arbeitswoche und Kalender je Mitarbeiter"
  },
  "Werkweek, feestdagen en datumuitzonderingen voor het bedrijf.": {
    "en": "Working week, holidays and date exceptions for the company.",
    "de": "Arbeitswoche, Feiertage und Datumausnahmen für das Unternehmen."
  },
  "What-if": {
    "en": "What-if",
    "de": "Was-wäre-wenn"
  },
  "Wijs minimaal één afdeling toe.": {
    "en": "Assign at least one department.",
    "de": "Weisen Sie mindestens eine Abteilung zu."
  },
  "Wijzig de uren in het veld. Enter of Tab slaat op; Escape annuleert.": {
    "en": "Change the hours in the field. Enter or Tab saves; Escape cancels.",
    "de": "Ändern Sie die Stunden im Feld. Enter oder Tab speichert; Escape bricht ab."
  },
  "Wijziging geweigerd: ongeldige taakdatum.": {
    "en": "Change rejected: invalid task date.",
    "de": "Änderung abgelehnt: ungültiges Aufgabendatum."
  },
  "Wijziging kon niet worden toegepast.": {
    "en": "Change could not be applied.",
    "de": "Änderung konnte nicht angewendet werden."
  },
  "Wijziging teruggedraaid": {
    "en": "Change reverted",
    "de": "Änderung rückgängig gemacht"
  },
  "Wijzigingen downloaden": {
    "en": "Download changes",
    "de": "Änderungen herunterladen"
  },
  "Wijzigingen worden direct opgeslagen in templates.taskSets.": {
    "en": "Changes are saved directly in templates.taskSets.",
    "de": "Änderungen werden direkt in templates.taskSets gespeichert."
  },
  "Wijzigingen worden gedeeld met de planning.": {
    "en": "Changes are shared with the planning.",
    "de": "Änderungen werden mit der Planung geteilt."
  },
  "Wijzigingen worden opgeslagen…": {
    "en": "Saving changes…",
    "de": "Änderungen werden gespeichert…"
  },
  "Wijzigingen, gebruikers en tijdstippen": {
    "en": "Changes, users and timestamps",
    "de": "Änderungen, Benutzer und Zeitpunkte"
  },
  "Wijzigingen, gebruikers, tijd.": {
    "en": "Changes, users, time.",
    "de": "Änderungen, Benutzer, Zeit."
  },
  "Wis selectie": {
    "en": "Clear selection",
    "de": "Auswahl aufheben"
  },
  "Wissel rol": {
    "en": "Switch role",
    "de": "Rolle wechseln"
  },
  "Wit: werkdag": {
    "en": "White: working day",
    "de": "Weiß: Arbeitstag"
  },
  "Wo (u)": {
    "en": "Wed (h)",
    "de": "Mi (Std.)"
  },
  "Wo": {
    "en": "Wed",
    "de": "Mi"
  },
  "Woensdag": {
    "en": "Wednesday",
    "de": "Mittwoch"
  },
  "Workflow statuses en kleuren.": {
    "en": "Workflow statuses and colours.",
    "de": "Workflow-Status und Farben."
  },
  "X": {
    "en": "X",
    "de": "X"
  },
  "XLSX XML bevat verboden entiteiten.": {
    "en": "XLSX XML contains forbidden entities.",
    "de": "XLSX-XML enthält unzulässige Entitäten."
  },
  "XLSX XML kon niet worden gelezen.": {
    "en": "XLSX XML could not be read.",
    "de": "XLSX-XML konnte nicht gelesen werden."
  },
  "XLSX XML-onderdeel is te groot.": {
    "en": "XLSX XML part is too large.",
    "de": "XLSX-XML-Teil ist zu groß."
  },
  "ZIP64-bestanden worden niet ondersteund.": {
    "en": "ZIP64 files are not supported.",
    "de": "ZIP64-Dateien werden nicht unterstützt."
  },
  "Za (u)": {
    "en": "Sat (h)",
    "de": "Sa (Std.)"
  },
  "Za": {
    "en": "Sat",
    "de": "Sa"
  },
  "Zaterdag en zondag hebben een verschillend weekpatroon. Datumuitzonderingen blijven gelden.": {
    "en": "Saturday and Sunday have different weekly patterns. Date exceptions still apply.",
    "de": "Samstag und Sonntag haben unterschiedliche Wochenmuster. Datumausnahmen gelten weiterhin."
  },
  "Zaterdag": {
    "en": "Saturday",
    "de": "Samstag"
  },
  "Zelf kiezen": {
    "en": "Choose manually",
    "de": "Selbst wählen"
  },
  "Zet live": {
    "en": "Make live",
    "de": "Aktiv setzen"
  },
  "Zichtbaar": {
    "en": "Visible",
    "de": "Sichtbar"
  },
  "Zichtbaarheid per module.": {
    "en": "Visibility per module.",
    "de": "Sichtbarkeit je Modul."
  },
  "Zichtbare rijen deselecteren": {
    "en": "Deselect visible rows",
    "de": "Sichtbare Zeilen abwählen"
  },
  "Zichtbare rijen selecteren": {
    "en": "Select visible rows",
    "de": "Sichtbare Zeilen auswählen"
  },
  "Zichtbare selecteren": {
    "en": "Select visible",
    "de": "Sichtbare auswählen"
  },
  "Zo (u)": {
    "en": "Sun (h)",
    "de": "So (Std.)"
  },
  "Zo": {
    "en": "Sun",
    "de": "So"
  },
  "Zoek (actie / user / role)": {
    "en": "Search (action / user / role)",
    "de": "Suchen (Aktion / Benutzer / Rolle)"
  },
  "Zoek een app of beheerfunctie": {
    "en": "Find an app or management feature",
    "de": "App oder Verwaltungsfunktion suchen"
  },
  "Zoek gebruiker, project of handeling": {
    "en": "Search user, project or action",
    "de": "Benutzer, Projekt oder Aktion suchen"
  },
  "Zoek project of aandachtspunt": {
    "en": "Search project or issue",
    "de": "Projekt oder Hinweis suchen"
  },
  "Zoek project, opdrachtgever of status...": {
    "en": "Search project, client or status...",
    "de": "Projekt, Auftraggeber oder Status suchen..."
  },
  "Zoek project, taak, werknemer, afdeling, week of document...": {
    "en": "Search project, task, employee, department, week or document...",
    "de": "Projekt, Aufgabe, Mitarbeiter, Abteilung, Woche oder Dokument suchen..."
  },
  "Zoek projectnummer, naam of opdrachtgever...": {
    "en": "Search project number, name or client...",
    "de": "Projektnummer, Name oder Auftraggeber suchen..."
  },
  "Zoek taak, fase of project": {
    "en": "Search task, phase or project",
    "de": "Aufgabe, Phase oder Projekt suchen"
  },
  "Zoek...": {
    "en": "Search...",
    "de": "Suchen..."
  },
  "Zoeken (resource, project)…": {
    "en": "Search (resource, project)…",
    "de": "Suchen (Ressource, Projekt)…"
  },
  "Zoeken in instellingen": {
    "en": "Search settings",
    "de": "Einstellungen durchsuchen"
  },
  "Zoeken in instellingen…": {
    "en": "Search settings…",
    "de": "Einstellungen durchsuchen…"
  },
  "Zoeken sluiten": {
    "en": "Close search",
    "de": "Suche schließen"
  },
  "Zoeken template…": {
    "en": "Search template…",
    "de": "Vorlage suchen…"
  },
  "Zoeken": {
    "en": "Search",
    "de": "Suchen"
  },
  "Zoeken...": {
    "en": "Search...",
    "de": "Suchen..."
  },
  "Zoeken…": {
    "en": "Search…",
    "de": "Suchen…"
  },
  "Zoek…": {
    "en": "Search…",
    "de": "Suchen…"
  },
  "Zondag": {
    "en": "Sunday",
    "de": "Sonntag"
  },
  "Zonder afdeling": {
    "en": "No department",
    "de": "Ohne Abteilung"
  },
  "Zwart": {
    "en": "Black",
    "de": "Schwarz"
  },
  "aandacht nodig": {
    "en": "attention needed",
    "de": "Aufmerksamkeit erforderlich"
  },
  "aangeboden als download.": {
    "en": "offered as a download.",
    "de": "als Download bereitgestellt."
  },
  "alle afdelingen": {
    "en": "all departments",
    "de": "alle Abteilungen"
  },
  "beschikbaar − benodigd": {
    "en": "available − required",
    "de": "verfügbar − benötigt"
  },
  "bijgewerkt,": {
    "en": "updated,",
    "de": "aktualisiert,"
  },
  "budget (u)": {
    "en": "budget (h)",
    "de": "Budget (Std.)"
  },
  "buiten deze pagina": {
    "en": "outside this page",
    "de": "außerhalb dieser Seite"
  },
  "buiten filter": {
    "en": "outside filter",
    "de": "außerhalb des Filters"
  },
  "conflicten/aandachtspunten": {
    "en": "conflicts/issues",
    "de": "Konflikte/Hinweise"
  },
  "d": {
    "en": "d",
    "de": "T"
  },
  "dagen": {
    "en": "days",
    "de": "Tage"
  },
  "dd-mm-jjjj": {
    "en": "dd-mm-yyyy",
    "de": "tt-mm-jjjj"
  },
  "div class=\"cp-calendar-task\" data-print-row=\"": {
    "en": "div class=\"cp-calendar-task\" data-print-row=\"",
    "de": "div class=\"cp-calendar-task\" data-print-row=\""
  },
  "div class=\"print-logo print-logo-placeholder\" aria-label=\"": {
    "en": "div class=\"print-logo print-logo-placeholder\" aria-label=\"",
    "de": "div class=\"print-logo print-logo-placeholder\" aria-label=\""
  },
  "gefilterde rijen": {
    "en": "filtered rows",
    "de": "gefilterte Zeilen"
  },
  "gekozen periode (u)": {
    "en": "selected period (h)",
    "de": "gewählter Zeitraum (Std.)"
  },
  "gekozen periode": {
    "en": "selected period",
    "de": "gewählter Zeitraum"
  },
  "geladen gebeurtenissen. Een ontbrekende rol wordt als — weergegeven.": {
    "en": "loaded events. Missing roles are displayed as —.",
    "de": "geladene Ereignisse. Eine fehlende Rolle wird als — dargestellt."
  },
  "h/d": {
    "en": "h/d",
    "de": "Std./Tag"
  },
  "hele periode": {
    "en": "entire period",
    "de": "gesamter Zeitraum"
  },
  "hele planning (u)": {
    "en": "entire plan (h)",
    "de": "gesamte Planung (Std.)"
  },
  "hele planning": {
    "en": "entire plan",
    "de": "gesamte Planung"
  },
  "huidige rol": {
    "en": "current role",
    "de": "aktuelle Rolle"
  },
  "i": {
    "en": "i",
    "de": "i"
  },
  "image": {
    "en": "image",
    "de": "Bild"
  },
  "logo": {
    "en": "logo",
    "de": "Logo"
  },
  "maak je een kopie van die revisie de actuele werkplanning.": {
    "en": "you make a copy of that revision the current working plan.",
    "de": "machen Sie eine Kopie dieser Revision zur aktuellen Arbeitsplanung."
  },
  "maanden": {
    "en": "months",
    "de": "Monate"
  },
  "mailconfiguratie": {
    "en": "email configuration",
    "de": "E-Mail-Konfiguration"
  },
  "medewerker@example.nl": {
    "en": "employee@example.nl",
    "de": "mitarbeiter@example.nl"
  },
  "nieuw,": {
    "en": "new,",
    "de": "neu,"
  },
  "nog niet verzonden": {
    "en": "not sent yet",
    "de": "noch nicht gesendet"
  },
  "nog te plannen": {
    "en": "to schedule",
    "de": "noch zu planen"
  },
  "onbekend": {
    "en": "unknown",
    "de": "unbekannt"
  },
  "overgeslagen.": {
    "en": "skipped.",
    "de": "übersprungen."
  },
  "planningregels zichtbaar": {
    "en": "planning rows visible",
    "de": "Planungszeilen sichtbar"
  },
  "project": {
    "en": "project",
    "de": "Projekt"
  },
  "projectbudget": {
    "en": "project budget",
    "de": "Projektbudget"
  },
  "projecten gevonden in": {
    "en": "projects found in",
    "de": "Projekte gefunden in"
  },
  "state-validatie mislukt.": {
    "en": "state validation failed.",
    "de": "Validierung des Datenstands fehlgeschlagen."
  },
  "taken,": {
    "en": "tasks,",
    "de": "Aufgaben,"
  },
  "td class=\"cp-day": {
    "en": "td class=\"cp-day",
    "de": "td class=\"cp-day"
  },
  "td colspan=\"": {
    "en": "td colspan=\"",
    "de": "td colspan=\""
  },
  "te typen en daarna nogmaals te bevestigen.": {
    "en": "and then confirming again.",
    "de": "und anschließend erneut bestätigen."
  },
  "te typen.": {
    "en": "exactly.",
    "de": "eingeben."
  },
  "tr data-print-row=\"": {
    "en": "tr data-print-row=\"",
    "de": "tr data-print-row=\""
  },
  "u beschikbaar": {
    "en": "h available",
    "de": "Std. verfügbar"
  },
  "u gepland /": {
    "en": "h scheduled /",
    "de": "Std. geplant /"
  },
  "u": {
    "en": "h",
    "de": "Std."
  },
  "uur gepland": {
    "en": "hours scheduled",
    "de": "Stunden geplant"
  },
  "uur": {
    "en": "hours",
    "de": "Stunden"
  },
  "v55 infinite-scroll": {
    "en": "v55 infinite-scroll",
    "de": "v55 infinite-scroll"
  },
  "vast": {
    "en": "fixed",
    "de": "fest"
  },
  "voor deze medewerker": {
    "en": "for this employee",
    "de": "für diesen Mitarbeiter"
  },
  "weken": {
    "en": "weeks",
    "de": "Wochen"
  },
  "werkdagen": {
    "en": "working days",
    "de": "Arbeitstage"
  },
  "werkvoorbereider": {
    "en": "work planner",
    "de": "Arbeitsvorbereiter"
  },
  "werkvoorraadregels": {
    "en": "backlog rows",
    "de": "Arbeitsvorratszeilen"
  },
  "wijzigingen; de opgeslagen details zijn begrensd.": {
    "en": "changes; stored details are limited.",
    "de": "Änderungen; gespeicherte Details sind begrenzt."
  },
  "zichtbare rijen": {
    "en": "visible rows",
    "de": "sichtbare Zeilen"
  },
  "zonder medewerker": {
    "en": "no employee",
    "de": "ohne Mitarbeiter"
  },
  "zonder naam": {
    "en": "unnamed",
    "de": "ohne Namen"
  },
  "{0} - BWS A3": {
    "en": "{0} - BWS A3",
    "de": "{0} - BWS A3"
  },
  "{0} - {1} · {2}% gereed · {3} Gantt-taken": {
    "en": "{0} - {1} · {2}% completed · {3} Gantt tasks",
    "de": "{0} - {1} · {2}% abgeschlossen · {3} Gantt-Aufgaben"
  },
  "{0} / {1} u": {
    "en": "{0} / {1} h",
    "de": "{0} / {1} Std."
  },
  "{0} afzonderlijke resourcetoewijzingen · {1} uur": {
    "en": "{0} separate resource assignments · {1} hours",
    "de": "{0} separate Ressourcenzuordnungen · {1} Stunden"
  },
  "{0} d": {
    "en": "{0} d",
    "de": "{0} T"
  },
  "{0} doorzoeken": {
    "en": "Search {0}",
    "de": "{0} durchsuchen"
  },
  "{0} fasen": {
    "en": "{0} phases",
    "de": "{0} Phasen"
  },
  "{0} geplande regels. Klik op Nieuwe planning om direct een taak toe te voegen.": {
    "en": "{0} scheduled rows. Click New planning to add a task directly.",
    "de": "{0} geplante Zeilen. Klicken Sie auf Neue Planung, um direkt eine Aufgabe hinzuzufügen."
  },
  "{0} gereed": {
    "en": "{0} completed",
    "de": "{0} abgeschlossen"
  },
  "{0} geselecteerd": {
    "en": "{0} selected",
    "de": "{0} ausgewählt"
  },
  "{0} gewijzigde velden{1}": {
    "en": "{0} changed fields{1}",
    "de": "{0} geänderte Felder{1}"
  },
  "{0} kB": {
    "en": "{0} kB",
    "de": "{0} kB"
  },
  "{0} min": {
    "en": "{0} min",
    "de": "{0} Min."
  },
  "{0} planningregels · {1} in werkvoorraad": {
    "en": "{0} planning rows · {1} in backlog",
    "de": "{0} Planungszeilen · {1} im Arbeitsvorrat"
  },
  "{0} regels zichtbaar. Klik een leeg vak om direct te plannen.": {
    "en": "{0} rows visible. Click an empty cell to schedule directly.",
    "de": "{0} Zeilen sichtbar. Klicken Sie auf ein leeres Feld, um direkt zu planen."
  },
  "{0} t/m {1}": {
    "en": "{0} through {1}",
    "de": "{0} bis {1}"
  },
  "{0} tot {1}": {
    "en": "{0} to {1}",
    "de": "{0} bis {1}"
  },
  "{0} u": {
    "en": "{0} h",
    "de": "{0} Std."
  },
  "{0} | {1} | {2} | {3}u": {
    "en": "{0} | {1} | {2} | {3}h",
    "de": "{0} | {1} | {2} | {3} Std."
  },
  "{0} | {1}u | {2}": {
    "en": "{0} | {1}h | {2}",
    "de": "{0} | {1} Std. | {2}"
  },
  "{0} · alleen aan u toegewezen werkzaamheden": {
    "en": "{0} · only work assigned to you",
    "de": "{0} · nur Ihnen zugewiesene Arbeiten"
  },
  "{0} · status {1} · {2}": {
    "en": "{0} · status {1} · {2}",
    "de": "{0} · Status {1} · {2}"
  },
  "{0} · {1} liggend": {
    "en": "{0} · {1} landscape",
    "de": "{0} · {1} Querformat"
  },
  "{0} · {1} regels · {2} u": {
    "en": "{0} · {1} rows · {2} h",
    "de": "{0} · {1} Zeilen · {2} Std."
  },
  "{0} · {1} · {2} uur": {
    "en": "{0} · {1} · {2} hours",
    "de": "{0} · {1} · {2} Stunden"
  },
  "{0} → {1} · {2} u{3}{4}": {
    "en": "{0} → {1} · {2} h{3}{4}",
    "de": "{0} → {1} · {2} Std.{3}{4}"
  },
  "{0}% voortgang": {
    "en": "{0}% progress",
    "de": "{0}% Fortschritt"
  },
  "{0}. Kies de afdeling waarvan u de personeelsuren per dag wilt wijzigen. Deze medewerkerscapaciteit staat los van de projectbudgetten.": {
    "en": "{0}. Choose the department whose daily staff hours you want to change. This employee capacity is separate from project budgets.",
    "de": "{0}. Wählen Sie die Abteilung, deren tägliche Personalstunden Sie ändern möchten. Diese Mitarbeiterkapazität ist von den Projektbudgets getrennt."
  },
  "{0}u": {
    "en": "{0}h",
    "de": "{0} Std."
  },
  "{0}{1} · {2} · status {3}.": {
    "en": "{0}{1} · {2} · status {3}.",
    "de": "{0}{1} · {2} · Status {3}."
  },
  "{0}–{1} van {2}": {
    "en": "{0}–{1} of {2}",
    "de": "{0}–{1} von {2}"
  },
  "· Bedrijf gesloten": {
    "en": "· Company closed",
    "de": "· Betrieb geschlossen"
  },
  "· Benodigd": {
    "en": "· Required",
    "de": "· Benötigt"
  },
  "· Deze voorbeeldplanning blijft in dit browsertabblad. De gedeelde planning wordt niet gewijzigd.": {
    "en": "· This example plan stays in this browser tab. The shared planning is not changed.",
    "de": "· Diese Beispielplanung bleibt in diesem Browser-Tab. Die gemeinsame Planung wird nicht geändert."
  },
  "· Tot": {
    "en": "· Through",
    "de": "· Bis"
  },
  "· dubbelklik voor kalender": {
    "en": "· double-click for calendar",
    "de": "· Doppelklick für Kalender"
  },
  "· uitzondering": {
    "en": "· exception",
    "de": "· Ausnahme"
  },
  "· {0} · Afdruk: {1} · Bereik: {2} t/m {3}": {
    "en": "· {0} · Printed: {1} · Range: {2} through {3}",
    "de": "· {0} · Druck: {1} · Bereich: {2} bis {3}"
  },
  "×": {
    "en": "×",
    "de": "×"
  },
  "‹ Vorige week": {
    "en": "‹ Previous week",
    "de": "‹ Vorherige Woche"
  },
  "‹ Vorige": {
    "en": "‹ Previous",
    "de": "‹ Zurück"
  },
  "‹ Week": {
    "en": "‹ Week",
    "de": "‹ Woche"
  },
  "← Instellingen": {
    "en": "← Settings",
    "de": "← Einstellungen"
  },
  "← Uitspringen": {
    "en": "← Outdent",
    "de": "← Ausrücken"
  },
  "↑ Omhoog": {
    "en": "↑ Up",
    "de": "↑ Nach oben"
  },
  "→ Inspringen": {
    "en": "→ Indent",
    "de": "→ Einrücken"
  },
  "↓ Omlaag": {
    "en": "↓ Down",
    "de": "↓ Nach unten"
  },
  "↶ Ongedaan": {
    "en": "↶ Undo",
    "de": "↶ Rückgängig"
  },
  "Sla het geopende formulier op of sluit het voordat u de taal wijzigt.": {
    "en": "Save or close the open form before changing the language.",
    "de": "Speichern oder schließen Sie das geöffnete Formular, bevor Sie die Sprache ändern."
  },
  "De wijzigingen zijn nog niet opgeslagen. Probeer de taal opnieuw te wijzigen zodra alles is opgeslagen.": {
    "en": "Your changes have not been saved yet. Try changing the language once everything is saved.",
    "de": "Ihre Änderungen sind noch nicht gespeichert. Ändern Sie die Sprache erneut, sobald alles gespeichert ist."
  },
  "Planningdata laden...": {
    "en": "Loading planning data...",
    "de": "Planungsdaten werden geladen..."
  },
  "De actuele planning wordt geladen…": {
    "en": "Loading the current planning…",
    "de": "Die aktuelle Planung wird geladen…"
  },
  "De planning kon niet worden geladen. Gebruik Opnieuw verbinden bovenin.": {
    "en": "The planning could not be loaded. Use Reconnect at the top.",
    "de": "Die Planung konnte nicht geladen werden. Nutzen Sie oben Erneut verbinden."
  },
  "Verborgen": {
    "en": "Hidden",
    "de": "Ausgeblendet"
  },
  "jjjj-mm-dd": {
    "en": "yyyy-mm-dd",
    "de": "jjjj-mm-tt"
  },
  "dd/mm/jjjj": {
    "en": "dd/mm/yyyy",
    "de": "tt/mm/jjjj"
  },
  "({0} buiten beeld)": {
    "en": "({0} out of view)",
    "de": "({0} außerhalb der Ansicht)"
  },
  "Account en toegang opgeslagen.": {
    "en": "Account and access saved.",
    "de": "Konto und Zugriff gespeichert."
  },
  "Afd.planner": {
    "en": "Dept. planner",
    "de": "Abt.planer"
  },
  "Afdeling \"{0}\" is niet ingesteld of is verwijderd. Maak deze eerst aan bij Instellingen → Afdelingen en start de import opnieuw.": {
    "en": "Department \"{0}\" is not configured or has been removed. Create it in Settings → Departments first and restart the import.",
    "de": "Abteilung „{0}“ ist nicht eingerichtet oder wurde entfernt. Legen Sie sie zuerst unter Einstellungen → Abteilungen an und starten Sie den Import erneut."
  },
  "Afdeling \"{0}\" is niet ingesteld. Maak deze eerst aan bij Instellingen.": {
    "en": "Department \"{0}\" is not configured. Create it in Settings first.",
    "de": "Abteilung „{0}“ ist nicht eingerichtet. Legen Sie sie zuerst unter Einstellungen an."
  },
  "Afdeling \"{0}\" uit de actieve afdelingen verwijderen? Bestaande planning, projecturen en koppelingen blijven behouden.": {
    "en": "Remove department \"{0}\" from active departments? Existing planning, project hours and links are retained.",
    "de": "Abteilung „{0}“ aus den aktiven Abteilungen entfernen? Vorhandene Planung, Projektstunden und Verknüpfungen bleiben erhalten."
  },
  "Afdeling verwijderen mislukt: {0}": {
    "en": "Deleting department failed: {0}",
    "de": "Abteilung konnte nicht gelöscht werden: {0}"
  },
  "Afdeling {0} bestaat al.": {
    "en": "Department {0} already exists.",
    "de": "Abteilung {0} existiert bereits."
  },
  "Afdeling {0} heeft meerdere urenregels. Wijzig deze afzonderlijk via Uren per afdeling.": {
    "en": "Department {0} has multiple hours rows. Edit them separately via Hours per department.",
    "de": "Abteilung {0} hat mehrere Stundenzeilen. Bearbeiten Sie diese einzeln unter Stunden je Abteilung."
  },
  "Afdelingsplanner": {
    "en": "Department planner",
    "de": "Abteilungsplaner"
  },
  "Afdrukkeuzes ontbreken voor {0}.": {
    "en": "Print choices are missing for {0}.",
    "de": "Druckoptionen für {0} fehlen."
  },
  "Alle kritieke controles geslaagd ({0} waarschuwingen)": {
    "en": "All critical checks passed ({0} warnings)",
    "de": "Alle kritischen Prüfungen bestanden ({0} Warnungen)"
  },
  "Alleen lezen": {
    "en": "Read only",
    "de": "Schreibgeschützt"
  },
  "Bedrijf {0}. Bedrijfsbeheer openen": {
    "en": "Company {0}. Open company management",
    "de": "Unternehmen {0}. Unternehmensverwaltung öffnen"
  },
  "Beheerder": {
    "en": "Administrator",
    "de": "Administrator"
  },
  "Berichttekst gekopieerd.": {
    "en": "Message text copied.",
    "de": "Nachrichtentext kopiert."
  },
  "Bestand is te groot (maximaal {0} MB).": {
    "en": "File is too large (maximum {0} MB).",
    "de": "Datei ist zu groß (höchstens {0} MB)."
  },
  "Bestand ontbreekt in XLSX: {0}": {
    "en": "File missing in XLSX: {0}",
    "de": "Datei fehlt in XLSX: {0}"
  },
  "Blauw": {
    "en": "Blue",
    "de": "Blau"
  },
  "Capaciteit {0} u · Benodigd {1} u in de gekozen periode": {
    "en": "Capacity {0} h · Required {1} h in the selected period",
    "de": "Kapazität {0} Std. · Bedarf {1} Std. im gewählten Zeitraum"
  },
  "Contact": {
    "en": "Contact",
    "de": "Kontakt"
  },
  "Controleer datum, begintijd en uren. De taak moet binnen de gekozen dag passen.": {
    "en": "Check the date, start time and hours. The task must fit within the selected day.",
    "de": "Prüfen Sie Datum, Beginn und Stunden. Die Aufgabe muss in den gewählten Tag passen."
  },
  "D1 chunk-manifest is ongeldige JSON ({0}).": {
    "en": "D1 chunk manifest is invalid JSON ({0}).",
    "de": "D1-Chunk-Manifest ist ungültiges JSON ({0})."
  },
  "D1 chunks vormen samen geen geldige JSON ({0}).": {
    "en": "D1 chunks do not form valid JSON ({0}).",
    "de": "D1-Chunks ergeben kein gültiges JSON ({0})."
  },
  "D1 health-check mislukt ({0}).": {
    "en": "D1 health check failed ({0}).",
    "de": "D1-Verbindungsprüfung fehlgeschlagen ({0})."
  },
  "D1-state is ongeldige JSON ({0}).": {
    "en": "D1 state is invalid JSON ({0}).",
    "de": "D1-Datenstand ist ungültiges JSON ({0})."
  },
  "Data leegmaken verwijdert de huidige planning ({0} projecten). Typ exact DATA LEEGMAKEN om door te gaan.": {
    "en": "Clearing data deletes the current planning ({0} projects). Type exactly DATA LEEGMAKEN to continue.",
    "de": "Das Leeren der Daten löscht die aktuelle Planung ({0} Projekte). Geben Sie zum Fortfahren exakt DATA LEEGMAKEN ein."
  },
  "De accounts zijn nog niet beschikbaar om af te drukken.": {
    "en": "The accounts are not available for printing yet.",
    "de": "Die Konten sind noch nicht zum Drucken verfügbar."
  },
  "De medewerker hoort niet bij de gekozen afdeling.": {
    "en": "The employee does not belong to the selected department.",
    "de": "Der Mitarbeiter gehört nicht zur gewählten Abteilung."
  },
  "De taak bevat daguren op {0} buiten het nieuwe bereik. Verplaats die daguren eerst of wijzig bewust de totale taakuren om ze opnieuw te verdelen.": {
    "en": "The task has daily hours on {0} outside the new range. Move those daily hours first or deliberately change the total task hours to redistribute them.",
    "de": "Die Aufgabe hat Tagesstunden am {0} außerhalb des neuen Zeitraums. Verschieben Sie zuerst diese Tagesstunden oder ändern Sie bewusst die Gesamtstunden, um sie neu zu verteilen."
  },
  "De {0} bestaande regels van {1} vervangen door {2}?": {
    "en": "Replace the {0} existing rows of {1} with {2}?",
    "de": "Die {0} vorhandenen Zeilen von {1} durch {2} ersetzen?"
  },
  "Demo data vervangt de huidige planning ({0} projecten). Typ exact DEMO OVERSCHRIJVEN om door te gaan.": {
    "en": "Demo data replaces the current planning ({0} projects). Type exactly DEMO OVERSCHRIJVEN to continue.",
    "de": "Demodaten ersetzen die aktuelle Planung ({0} Projekte). Geben Sie zum Fortfahren exakt DEMO OVERSCHRIJVEN ein."
  },
  "Deutsch": {
    "en": "Deutsch",
    "de": "Deutsch"
  },
  "Deze datum is niet planbaar volgens de bedrijfskalender. Kies een werkdag of wijzig de kalender bij Instellingen.": {
    "en": "This date cannot be scheduled according to the company calendar. Choose a working day or change the calendar in Settings.",
    "de": "Dieses Datum ist laut Betriebskalender nicht planbar. Wählen Sie einen Arbeitstag oder ändern Sie den Kalender unter Einstellungen."
  },
  "Deze rit overlapt {0} andere rit(ten) voor hetzelfde voertuig of dezelfde chauffeur. Toch opslaan?": {
    "en": "This trip overlaps {0} other trip(s) for the same vehicle or driver. Save anyway?",
    "de": "Diese Fahrt überschneidet sich mit {0} anderen Fahrten desselben Fahrzeugs oder Fahrers. Trotzdem speichern?"
  },
  "Donker": {
    "en": "Dark",
    "de": "Dunkel"
  },
  "Eenheid": {
    "en": "Unit",
    "de": "Einheit"
  },
  "Eigen werk": {
    "en": "Own work",
    "de": "Eigene Arbeit"
  },
  "English": {
    "en": "English",
    "de": "English"
  },
  "Er zijn nog wijzigingen die aandacht nodig hebben. Rond het opslaan eerst af.": {
    "en": "Some changes still need attention. Finish saving first.",
    "de": "Einige Änderungen benötigen noch Aufmerksamkeit. Schließen Sie zuerst das Speichern ab."
  },
  "Excelbestand bevat te veel ZIP-onderdelen (maximaal {0}).": {
    "en": "Excel file contains too many ZIP entries (maximum {0}).",
    "de": "Excel-Datei enthält zu viele ZIP-Einträge (höchstens {0})."
  },
  "Geen rechten voor {0}": {
    "en": "No permission for {0}",
    "de": "Keine Berechtigung für {0}"
  },
  "Geen resource": {
    "en": "No resource",
    "de": "Keine Ressource"
  },
  "Geopend vanuit {0}": {
    "en": "Opened from {0}",
    "de": "Geöffnet aus {0}"
  },
  "Gereedschap": {
    "en": "Tools",
    "de": "Werkzeuge"
  },
  "Geselecteerde rijen binnen filters ({0})": {
    "en": "Selected rows within filters ({0})",
    "de": "Ausgewählte Zeilen innerhalb der Filter ({0})"
  },
  "Header op rij {0}. {1} importeerbare projectregels gevonden.": {
    "en": "Header on row {0}. {1} importable project rows found.",
    "de": "Kopfzeile in Zeile {0}. {1} importierbare Projektzeilen gefunden."
  },
  "Herstel alle datumuitzonderingen in {0} naar het ingestelde weekpatroon{1}. Andere jaren blijven behouden.": {
    "en": "Reset all date exceptions in {0} to the configured weekly pattern{1}. Other years are retained.",
    "de": "Alle Datumausnahmen in {0} auf das eingestellte Wochenmuster zurücksetzen{1}. Andere Jahre bleiben erhalten."
  },
  "Herstelbeveiliging actief: minimaal {0} actieve of herstelbare projecten.": {
    "en": "Recovery protection active: at least {0} active or recoverable projects.",
    "de": "Wiederherstellungsschutz aktiv: mindestens {0} aktive oder wiederherstellbare Projekte."
  },
  "Het totaal kan niet lager zijn dan {0} uur: dat deel is vergrendeld of alleen leesbaar.": {
    "en": "The total cannot be below {0} hours: that portion is locked or read-only.",
    "de": "Die Summe darf nicht unter {0} Stunden liegen: Dieser Anteil ist gesperrt oder schreibgeschützt."
  },
  "Hierbij verdwijnen {0} taak-/faseregels en {1} gekoppelde regels uit de actieve planning. Projectgegevens, planning, uren en gekoppelde ritten blijven samen beschikbaar onder Verwijderde projecten.": {
    "en": "This removes {0} task/phase rows and {1} linked rows from the active planning. Project details, planning, hours and linked trips remain available together under Deleted projects.",
    "de": "Dabei werden {0} Aufgaben-/Phasenzeilen und {1} verknüpfte Zeilen aus der aktiven Planung entfernt. Projektdaten, Planung, Stunden und verknüpfte Fahrten bleiben gemeinsam unter Gelöschte Projekte verfügbar."
  },
  "Huidige datum: {0}": {
    "en": "Current date: {0}",
    "de": "Aktuelles Datum: {0}"
  },
  "Identiteit laden mislukt ({0}).": {
    "en": "Loading identity failed ({0}).",
    "de": "Identität konnte nicht geladen werden ({0})."
  },
  "In behandeling": {
    "en": "In progress",
    "de": "In Bearbeitung"
  },
  "In uitvoering: {0}%": {
    "en": "In progress: {0}%",
    "de": "In Bearbeitung: {0}%"
  },
  "Januari": {
    "en": "January",
    "de": "Januar"
  },
  "Koppel “{0}” aan de geselecteerde projecten. Bestaande taken blijven behouden; de gekozen template wordt gebruikt bij het genereren van fasen.": {
    "en": "Link “{0}” to the selected projects. Existing tasks are retained; the selected template is used when generating phases.",
    "de": "Verknüpfen Sie „{0}“ mit den ausgewählten Projekten. Bestehende Aufgaben bleiben erhalten; die gewählte Vorlage wird beim Erzeugen der Phasen verwendet."
  },
  "Licht": {
    "en": "Light",
    "de": "Hell"
  },
  "Locatie": {
    "en": "Location",
    "de": "Standort"
  },
  "Maandag": {
    "en": "Monday",
    "de": "Montag"
  },
  "Mapping": {
    "en": "Mapping",
    "de": "Zuordnung"
  },
  "Materieel": {
    "en": "Equipment",
    "de": "Geräte"
  },
  "Medewerkers uitnodigen": {
    "en": "Invite employees",
    "de": "Mitarbeiter einladen"
  },
  "Nederlands": {
    "en": "Nederlands",
    "de": "Nederlands"
  },
  "Niet-ondersteunde ZIP-compressie ({0}).": {
    "en": "Unsupported ZIP compression ({0}).",
    "de": "Nicht unterstützte ZIP-Komprimierung ({0})."
  },
  "Ongeldig ZIP-lokaalblok: {0}": {
    "en": "Invalid local ZIP block: {0}",
    "de": "Ungültiger lokaler ZIP-Block: {0}"
  },
  "Ongeldig bestandstype. Toegestaan: {0}.": {
    "en": "Invalid file type. Allowed: {0}.",
    "de": "Ungültiger Dateityp. Zulässig: {0}."
  },
  "Opgelost": {
    "en": "Resolved",
    "de": "Gelöst"
  },
  "Opslaan geblokkeerd: {0}": {
    "en": "Saving blocked: {0}",
    "de": "Speichern blockiert: {0}"
  },
  "Opstartstatus: {0} Gegevensbron: {1} Projecten: {2} Gantt-taken: {3} Opstartduur: {4} ms Aangemeld: {5} Laatste gedeelde versie: {6}": {
    "en": "Startup status: {0} Data source: {1} Projects: {2} Gantt tasks: {3} Startup duration: {4} ms Signed in: {5} Latest shared version: {6}",
    "de": "Startstatus: {0} Datenquelle: {1} Projekte: {2} Gantt-Aufgaben: {3} Startdauer: {4} ms Angemeldet: {5} Letzte gemeinsame Version: {6}"
  },
  "Personeelscapaciteit · {0}": {
    "en": "Staff capacity · {0}",
    "de": "Personalkapazität · {0}"
  },
  "Planner": {
    "en": "Planner",
    "de": "Planer"
  },
  "Planning opgeslagen.": {
    "en": "Planning saved.",
    "de": "Planung gespeichert."
  },
  "Planning wijzigen": {
    "en": "Edit planning",
    "de": "Planung bearbeiten"
  },
  "Planning wissen mislukt ({0}).": {
    "en": "Clearing planning failed ({0}).",
    "de": "Planung konnte nicht geleert werden ({0})."
  },
  "Planning zien": {
    "en": "View planning",
    "de": "Planung ansehen"
  },
  "Print/export": {
    "en": "Print/export",
    "de": "Drucken/Exportieren"
  },
  "Project {0} — {1} verwijderen?": {
    "en": "Delete project {0} — {1}?",
    "de": "Projekt {0} — {1} löschen?"
  },
  "Projecten wijzigen": {
    "en": "Edit projects",
    "de": "Projekte bearbeiten"
  },
  "Projecten zien": {
    "en": "View projects",
    "de": "Projekte ansehen"
  },
  "Projectnummer \"{0}\" bestaat niet.": {
    "en": "Project number \"{0}\" does not exist.",
    "de": "Projektnummer „{0}“ existiert nicht."
  },
  "Projectnummer \"{0}\" komt meerdere keren voor. Controleer dit nummer vóór importeren.": {
    "en": "Project number \"{0}\" occurs more than once. Check this number before importing.",
    "de": "Projektnummer „{0}“ kommt mehrfach vor. Prüfen Sie diese Nummer vor dem Import."
  },
  "Projectstatus voor {0}": {
    "en": "Project status for {0}",
    "de": "Projektstatus für {0}"
  },
  "Rechten opgeslagen.": {
    "en": "Permissions saved.",
    "de": "Berechtigungen gespeichert."
  },
  "Resource \"{0}\" bestaat niet.": {
    "en": "Resource \"{0}\" does not exist.",
    "de": "Ressource „{0}“ existiert nicht."
  },
  "Resources zien": {
    "en": "View resources",
    "de": "Ressourcen ansehen"
  },
  "Revisie direct verwijderen mislukt ({0}).": {
    "en": "Deleting revision directly failed ({0}).",
    "de": "Direktes Löschen der Revision fehlgeschlagen ({0})."
  },
  "Revisie opslaan mislukt ({0}).": {
    "en": "Saving revision failed ({0}).",
    "de": "Revision konnte nicht gespeichert werden ({0})."
  },
  "Revisie verwijderen mislukt ({0}).": {
    "en": "Deleting revision failed ({0}).",
    "de": "Revision konnte nicht gelöscht werden ({0})."
  },
  "Revisie {0} als live planning herstellen? De bestaande live planning wordt overschreven, revisies blijven bewaard.": {
    "en": "Restore revision {0} as live planning? The existing live planning is overwritten; revisions are retained.",
    "de": "Revision {0} als aktuelle Planung wiederherstellen? Die vorhandene aktuelle Planung wird überschrieben; Revisionen bleiben erhalten."
  },
  "Revisie {0} definitief verwijderen?": {
    "en": "Permanently delete revision {0}?",
    "de": "Revision {0} endgültig löschen?"
  },
  "Revisie {0} geopend": {
    "en": "Revision {0} opened",
    "de": "Revision {0} geöffnet"
  },
  "Revisie {0} opgeslagen": {
    "en": "Revision {0} saved",
    "de": "Revision {0} gespeichert"
  },
  "Revisie {0} · alleen lezen": {
    "en": "Revision {0} · read only",
    "de": "Revision {0} · schreibgeschützt"
  },
  "Revisies laden mislukt ({0}).": {
    "en": "Loading revisions failed ({0}).",
    "de": "Revisionen konnten nicht geladen werden ({0})."
  },
  "Rij {0}": {
    "en": "Row {0}",
    "de": "Zeile {0}"
  },
  "Rijacties {0} (Shift+F10)": {
    "en": "Row actions {0} (Shift+F10)",
    "de": "Zeilenaktionen {0} (Umschalt+F10)"
  },
  "Rijacties {0}": {
    "en": "Row actions {0}",
    "de": "Zeilenaktionen {0}"
  },
  "Rijacties: {0}": {
    "en": "Row actions: {0}",
    "de": "Zeilenaktionen: {0}"
  },
  "Rol aangemaakt.": {
    "en": "Role created.",
    "de": "Rolle erstellt."
  },
  "Rol-ID ontbreekt.": {
    "en": "Role ID is missing.",
    "de": "Rollen-ID fehlt."
  },
  "Rollenmatrix": {
    "en": "Roles matrix",
    "de": "Rollenmatrix"
  },
  "Rolnaam opgeslagen.": {
    "en": "Role name saved.",
    "de": "Rollenname gespeichert."
  },
  "Samengevoegde planning ongeldig: {0}": {
    "en": "Merged planning is invalid: {0}",
    "de": "Zusammengeführte Planung ist ungültig: {0}"
  },
  "Scenario’s opslaan is beschikbaar voor planners en beheerders.": {
    "en": "Saving scenarios is available to planners and administrators.",
    "de": "Planer und Administratoren können Szenarien speichern."
  },
  "Selecteer en kopieer de berichttekst.": {
    "en": "Select and copy the message text.",
    "de": "Wählen und kopieren Sie den Nachrichtentext."
  },
  "Sessies": {
    "en": "Sessions",
    "de": "Sitzungen"
  },
  "Sla je wijzigingen eerst op voordat je het gebruikersbeheer opent.": {
    "en": "Save your changes before opening user management.",
    "de": "Speichern Sie Ihre Änderungen, bevor Sie die Benutzerverwaltung öffnen."
  },
  "State opslaan mislukt ({0}).": {
    "en": "Saving state failed ({0}).",
    "de": "Datenstand konnte nicht gespeichert werden ({0})."
  },
  "Taak plannen · {0}": {
    "en": "Schedule task · {0}",
    "de": "Aufgabe planen · {0}"
  },
  "Te laat: einddatum {0}, voortgang {1}%": {
    "en": "Overdue: end date {0}, progress {1}%",
    "de": "Überfällig: Enddatum {0}, Fortschritt {1}%"
  },
  "Team": {
    "en": "Team",
    "de": "Team"
  },
  "Teamleider (UserId)": {
    "en": "Team leader (UserId)",
    "de": "Teamleiter (UserId)"
  },
  "Template gekoppeld aan {0} projecten": {
    "en": "Template linked to {0} projects",
    "de": "Vorlage mit {0} Projekten verknüpft"
  },
  "Token ingetrokken.": {
    "en": "Token revoked.",
    "de": "Token widerrufen."
  },
  "U mag alleen binnen uw toegewezen afdeling plannen.": {
    "en": "You may only schedule within your assigned department.",
    "de": "Sie dürfen nur innerhalb Ihrer zugewiesenen Abteilung planen."
  },
  "Uitgenodigd": {
    "en": "Invited",
    "de": "Eingeladen"
  },
  "Uitgepakte grootte klopt niet voor {0}.": {
    "en": "Unpacked size does not match for {0}.",
    "de": "Entpackte Größe stimmt bei {0} nicht überein."
  },
  "Vast": {
    "en": "Fixed",
    "de": "Fest"
  },
  "Verloopt": {
    "en": "Expires",
    "de": "Läuft ab"
  },
  "Verschillen bekijken ({0})": {
    "en": "View differences ({0})",
    "de": "Differenzen ansehen ({0})"
  },
  "Volgende {0}": {
    "en": "Next {0}",
    "de": "Nächste {0}"
  },
  "Vorige {0}": {
    "en": "Previous {0}",
    "de": "Vorherige {0}"
  },
  "Vraag een beheerder om deze medewerker toegang te geven.": {
    "en": "Ask an administrator to grant access to this employee.",
    "de": "Bitten Sie einen Administrator, diesem Mitarbeiter Zugriff zu gewähren."
  },
  "Vul naam, e-mailadres en afdeling in.": {
    "en": "Enter a name, email address and department.",
    "de": "Geben Sie Name, E-Mail-Adresse und Abteilung ein."
  },
  "WHY · {0} · {1}": {
    "en": "Reason · {0} · {1}",
    "de": "Begründung · {0} · {1}"
  },
  "Waarde": {
    "en": "Value",
    "de": "Wert"
  },
  "Wacht op tekening": {
    "en": "Waiting for drawing",
    "de": "Wartet auf Zeichnung"
  },
  "Week {0} - {1} • {2}": {
    "en": "Week {0} - {1} • {2}",
    "de": "Woche {0} - {1} • {2}"
  },
  "Week {0} - {1}": {
    "en": "Week {0} - {1}",
    "de": "Woche {0} - {1}"
  },
  "Week {0} overgenomen": {
    "en": "Week {0} copied",
    "de": "Woche {0} übernommen"
  },
  "Weeknotitie {0} {1}": {
    "en": "Weekly note {0} {1}",
    "de": "Wochennotiz {0} {1}"
  },
  "Werk toewijzen": {
    "en": "Assign work",
    "de": "Arbeit zuweisen"
  },
  "Werkweek & kalender per medewerker": {
    "en": "Working week & calendar per employee",
    "de": "Arbeitswoche und Kalender je Mitarbeiter"
  },
  "ZIP-data valt buiten het bestand: {0}": {
    "en": "ZIP data lies outside the file: {0}",
    "de": "ZIP-Daten liegen außerhalb der Datei: {0}"
  },
  "{0} (u)": {
    "en": "{0} (h)",
    "de": "{0} (Std.)"
  },
  "{0} Typ exact: {1}": {
    "en": "{0} Type exactly: {1}",
    "de": "{0} Geben Sie exakt ein: {1}"
  },
  "{0} actieve projecten": {
    "en": "{0} active projects",
    "de": "{0} aktive Projekte"
  },
  "{0} capaciteits- of overlapconflict(en) op deze dag. {1} Toch verplaatsen?": {
    "en": "{0} capacity or overlap conflict(s) on this day. {1} Move anyway?",
    "de": "{0} Kapazitäts- oder Überschneidungskonflikte an diesem Tag. {1} Trotzdem verschieben?"
  },
  "{0} dagen terug": {
    "en": "{0} days back",
    "de": "{0} Tage zurück"
  },
  "{0} dagen vooruit": {
    "en": "{0} days forward",
    "de": "{0} Tage vor"
  },
  "{0} duurt te lang ({1} ms).": {
    "en": "{0} is taking too long ({1} ms).",
    "de": "{0} dauert zu lange ({1} ms)."
  },
  "{0} fouten, {1} waarschuwingen": {
    "en": "{0} errors, {1} warnings",
    "de": "{0} Fehler, {1} Warnungen"
  },
  "{0} geselecteerde projecten verwijderen?": {
    "en": "Delete {0} selected projects?",
    "de": "{0} ausgewählte Projekte löschen?"
  },
  "{0} geselecteerd{1}": {
    "en": "{0} selected{1}",
    "de": "{0} ausgewählt{1}"
  },
  "{0} handmatige dagcapaciteit-overrides actief.": {
    "en": "{0} manual daily capacity overrides active.",
    "de": "{0} manuelle Tageskapazitätsausnahmen aktiv."
  },
  "{0} heeft al {1} dagen geen recente terugkoppeling.": {
    "en": "{0} has had no recent feedback for {1} days.",
    "de": "{0} hat seit {1} Tagen keine aktuelle Rückmeldung."
  },
  "{0} heeft geen uren per afdeling.": {
    "en": "{0} has no hours per department.",
    "de": "{0} hat keine Stunden je Abteilung."
  },
  "{0} heeft {1} afdelingsuren maar geen Gantt-taken.": {
    "en": "{0} has {1} department hours but no Gantt tasks.",
    "de": "{0} hat {1} Abteilungsstunden, aber keine Gantt-Aufgaben."
  },
  "{0} items": {
    "en": "{0} items",
    "de": "{0} Einträge"
  },
  "{0} open": {
    "en": "{0} open",
    "de": "{0} offen"
  },
  "{0} openen": {
    "en": "Open {0}",
    "de": "{0} öffnen"
  },
  "{0} projecten in {1}": {
    "en": "{0} projects in {1}",
    "de": "{0} Projekte in {1}"
  },
  "{0} projecten verwijderen": {
    "en": "Delete {0} projects",
    "de": "{0} Projekte löschen"
  },
  "{0} projecten · CWS Planning ·": {
    "en": "{0} projects · CWS Planning ·",
    "de": "{0} Projekte · CWS Planning ·"
  },
  "{0} projecten · status {1} · {2}": {
    "en": "{0} projects · status {1} · {2}",
    "de": "{0} Projekte · Status {1} · {2}"
  },
  "{0} projecten • Alles op 1 pagina • Infinite scroll": {
    "en": "{0} projects • All on 1 page • Infinite scroll",
    "de": "{0} Projekte • Alles auf einer Seite • Fortlaufendes Scrollen"
  },
  "{0} projecten • {1} resources • {2} weken met toewijzingen": {
    "en": "{0} projects • {1} resources • {2} weeks with assignments",
    "de": "{0} Projekte • {1} Ressourcen • {2} Wochen mit Zuordnungen"
  },
  "{0} projecten": {
    "en": "{0} projects",
    "de": "{0} Projekte"
  },
  "{0} regel(s) bijgewerkt": {
    "en": "{0} row(s) updated",
    "de": "{0} Zeilen aktualisiert"
  },
  "{0} regels · Overnemen: week {1} / {2} → week {3} / {4}. Bestaande doelregels worden vervangen; Ongedaan maken blijft beschikbaar.": {
    "en": "{0} rows · Copy: week {1} / {2} → week {3} / {4}. Existing target rows are replaced; Undo remains available.",
    "de": "{0} Zeilen · Übernehmen: Woche {1} / {2} → Woche {3} / {4}. Vorhandene Zielzeilen werden ersetzt; Rückgängig bleibt verfügbar."
  },
  "{0} regels · {1} {2}": {
    "en": "{0} rows · {1} {2}",
    "de": "{0} Zeilen · {1} {2}"
  },
  "1 rij geselecteerd{0}": {
    "en": "1 row selected{0}",
    "de": "1 Zeile ausgewählt{0}"
  },
  "{0} rijen geselecteerd{1}": {
    "en": "{0} rows selected{1}",
    "de": "{0} Zeilen ausgewählt{1}"
  },
  "{0} ritten · {1} met overlappende voertuig- of chauffeursplanning": {
    "en": "{0} trips · {1} with overlapping vehicle or driver planning",
    "de": "{0} Fahrten · {1} mit überschneidender Fahrzeug- oder Fahrerplanung"
  },
  "{0} taken herberekend op werkbare dagen": {
    "en": "{0} tasks recalculated for working days",
    "de": "{0} Aufgaben auf Arbeitstage neu berechnet"
  },
  "{0} uren": {
    "en": "{0} hours",
    "de": "{0} Stunden"
  },
  "{0} uurdagen · {1} bronregels · {2}{3}": {
    "en": "{0} days with hours · {1} source rows · {2}{3}",
    "de": "{0} Tage mit Stunden · {1} Quellzeilen · {2}{3}"
  },
  "{0} van {1} projecten geselecteerd": {
    "en": "{0} of {1} projects selected",
    "de": "{0} von {1} Projekten ausgewählt"
  },
  "{0} verplaatst naar {1}{2}.": {
    "en": "{0} moved to {1}{2}.",
    "de": "{0} nach {1}{2} verschoben."
  },
  "{0} werkdag": {
    "en": "{0} working day",
    "de": "{0} Arbeitstag"
  },
  "{0} zichtbare rapportregels geëxporteerd": {
    "en": "{0} visible report rows exported",
    "de": "{0} sichtbare Berichtszeilen exportiert"
  },
  "{0} zichtbare taken · {1} totaal": {
    "en": "{0} visible tasks · {1} total",
    "de": "{0} sichtbare Aufgaben · {1} insgesamt"
  },
  "{0} {1} · {2} · {3} projecten": {
    "en": "{0} {1} · {2} · {3} projects",
    "de": "{0} {1} · {2} · {3} Projekte"
  },
  "{0} {1}: benodigd {2} u / personeelscapaciteit {3} u.": {
    "en": "{0} {1}: required {2} h / staff capacity {3} h.",
    "de": "{0} {1}: Bedarf {2} Std. / Personalkapazität {3} Std."
  },
  "{0} {1}: {2} u van {3} u.": {
    "en": "{0} {1}: {2} h of {3} h.",
    "de": "{0} {1}: {2} Std. von {3} Std."
  },
  "{0} · afdrukken": {
    "en": "{0} · print",
    "de": "{0} · drucken"
  },
  "{0} · {1} heeft geen afdeling.": {
    "en": "{0} · {1} has no department.",
    "de": "{0} · {1} hat keine Abteilung."
  },
  "{0} · {1} heeft geen resource.": {
    "en": "{0} · {1} has no resource.",
    "de": "{0} · {1} hat keine Ressource."
  },
  "{0} · {1} is verlopen en {2}% gereed.": {
    "en": "{0} · {1} is overdue and {2}% complete.",
    "de": "{0} · {1} ist überfällig und zu {2}% abgeschlossen."
  },
  "{0} · {1} · status {2}. Capaciteit en benodigd volgen de gekozen periode. Vaste projectkolommen vergelijken projectbudget en hele planning.": {
    "en": "{0} · {1} · status {2}. Capacity and demand follow the selected period. Fixed project columns compare the project budget and entire planning.",
    "de": "{0} · {1} · Status {2}. Kapazität und Bedarf folgen dem gewählten Zeitraum. Feste Projektspalten vergleichen Projektbudget und gesamte Planung."
  },
  "{0} · {1} · {2} geselecteerd": {
    "en": "{0} · {1} · {2} selected",
    "de": "{0} · {1} · {2} ausgewählt"
  },
  "{0} · {1}u · {2}": {
    "en": "{0} · {1}h · {2}",
    "de": "{0} · {1} Std. · {2}"
  },
  "{0} — {1} — {2} kB": {
    "en": "{0} — {1} — {2} kB",
    "de": "{0} — {1} — {2} kB"
  },
  "{0}–{1} van {2} dagregels{3}": {
    "en": "{0}–{1} of {2} daily rows{3}",
    "de": "{0}–{1} von {2} Tageszeilen{3}"
  },
  "· regel {0}": {
    "en": "· row {0}",
    "de": "· Zeile {0}"
  },
  "· {0} aandachtspunten": {
    "en": "· {0} issues",
    "de": "· {0} Hinweise"
  },
  "· {0} wijzigingen": {
    "en": "· {0} changes",
    "de": "· {0} Änderungen"
  },
  "• {0} geselecteerde projecten • {1} uur • {2} • {3} • Scenario {4}": {
    "en": "• {0} selected projects • {1} hours • {2} • {3} • Scenario {4}",
    "de": "• {0} ausgewählte Projekte • {1} Stunden • {2} • {3} • Szenario {4}"
  },
  "1 week marge": {
    "en": "1-week margin",
    "de": "1 Woche Rand"
  },
  "A3 landscape": {
    "en": "A3 landscape",
    "de": "A3 Querformat"
  },
  "A3 landscape + dagmatrix-printmodus": {
    "en": "A3 landscape + daily matrix print mode",
    "de": "A3 Querformat + Tagesmatrix-Druckmodus"
  },
  "Aandachtspunten totaal": {
    "en": "Total issues",
    "de": "Hinweise insgesamt"
  },
  "Attention-engine actief": {
    "en": "Attention engine active",
    "de": "Hinweisprüfung aktiv"
  },
  "Audit endpoint bereikbaar": {
    "en": "Audit endpoint reachable",
    "de": "Protokoll-Endpunkt erreichbar"
  },
  "Auto/projecturen": {
    "en": "Automatic/project hours",
    "de": "Automatisch/Projektstunden"
  },
  "Bedrijfslogo state aanwezig": {
    "en": "Company logo state present",
    "de": "Firmenlogo-Datenstand vorhanden"
  },
  "Bescherming tegen onbedoeld gegevensverlies": {
    "en": "Protection against unintended data loss",
    "de": "Schutz vor unbeabsichtigtem Datenverlust"
  },
  "Capaciteit A3 afdruk voorbereid": {
    "en": "Capacity A3 print prepared",
    "de": "Kapazitätsdruck A3 vorbereitet"
  },
  "Capaciteit kan berekenen": {
    "en": "Capacity calculation available",
    "de": "Kapazitätsberechnung verfügbar"
  },
  "Capaciteitsperiode bekend": {
    "en": "Capacity period known",
    "de": "Kapazitätszeitraum bekannt"
  },
  "Capaciteitstekorten": {
    "en": "Capacity shortages",
    "de": "Kapazitätsmängel"
  },
  "Capaciteitstekorten gecontroleerd": {
    "en": "Capacity shortages checked",
    "de": "Kapazitätsmängel geprüft"
  },
  "Compleet": {
    "en": "Complete",
    "de": "Vollständig"
  },
  "Controle nodig": {
    "en": "Review needed",
    "de": "Prüfung erforderlich"
  },
  "Dagen met geplande uren": {
    "en": "Days with scheduled hours",
    "de": "Tage mit geplanten Stunden"
  },
  "De begin- en einddatum tellen beide mee.": {
    "en": "Both the start and end dates are included.",
    "de": "Beginn und Ende werden beide eingeschlossen."
  },
  "Dezelfde datums als op het capaciteitsscherm bij het openen van deze afdruk.": {
    "en": "The same dates as on the capacity screen when opening this print.",
    "de": "Dieselben Daten wie auf dem Kapazitätsbildschirm beim Öffnen dieses Drucks."
  },
  "Gantt popupmodel compleet": {
    "en": "Gantt popup model complete",
    "de": "Gantt-Dialogmodell vollständig"
  },
  "Gantt taak-terugkoppeling mogelijk": {
    "en": "Gantt task feedback available",
    "de": "Gantt-Aufgabenrückmeldung möglich"
  },
  "Gantt-taken": {
    "en": "Gantt tasks",
    "de": "Gantt-Aufgaben"
  },
  "Gantt-taken aanwezig": {
    "en": "Gantt tasks present",
    "de": "Gantt-Aufgaben vorhanden"
  },
  "Gantt-taken zijn voortgangsbron": {
    "en": "Gantt tasks are the progress source",
    "de": "Gantt-Aufgaben sind die Fortschrittsquelle"
  },
  "Gebruiker bekend": {
    "en": "User known",
    "de": "Benutzer bekannt"
  },
  "Gedeelde versie bekend": {
    "en": "Shared version known",
    "de": "Gemeinsame Version bekannt"
  },
  "Geen ruwe c-codes in modeltekst": {
    "en": "No raw c-codes in model text",
    "de": "Keine rohen c-Codes im Modelltext"
  },
  "Geplande uren aanwezig": {
    "en": "Scheduled hours present",
    "de": "Geplante Stunden vorhanden"
  },
  "Herstelcontrole actief": {
    "en": "Recovery check active",
    "de": "Wiederherstellungsprüfung aktiv"
  },
  "Kleuren ingesteld": {
    "en": "Colours configured",
    "de": "Farben eingestellt"
  },
  "Kleurweergave veilig": {
    "en": "Colour display safe",
    "de": "Farbdarstellung sicher"
  },
  "Let op": {
    "en": "Attention",
    "de": "Beachten"
  },
  "Logo aanwezig": {
    "en": "Logo present",
    "de": "Logo vorhanden"
  },
  "Logo beschikbaar voor centrale printhelper": {
    "en": "Logo available for shared print helper",
    "de": "Logo für gemeinsame Druckfunktion verfügbar"
  },
  "Opslagstatus bekend": {
    "en": "Storage status known",
    "de": "Speicherstatus bekannt"
  },
  "Opslagstructuur actief": {
    "en": "Storage structure active",
    "de": "Speicherstruktur aktiv"
  },
  "Planning geldig": {
    "en": "Planning valid",
    "de": "Planung gültig"
  },
  "Planningstructuur": {
    "en": "Planning structure",
    "de": "Planungsstruktur"
  },
  "Printconfig Capaciteit": {
    "en": "Capacity print settings",
    "de": "Kapazitätsdruckeinstellungen"
  },
  "Printconfig Capaciteit bekend": {
    "en": "Capacity print settings known",
    "de": "Kapazitätsdruckeinstellungen bekannt"
  },
  "Printconfig Gantt": {
    "en": "Gantt print settings",
    "de": "Gantt-Druckeinstellungen"
  },
  "Printconfig Gantt bekend": {
    "en": "Gantt print settings known",
    "de": "Gantt-Druckeinstellungen bekannt"
  },
  "Projecten aanwezig": {
    "en": "Projects present",
    "de": "Projekte vorhanden"
  },
  "Projecten rood/oranje": {
    "en": "Red/orange projects",
    "de": "Rote/orange Projekte"
  },
  "Projecten zonder planning": {
    "en": "Projects without planning",
    "de": "Projekte ohne Planung"
  },
  "Projecten zonder planning gecontroleerd": {
    "en": "Projects without planning checked",
    "de": "Projekte ohne Planung geprüft"
  },
  "Projectgezondheid berekend": {
    "en": "Project health calculated",
    "de": "Projektzustand berechnet"
  },
  "Projectoverzicht voortgangspopup voorbereid": {
    "en": "Project overview progress popup prepared",
    "de": "Fortschrittsdialog der Projektübersicht vorbereitet"
  },
  "Projectvoortgang": {
    "en": "Project progress",
    "de": "Projektfortschritt"
  },
  "Recente terugkoppeling gecontroleerd": {
    "en": "Recent feedback checked",
    "de": "Aktuelle Rückmeldungen geprüft"
  },
  "Revisies state aanwezig": {
    "en": "Revisions state present",
    "de": "Revisionsdatenstand vorhanden"
  },
  "Taakbronnen aanwezig": {
    "en": "Task sources present",
    "de": "Aufgabenquellen vorhanden"
  },
  "Taakpopupvelden model": {
    "en": "Task popup fields model",
    "de": "Aufgabendialog-Feldmodell"
  },
  "Taakuren ingesteld": {
    "en": "Task hours configured",
    "de": "Aufgabenstunden eingestellt"
  },
  "Taken met kleur": {
    "en": "Tasks with colour",
    "de": "Aufgaben mit Farbe"
  },
  "Taken zonder afdeling gecontroleerd": {
    "en": "Tasks without department checked",
    "de": "Aufgaben ohne Abteilung geprüft"
  },
  "Taken zonder afdeling/resource": {
    "en": "Tasks without department/resource",
    "de": "Aufgaben ohne Abteilung/Ressource"
  },
  "Taken zonder resource gecontroleerd": {
    "en": "Tasks without resource checked",
    "de": "Aufgaben ohne Ressource geprüft"
  },
  "Vaste indeling in 29 weekkolommen, vanaf de maandag drie weken vóór de huidige week.": {
    "en": "Fixed layout of 29 weekly columns, starting on the Monday three weeks before the current week.",
    "de": "Feste Anordnung mit 29 Wochenspalten, beginnend am Montag drei Wochen vor der aktuellen Woche."
  },
  "Verbinding bereikbaar": {
    "en": "Connection reachable",
    "de": "Verbindung erreichbar"
  },
  "Verlopen taken gecontroleerd": {
    "en": "Overdue tasks checked",
    "de": "Überfällige Aufgaben geprüft"
  },
  "Voortgangshistorie": {
    "en": "Progress history",
    "de": "Fortschrittsverlauf"
  },
  "centrale printhelper actief, logo optioneel": {
    "en": "shared print helper active, logo optional",
    "de": "gemeinsame Druckfunktion aktiv, Logo optional"
  },
  "geen logo ingesteld": {
    "en": "no logo set",
    "de": "kein Logo eingestellt"
  },
  "in de gekozen afdeling": {
    "en": "in the selected department",
    "de": "in der gewählten Abteilung"
  },
  "logo ingesteld": {
    "en": "logo set",
    "de": "Logo eingestellt"
  },
  "naam/afdeling/resource/start/einde/dagen/uren/kleur/voorganger/voortgang/lock/WHY beschikbaar": {
    "en": "name/department/resource/start/end/days/hours/colour/predecessor/progress/lock/reason available",
    "de": "Name/Abteilung/Ressource/Beginn/Ende/Tage/Stunden/Farbe/Vorgänger/Fortschritt/Sperre/Begründung verfügbar"
  },
  "projectOrder {0} / projectById {1} / ganttRows {2}": {
    "en": "projectOrder {0} / projectById {1} / ganttRows {2}",
    "de": "projectOrder {0} / projectById {1} / ganttRows {2}"
  },
  "projecten": {
    "en": "projects",
    "de": "Projekte"
  },
  "projects.order/byId": {
    "en": "projects.order/byId",
    "de": "projects.order/byId"
  },
  "remote {0} projecten / {1} Gantt-rijen": {
    "en": "remote {0} projects / {1} Gantt rows",
    "de": "Server: {0} Projekte / {1} Gantt-Zeilen"
  },
  "voortgang/status/feedback per taak": {
    "en": "progress/status/feedback per task",
    "de": "Fortschritt/Status/Rückmeldung je Aufgabe"
  },
  "{0} aandachtspunten": {
    "en": "{0} issues",
    "de": "{0} Hinweise"
  },
  "{0} aandachtspunten · {1} rood · {2} oranje": {
    "en": "{0} issues · {1} red · {2} orange",
    "de": "{0} Hinweise · {1} rot · {2} orange"
  },
  "{0} afdelingen · {1} uur personeelscapaciteit · {2} uur ingepland · {3} uur verschil": {
    "en": "{0} departments · {1} hours staff capacity · {2} hours scheduled · {3} hours difference",
    "de": "{0} Abteilungen · {1} Stunden Personalkapazität · {2} Stunden geplant · {3} Stunden Differenz"
  },
  "{0} bronregels": {
    "en": "{0} source rows",
    "de": "{0} Quellzeilen"
  },
  "{0} dagen": {
    "en": "{0} days",
    "de": "{0} Tage"
  },
  "{0} projecten ouder dan 7 dagen": {
    "en": "{0} projects older than 7 days",
    "de": "{0} Projekte älter als 7 Tage"
  },
  "{0} projecten · {1} taakuren in de geselecteerde projecten": {
    "en": "{0} projects · {1} task hours in the selected projects",
    "de": "{0} Projekte · {1} Aufgabenstunden in den ausgewählten Projekten"
  },
  "{0} projecten · {1} uur ingepland in de geselecteerde projecten": {
    "en": "{0} projects · {1} hours scheduled in the selected projects",
    "de": "{0} Projekte · {1} Stunden in den ausgewählten Projekten geplant"
  },
  "{0} projecten · {1} uur {2}": {
    "en": "{0} projects · {1} hours {2}",
    "de": "{0} Projekte · {1} Stunden {2}"
  },
  "{0} resources · {1} uur ingepland": {
    "en": "{0} resources · {1} hours scheduled",
    "de": "{0} Ressourcen · {1} Stunden geplant"
  },
  "{0} revisies": {
    "en": "{0} revisions",
    "de": "{0} Revisionen"
  },
  "{0} ritten · {1} minuten rijtijd · {2} met overlap": {
    "en": "{0} trips · {1} minutes driving time · {2} with overlap",
    "de": "{0} Fahrten · {1} Minuten Fahrzeit · {2} mit Überschneidung"
  },
  "{0} rood / {1} oranje": {
    "en": "{0} red / {1} orange",
    "de": "{0} rot / {1} orange"
  },
  "{0} taken": {
    "en": "{0} tasks",
    "de": "{0} Aufgaben"
  },
  "{0} taken · {1} uur in werkvoorraad": {
    "en": "{0} tasks · {1} hours in backlog",
    "de": "{0} Aufgaben · {1} Stunden im Arbeitsvorrat"
  },
  "{0} taken/fasen": {
    "en": "{0} tasks/phases",
    "de": "{0} Aufgaben/Phasen"
  },
  "{0} taken/fasen met kleur": {
    "en": "{0} tasks/phases with colour",
    "de": "{0} Aufgaben/Phasen mit Farbe"
  },
  "{0} tekorten": {
    "en": "{0} shortages",
    "de": "{0} Engpässe"
  },
  "{0} · {1} planningregels · {2} uur": {
    "en": "{0} · {1} planning rows · {2} hours",
    "de": "{0} · {1} Planungszeilen · {2} Stunden"
  },
  "{0} · {1} projectregels": {
    "en": "{0} · {1} project rows",
    "de": "{0} · {1} Projektzeilen"
  },
  "{0} · {1}. Alle taken binnen deze selectie worden afgedrukt.": {
    "en": "{0} · {1}. All tasks within this selection are printed.",
    "de": "{0} · {1}. Alle Aufgaben innerhalb dieser Auswahl werden gedruckt."
  },
  "Beschikbare afdelingsuren": {
    "en": "Available department hours",
    "de": "Verfügbare Abteilungsstunden"
  },
  "Capaciteit − benodigd": {
    "en": "Capacity − required",
    "de": "Kapazität − Bedarf"
  },
  "Ingevulde uren in dezelfde periode": {
    "en": "Entered hours in the same period",
    "de": "Eingetragene Stunden im selben Zeitraum"
  },
  "Totaal projecten": {
    "en": "Project total",
    "de": "Projektsumme"
  },
  "Ongekoppelde bronregels": {
    "en": "Unlinked source rows",
    "de": "Nicht verknüpfte Quellzeilen"
  },
  "Capaciteit in selectie": {
    "en": "Capacity in selection",
    "de": "Kapazität in der Auswahl"
  },
  "Verschil in selectie": {
    "en": "Difference in selection",
    "de": "Differenz in der Auswahl"
  },
  "Verschil hele planning": {
    "en": "Difference across entire planning",
    "de": "Differenz der gesamten Planung"
  },
  "projectscope": {
    "en": "project scope",
    "de": "Projektbereich"
  },
  "afdelingsscope": {
    "en": "department scope",
    "de": "Abteilungsbereich"
  },
  "Week {0} · {1}": {
    "en": "Week {0} · {1}",
    "de": "Woche {0} · {1}"
  },
  "Geen resources ingericht": {
    "en": "No resources configured",
    "de": "Keine Ressourcen eingerichtet"
  },
  "Afdelingsplanning en planbord wijzigen": {
    "en": "Edit department planning and planning board",
    "de": "Abteilungsplanung und Plantafel bearbeiten"
  },
  "Bevoegdheid": {
    "en": "Permission",
    "de": "Berechtigung"
  },
  "Capaciteit wijzigen": {
    "en": "Edit capacity",
    "de": "Kapazität bearbeiten"
  },
  "Gantt wijzigen": {
    "en": "Edit Gantt",
    "de": "Gantt bearbeiten"
  },
  "Gebruikers en afdelingstoegang beheren": {
    "en": "Manage users and department access",
    "de": "Benutzer und Abteilungszugriff verwalten"
  },
  "Importeren": {
    "en": "Import",
    "de": "Importieren"
  },
  "Instellingen en afdelingen beheren": {
    "en": "Manage settings and departments",
    "de": "Einstellungen und Abteilungen verwalten"
  },
  "Projecten bekijken": {
    "en": "View projects",
    "de": "Projekte ansehen"
  },
  "Geen resultaten voor huidige filters.": {
    "en": "No results for the current filters.",
    "de": "Keine Ergebnisse für die aktuellen Filter."
  },
  "Overzicht": {
    "en": "Overview",
    "de": "Übersicht"
  },
  "Taakplanning": {
    "en": "Task planning",
    "de": "Aufgabenplanung"
  },
  "week": {
    "en": "week",
    "de": "Woche"
  },
  "alle data": {
    "en": "all data",
    "de": "alle Daten"
  },
  "Actieve taken": {
    "en": "Active tasks",
    "de": "Aktive Aufgaben"
  },
  "Capaciteit benut": {
    "en": "Capacity used",
    "de": "Genutzte Kapazität"
  },
  "Capaciteitsafwijkingen": {
    "en": "Capacity exceptions",
    "de": "Kapazitätsabweichungen"
  },
  "Capaciteitsknelpunten": {
    "en": "Capacity bottlenecks",
    "de": "Kapazitätsengpässe"
  },
  "Deze week gepland": {
    "en": "Scheduled this week",
    "de": "Diese Woche geplant"
  },
  "Geblokkeerde taken": {
    "en": "Blocked tasks",
    "de": "Blockierte Aufgaben"
  },
  "Open acties": {
    "en": "Open actions",
    "de": "Offene Aktionen"
  },
  "Open het overzicht": {
    "en": "Open overview",
    "de": "Übersicht öffnen"
  },
  "Oude terugkoppeling": {
    "en": "Old feedback",
    "de": "Alte Rückmeldungen"
  },
  "Projecten oranje": {
    "en": "Orange projects",
    "de": "Orange Projekte"
  },
  "Projecten rood": {
    "en": "Red projects",
    "de": "Rote Projekte"
  },
  "Taken verlopen": {
    "en": "Overdue tasks",
    "de": "Überfällige Aufgaben"
  },
  "Verlopen taken": {
    "en": "Overdue tasks",
    "de": "Überfällige Aufgaben"
  },
  "Zonder planning": {
    "en": "Without planning",
    "de": "Ohne Planung"
  },
  "2 weken vóór de eerste taak en 2 weken na de laatste taak": {
    "en": "2 weeks before the first task and 2 weeks after the last task",
    "de": "2 Wochen vor der ersten und 2 Wochen nach der letzten Aufgabe"
  },
  "WAARSCHUWING": {
    "en": "WARNING",
    "de": "WARNUNG"
  },
  "FOUT": {
    "en": "ERROR",
    "de": "FEHLER"
  },
  "t/m": {
    "en": "through",
    "de": "bis"
  },
  "{0} · {1} u gepland / {2} u beschikbaar": {
    "en": "{0} · {1} h scheduled / {2} h available",
    "de": "{0} · {1} Std. geplant / {2} Std. verfügbar"
  },
  "Openstaand": {
    "en": "Open",
    "de": "Offen"
  },
  "{0} u / week": {
    "en": "{0} h / week",
    "de": "{0} Std. / Woche"
  },
  "Oorspronkelijk": {
    "en": "Original",
    "de": "Ursprünglich"
  },
  "Uw wijziging": {
    "en": "Your change",
    "de": "Ihre Änderung"
  },
  "Op de server": {
    "en": "On the server",
    "de": "Auf dem Server"
  },
  "Ctrl / Cmd + K": {
    "en": "Ctrl / Cmd + K",
    "de": "Strg / Cmd + K"
  },
  "Zoeken in projecten, taken en resources": {
    "en": "Search projects, tasks and resources",
    "de": "Projekte, Aufgaben und Ressourcen durchsuchen"
  },
  "Checkbox / Ctrl-klik": {
    "en": "Checkbox / Ctrl-click",
    "de": "Kontrollkästchen / Strg-Klick"
  },
  "Eén of meerdere rijen selecteren": {
    "en": "Select one or more rows",
    "de": "Eine oder mehrere Zeilen auswählen"
  },
  "Shift-klik": {
    "en": "Shift-click",
    "de": "Umschalt-Klick"
  },
  "Een aansluitend bereik selecteren": {
    "en": "Select a contiguous range",
    "de": "Einen zusammenhängenden Bereich auswählen"
  },
  "Rechtermuisknop / ⋯ / Shift+F10": {
    "en": "Right mouse button / ⋯ / Shift+F10",
    "de": "Rechte Maustaste / ⋯ / Umschalt+F10"
  },
  "Acties bij de gekozen rij openen": {
    "en": "Open actions for the selected row",
    "de": "Aktionen für die ausgewählte Zeile öffnen"
  },
  "Scrollen / Shift + scrollen": {
    "en": "Scroll / Shift + scroll",
    "de": "Scrollen / Umschalt + Scrollen"
  },
  "Verticaal / horizontaal door de planning": {
    "en": "Move vertically / horizontally through the planning",
    "de": "Vertikal / horizontal durch die Planung bewegen"
  },
  "Escape": {
    "en": "Escape",
    "de": "Escape"
  },
  "Menu of venster sluiten": {
    "en": "Close a menu or window",
    "de": "Menü oder Fenster schließen"
  },
  "↶ Ongedaan / Opnieuw ↷": {
    "en": "↶ Undo / Redo ↷",
    "de": "↶ Rückgängig / Wiederholen ↷"
  },
  "De vorige wijziging terugnemen of opnieuw uitvoeren": {
    "en": "Undo or redo the previous change",
    "de": "Vorherige Änderung zurücknehmen oder erneut ausführen"
  },
  "Account bewerken": {
    "en": "Edit account",
    "de": "Konto bearbeiten"
  },
  "Blad {0} / {1} · regels {2}–{3} van {4}": {
    "en": "Sheet {0} / {1} · rows {2}–{3} of {4}",
    "de": "Blatt {0} / {1} · Zeilen {2}–{3} von {4}"
  },
  "Bouwplanning {0} t/m {1}": {
    "en": "Construction schedule {0} to {1}",
    "de": "Bauablaufplan {0} bis {1}"
  },
  "Bouwplanning {0} t/m {1} · {2}": {
    "en": "Construction schedule {0} to {1} · {2}",
    "de": "Bauablaufplan {0} bis {1} · {2}"
  },
  "Bron": {
    "en": "Source",
    "de": "Quelle"
  },
  "Conflict oplossen": {
    "en": "Resolve conflict",
    "de": "Konflikt lösen"
  },
  "Dagplanning {0}": {
    "en": "Daily schedule {0}",
    "de": "Tagesplanung {0}"
  },
  "Datum/tijd": {
    "en": "Date/time",
    "de": "Datum/Uhrzeit"
  },
  "Gepland / beschikbaar": {
    "en": "Planned / available",
    "de": "Geplant / verfügbar"
  },
  "Nieuwe rolbeschrijving": {
    "en": "New role description",
    "de": "Neue Rollenbeschreibung"
  },
  "Notitie / WHY / terugkoppeling": {
    "en": "Note / WHY / feedback",
    "de": "Notiz / WHY / Rückmeldung"
  },
  "Opdrachtg.: {0}": {
    "en": "Client: {0}",
    "de": "Auftraggeber: {0}"
  },
  "Rechtenoverzicht / Security test": {
    "en": "Permissions overview / security test",
    "de": "Berechtigungsübersicht / Sicherheitstest"
  },
  "Uitnodiging geregistreerd": {
    "en": "Invitation recorded",
    "de": "Einladung erfasst"
  },
  "Werkbaarheidstest": {
    "en": "Workability test",
    "de": "Arbeitstagprüfung"
  },
  "What-if scenario opgeslagen": {
    "en": "What-if scenario saved",
    "de": "Was-wäre-wenn-Szenario gespeichert"
  },
  "Revisie {0}": {
    "en": "Revision {0}",
    "de": "Revision {0}"
  },
  "Voorbeeld · niet opgeslagen": {
    "en": "Preview · not saved",
    "de": "Vorschau · nicht gespeichert"
  },
  "Voorbeeld · nog niet opgeslagen": {
    "en": "Preview · not yet saved",
    "de": "Vorschau · noch nicht gespeichert"
  },
  "{0} · {1} · {2} · {3}. Eén pagina met precies 14 kalenderdagen vóór en ná de inbegrepen taken.": {
    "en": "{0} · {1} · {2} · {3}. One page with exactly 14 calendar days before and after the included tasks.",
    "de": "{0} · {1} · {2} · {3}. Eine Seite mit genau 14 Kalendertagen vor und nach den enthaltenen Aufgaben."
  },
  "Regel": {
    "en": "Row",
    "de": "Zeile"
  },
  "Bouwkundig": {
    "en": "Construction",
    "de": "Bau"
  },
  "Live": {
    "en": "Live",
    "de": "Live"
  },
  "| Terugkoppeling: {0}": {
    "en": "| Feedback: {0}",
    "de": "| Rückmeldung: {0}"
  },
  "{0} regels · 1 planningsblad · {1} liggend · {2} t/m {3} · {4}": {
    "en": "{0} rows · 1 schedule sheet · {1} landscape · {2} to {3} · {4}",
    "de": "{0} Zeilen · 1 Planungsblatt · {1} Querformat · {2} bis {3} · {4}"
  },
  "Kleur en vorm": {
    "en": "Colour and shape",
    "de": "Farbe und Form"
  },
  "Ongedaan maken en opnieuw": {
    "en": "Undo and redo",
    "de": "Rückgängig und Wiederholen"
  },
  "Project en periode": {
    "en": "Project and period",
    "de": "Projekt und Zeitraum"
  },
  "Revisies en uitvoer": {
    "en": "Revisions and output",
    "de": "Revisionen und Ausgabe"
  },
  "Taken en fasen": {
    "en": "Tasks and phases",
    "de": "Aufgaben und Phasen"
  },
  "Versleep aan ⋮⋮ of gebruik ↑ en ↓. Taken blijven in hun fase; fasen bewegen met hun taken.": {
    "en": "Drag using ⋮⋮ or use ↑ and ↓. Tasks stay in their phase; phases move with their tasks.",
    "de": "Am Griff ⋮⋮ ziehen oder ↑ und ↓ verwenden. Aufgaben bleiben in ihrer Phase; Phasen werden mit ihren Aufgaben verschoben."
  },
  "Wijzigingen worden automatisch opgeslagen.": {
    "en": "Changes are saved automatically.",
    "de": "Änderungen werden automatisch gespeichert."
  },
  "Template {0} openen": {
    "en": "Open template {0}",
    "de": "Vorlage {0} öffnen"
  },
  "{0} verwijderen": {
    "en": "Delete {0}",
    "de": "{0} löschen"
  },
  "{0} {1} verwijderen": {
    "en": "Delete {0} {1}",
    "de": "{0} {1} löschen"
  },
  "{0} verslepen": {
    "en": "Drag {0}",
    "de": "{0} ziehen"
  },
  "{0} {1} verslepen": {
    "en": "Drag {0} {1}",
    "de": "{0} {1} ziehen"
  },
  "{0} {1} omhoog": {
    "en": "Move {0} {1} up",
    "de": "{0} {1} nach oben"
  },
  "{0} {1} omlaag": {
    "en": "Move {0} {1} down",
    "de": "{0} {1} nach unten"
  },
  "Alleen een beheerder kan standaardtaken wijzigen.": {
    "en": "Only an administrator can edit standard tasks.",
    "de": "Nur Administratoren können Standardaufgaben ändern."
  },
  "Alleen een beheerder kan templates wijzigen.": {
    "en": "Only an administrator can edit templates.",
    "de": "Nur Administratoren können Vorlagen ändern."
  },
  "Het template is niet meer beschikbaar.": {
    "en": "The template is no longer available.",
    "de": "Die Vorlage ist nicht mehr verfügbar."
  },
  "De fase is niet meer beschikbaar.": {
    "en": "The phase is no longer available.",
    "de": "Die Phase ist nicht mehr verfügbar."
  },
  "De taak is niet meer beschikbaar.": {
    "en": "The task is no longer available.",
    "de": "Die Aufgabe ist nicht mehr verfügbar."
  },
  "De taak is niet toegevoegd.": {
    "en": "The task was not added.",
    "de": "Die Aufgabe wurde nicht hinzugefügt."
  },
  "De wijziging is niet opgeslagen.": {
    "en": "The change was not saved.",
    "de": "Die Änderung wurde nicht gespeichert."
  },
  "De volgorde is niet opgeslagen.": {
    "en": "The order was not saved.",
    "de": "Die Reihenfolge wurde nicht gespeichert."
  },
  "Taak toegevoegd.": {
    "en": "Task added.",
    "de": "Aufgabe hinzugefügt."
  },
  "Templatevolgorde opgeslagen.": {
    "en": "Template order saved.",
    "de": "Vorlagenreihenfolge gespeichert."
  },
  "Fase met taken verplaatst.": {
    "en": "Phase moved with its tasks.",
    "de": "Phase mit ihren Aufgaben verschoben."
  },
  "Taakvolgorde opgeslagen.": {
    "en": "Task order saved.",
    "de": "Aufgabenreihenfolge gespeichert."
  },
  "{0} verwijzing(en) naar verwijderde taken zijn verwijderd.": {
    "en": "{0} reference(s) to deleted tasks were removed.",
    "de": "{0} Verweis(e) auf gelöschte Aufgaben wurden entfernt."
  },
  "Geen andere taken beschikbaar": {
    "en": "No other tasks available",
    "de": "Keine weiteren Aufgaben verfügbar"
  },
  "Kies de voorgangers, ook als deze lager in de lijst staan. Bestaande relatietypen en verschuivingen blijven behouden. Een nieuwe koppeling gebruikt einde-begin (FS).": {
    "en": "Choose predecessors, including tasks further down the list. Existing relationship types and offsets are retained. A new dependency uses finish-to-start (FS).",
    "de": "Wählen Sie Vorgänger aus, auch wenn sie weiter unten in der Liste stehen. Vorhandene Beziehungstypen und Zeitabstände bleiben erhalten. Neue Abhängigkeiten verwenden Ende-Anfang (FS)."
  },
  "De huidige voorgangers van deze taak zijn niet eenduidig. Kies de juiste taken opnieuw om de koppeling te herstellen.": {
    "en": "The current predecessors of this task are ambiguous. Select the correct tasks again to repair the dependency.",
    "de": "Die aktuellen Vorgänger dieser Aufgabe sind nicht eindeutig. Wählen Sie die richtigen Aufgaben erneut aus, um die Verknüpfung zu reparieren."
  },
  "Voorgangers opgeslagen.": {
    "en": "Predecessors saved.",
    "de": "Vorgänger gespeichert."
  },
  "Taak toevoegen aan fase {0}": {
    "en": "Add task to phase {0}",
    "de": "Aufgabe zu Phase {0} hinzufügen"
  },
  "Balkvorm regel {0}": {
    "en": "Bar shape for row {0}",
    "de": "Balkenform für Zeile {0}"
  },
  "Balkvorm": {
    "en": "Bar shape",
    "de": "Balkenform"
  },
  "Afgerond": {
    "en": "Rounded",
    "de": "Abgerundet"
  },
  "Rechthoek": {
    "en": "Rectangle",
    "de": "Rechteck"
  },
  "Capsule": {
    "en": "Capsule",
    "de": "Kapselform"
  },
  "Vorm": {
    "en": "Shape",
    "de": "Form"
  },
  "Fase “{0}” met {1} taken verwijderen uit dit template?\n\nVerwijzingen naar deze taken worden ook verwijderd. Bestaande projectplanningen blijven behouden.": {
    "en": "Delete phase “{0}” and its {1} tasks from this template?\n\nReferences to these tasks will also be removed. Existing project schedules are retained.",
    "de": "Phase „{0}“ mit {1} Aufgaben aus dieser Vorlage löschen?\n\nVerweise auf diese Aufgaben werden ebenfalls entfernt. Bestehende Projektpläne bleiben erhalten."
  },
  "Taak “{0}” verwijderen uit dit template?\n\nVerwijzingen naar deze taak worden ook verwijderd. Bestaande projectplanningen blijven behouden.": {
    "en": "Delete task “{0}” from this template?\n\nReferences to this task will also be removed. Existing project schedules are retained.",
    "de": "Aufgabe „{0}“ aus dieser Vorlage löschen?\n\nVerweise auf diese Aufgabe werden ebenfalls entfernt. Bestehende Projektpläne bleiben erhalten."
  },
  "Fase en bijbehorende taken verwijderd.": {
    "en": "Phase and its tasks deleted.",
    "de": "Phase und zugehörige Aufgaben gelöscht."
  },
  "Taak verwijderd.": {
    "en": "Task deleted.",
    "de": "Aufgabe gelöscht."
  },
  "Voorganger “{0}” is niet eenduidig. Kies eerst de juiste taak.": {
    "en": "Predecessor “{0}” is ambiguous. Select the correct task first.",
    "de": "Vorgänger „{0}“ ist nicht eindeutig. Wählen Sie zuerst die richtige Aufgabe."
  },
  "Voorganger “{0}” ontbreekt. Herstel deze koppeling eerst.": {
    "en": "Predecessor “{0}” is missing. Repair this dependency first.",
    "de": "Vorgänger „{0}“ fehlt. Reparieren Sie zuerst diese Verknüpfung."
  },
  "Taak “{0}” heeft tegenstrijdige voorgangers. Herstel deze koppeling eerst.": {
    "en": "Task “{0}” has conflicting predecessors. Repair this dependency first.",
    "de": "Aufgabe „{0}“ hat widersprüchliche Vorgänger. Reparieren Sie zuerst diese Verknüpfung."
  },
  "Taak “{0}”: {1}": {
    "en": "Task “{0}”: {1}",
    "de": "Aufgabe „{0}“: {1}"
  },
  "Voorganger “{0}” ontbreekt.": {
    "en": "Predecessor “{0}” is missing.",
    "de": "Vorgänger „{0}“ fehlt."
  },
  "Deze koppeling maakt een cirkel in de voorgangers. De wijziging is niet opgeslagen.": {
    "en": "This dependency creates a cycle among predecessors. The change was not saved.",
    "de": "Diese Verknüpfung erzeugt einen Zyklus in den Vorgängern. Die Änderung wurde nicht gespeichert."
  },
  "Deze verplaatsing is niet meer beschikbaar.": {
    "en": "This move is no longer available.",
    "de": "Diese Verschiebung ist nicht mehr verfügbar."
  },
  "Onbekende templatebewerking.": {
    "en": "Unknown template action.",
    "de": "Unbekannte Vorlagenaktion."
  },
  "Template controleren": {
    "en": "Check template",
    "de": "Vorlage prüfen"
  },
  "Voorganger \"{0}\" is niet eenduidig in de template. Geef de taken een unieke ID.": {
    "en": "Predecessor \"{0}\" is ambiguous in the template. Give each task a unique ID.",
    "de": "Vorgänger „{0}“ ist in der Vorlage nicht eindeutig. Geben Sie jeder Aufgabe eine eindeutige ID."
  },
  "Voorganger \"{0}\" ontbreekt in de template.": {
    "en": "Predecessor \"{0}\" is missing from the template.",
    "de": "Vorgänger „{0}“ fehlt in der Vorlage."
  },
  "Ongeldige vaste datum bij \"{0}\". Controleer start en einde in de template.": {
    "en": "Invalid fixed date for \"{0}\". Check the start and end dates in the template.",
    "de": "Ungültiges festes Datum bei „{0}“. Prüfen Sie Anfang und Ende in der Vorlage."
  },
  "Taak \"{0}\" kan niet worden ingepland: {1}": {
    "en": "Task \"{0}\" cannot be scheduled: {1}",
    "de": "Aufgabe „{0}“ kann nicht eingeplant werden: {1}"
  },
  "Vaste datum van \"{0}\" valt buiten de werkbare kalender. Pas de template of kalender aan.": {
    "en": "The fixed date for \"{0}\" falls outside the working calendar. Update the template or calendar.",
    "de": "Das feste Datum von „{0}“ liegt außerhalb des Arbeitskalenders. Passen Sie die Vorlage oder den Kalender an."
  },
  "Vaste datum van \"{0}\" past niet bij de voorgangers. Pas de datum of relatie in de template aan; de planning is niet gewijzigd.": {
    "en": "The fixed date for \"{0}\" conflicts with its predecessors. Update the date or dependency in the template; the schedule was not changed.",
    "de": "Das feste Datum von „{0}“ passt nicht zu den Vorgängern. Passen Sie das Datum oder die Beziehung in der Vorlage an; der Plan wurde nicht geändert."
  },
  "Vink de gewenste taken aan. De regelvolgorde verandert de afhankelijkheden niet. Ongeldige of circulaire koppelingen worden bij opslaan geweigerd.": {
    "en": "Select the required tasks. Row order does not change dependencies. Invalid or circular dependencies are rejected when saving.",
    "de": "Markieren Sie die gewünschten Aufgaben. Die Zeilenreihenfolge ändert die Abhängigkeiten nicht. Ungültige oder zyklische Verknüpfungen werden beim Speichern abgelehnt."
  },
  "Meerdere voorgangers mogelijk. Kies per taak de relatie en de verschuiving in werkdagen.": {
    "en": "Multiple predecessors are supported. Choose the relationship and offset in working days for each task.",
    "de": "Mehrere Vorgänger sind möglich. Wählen Sie für jede Aufgabe die Beziehung und den Abstand in Arbeitstagen."
  },
  "De vorm verandert alleen de weergave. Fasen en mijlpalen behouden hun vaste vorm.": {
    "en": "The shape changes only the display. Phases and milestones keep their fixed shape.",
    "de": "Die Form ändert nur die Darstellung. Phasen und Meilensteine behalten ihre feste Form."
  },
  "Controleer de template voordat je de planning afdrukt.": {
    "en": "Check the template before printing the schedule.",
    "de": "Prüfen Sie die Vorlage, bevor Sie den Plan drucken."
  },
  "{0} · {1} als voorganger": {
    "en": "{0} · {1} as predecessor",
    "de": "{0} · {1} als Vorgänger"
  },
  "Selecteren": {
    "en": "Select",
    "de": "Auswählen"
  },
  "Omhoog": {
    "en": "Move up",
    "de": "Nach oben"
  },
  "Omlaag": {
    "en": "Move down",
    "de": "Nach unten"
  },
  "+ Werknemer": {
    "en": "+ Employee",
    "de": "+ Mitarbeiter"
  },
  "Werknemers per afdeling": {
    "en": "Employees by department",
    "de": "Mitarbeiter nach Abteilung"
  },
  "Niet-actieve afdelingen": {
    "en": "Inactive departments",
    "de": "Inaktive Abteilungen"
  },
  "E-mail (optioneel)": {
    "en": "Email (optional)",
    "de": "E-Mail (optional)"
  },
  "Uren per werkdag": {
    "en": "Hours per working day",
    "de": "Stunden pro Arbeitstag"
  },
  "{0} (uren)": {
    "en": "{0} (hours)",
    "de": "{0} (Stunden)"
  },
  "Totaal per week": {
    "en": "Total per week",
    "de": "Summe pro Woche"
  },
  "{0} uur": {
    "en": "{0} hours",
    "de": "{0} Stunden"
  },
  "Deze afdeling is niet meer actief. Kies een andere afdeling.": {
    "en": "This department is no longer active. Choose another department.",
    "de": "Diese Abteilung ist nicht mehr aktiv. Wählen Sie eine andere Abteilung."
  },
  "Vul per dag een aantal uren tussen 0 en 24 in.": {
    "en": "Enter between 0 and 24 hours for each day.",
    "de": "Geben Sie für jeden Tag zwischen 0 und 24 Stunden ein."
  },
  "De werknemer staat in het overzicht, maar is nog niet gedeeld opgeslagen. Probeer opnieuw op te slaan.": {
    "en": "The employee is in the overview, but the shared save is still pending. Try saving again.",
    "de": "Der Mitarbeiter steht in der Übersicht, wurde aber noch nicht gemeinsam gespeichert. Versuchen Sie das Speichern erneut."
  },
  "Werknemer opgeslagen": {
    "en": "Employee saved",
    "de": "Mitarbeiter gespeichert"
  },
  "Werknemer toevoegen": {
    "en": "Add employee",
    "de": "Mitarbeiter hinzufügen"
  },
  "Vul de gegevens in en sla de werknemer op.": {
    "en": "Enter the details and save the employee.",
    "de": "Geben Sie die Daten ein und speichern Sie den Mitarbeiter."
  },
  "Het bedrijfslogo kon niet worden geladen. Probeer opnieuw.": {
    "en": "The company logo could not be loaded. Please try again.",
    "de": "Das Firmenlogo konnte nicht geladen werden. Versuchen Sie es erneut."
  },
  "Kies een PNG, JPG of WebP van maximaal 2 MB.": {
    "en": "Choose a PNG, JPG or WebP file up to 2 MB.",
    "de": "Wählen Sie eine PNG-, JPG- oder WebP-Datei bis 2 MB."
  },
  "Het bedrijfslogo is gewijzigd. Open de afdruk opnieuw.": {
    "en": "The company logo has changed. Open the print preview again.",
    "de": "Das Firmenlogo wurde geändert. Öffnen Sie die Druckvorschau erneut."
  },
  "Bedrijfslogo opslaan is niet gelukt. Probeer opnieuw.": {
    "en": "The company logo could not be saved. Please try again.",
    "de": "Das Firmenlogo konnte nicht gespeichert werden. Versuchen Sie es erneut."
  },
  "Logo laden…": {
    "en": "Loading logo…",
    "de": "Logo wird geladen…"
  },
  "Dit bedrijfslogo verschijnt op de planning en de rapporten.": {
    "en": "This company logo appears on the schedule and reports.",
    "de": "Dieses Firmenlogo erscheint auf der Planung und den Berichten."
  },
  "De afbeelding kon niet worden geopend. Kies een geldig PNG-, JPG- of WebP-bestand.": {
    "en": "The image could not be opened. Choose a valid PNG, JPG or WebP file.",
    "de": "Das Bild konnte nicht geöffnet werden. Wählen Sie eine gültige PNG-, JPG- oder WebP-Datei."
  },
  "Kies een PNG, JPG of WebP van maximaal 3 MB.": {
    "en": "Choose a PNG, JPG or WebP file up to 3 MB.",
    "de": "Wählen Sie eine PNG-, JPG- oder WebP-Datei bis 3 MB."
  },
  "Het logo is nog niet volledig gesynchroniseerd. Controleer de opslagmelding.": {
    "en": "The logo is not fully synchronized yet. Check the save status.",
    "de": "Das Logo ist noch nicht vollständig synchronisiert. Prüfen Sie den Speicherstatus."
  },
  "PNG, JPG of WebP. Maximaal 3 MB bronbestand; het logo wordt automatisch passend verkleind en op de rapporten opgenomen.": {
    "en": "PNG, JPG or WebP. Source file up to 3 MB; the logo is automatically resized to fit and included in reports.",
    "de": "PNG, JPG oder WebP. Quelldatei bis 3 MB; das Logo wird automatisch passend verkleinert und in Berichte aufgenommen."
  }

});
})();
