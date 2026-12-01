# Instellingen en kalenders — R02-controle

## Herstelpunt vóór deze wijzigingsronde

De actieve release `b5215c067244d1f348171f7d6231168754d9ef99` en productiegegevens zijn vóór bronwijzigingen veiliggesteld in:

`C:\CWS_Backups\Planning\20261201_130609_voor_status_en_pdf_controle`

Het bron- en bouwarchief bevat 264 gecontroleerde bestanden. De volledige SQL-export is onafhankelijk in SQLite hersteld: `integrity_check = ok`, geen foreign-keyfouten. De bijbehorende actuele state, versie 3736, is bytegelijk aan de uit de SQL-herstelkopie gereconstrueerde state; manifest, 18 chunks en commitchecksum stemmen overeen. De bestaande 128 projecten, 93 Gantt-projectmodellen en 1004 Gantt-regels zijn opgenomen. De eerdere herstelpunten zijn behouden.

De bestaande productie-instelling heeft **alle zeven weekdagen werkbaar**, met 38 datumuitzonderingen. Deze instelling verklaart waarom een bestaande taak op zondag kan beginnen. Deze wijzigingsronde zet de bestaande werkweek niet stil terug naar maandag–vrijdag.

## Kalendercontract

Alle betrokken planningsschermen kunnen dezelfde, alleen lezende kalenderhelpers gebruiken:

```js
CWS.calendar.isNonWorkingDate(state, '2026-12-13');
CWS.calendar.isEmployeeNonWorkingDate(state, employee, '2026-12-13');
CWS.calendar.workweek(state);          // ISO-weekdagen 1…7: true = werkbaar
CWS.calendar.employeeWorkweek(state, employee);
```

Voor bedrijfsdatums geldt: canonieke datumuitzondering, daarna de bestaande oudere datumuitzondering, daarna de datumtabel (zowel expliciet werkbaar als niet-werkbaar), vervolgens het canonieke weekpatroon, het oudere weekpatroon en ten slotte maandag–vrijdag als ontbrekende standaard. De oudere datumbooleans hebben een andere betekenis; de helper zet die om zonder de brongegevens te herschrijven. Een bedrijfssluiting blijft ook voor medewerkers een sluiting. Een datum zonder geldige kalenderdatum is niet planbaar.

De twee weekendinstellingen zijn onafhankelijk:

- **Weekenden markeren** gebruikt `settings.preferences.ganttHighlightWeekends`; ontbreken betekent aan.
- **Weekenden niet planbaar** zet zaterdag en zondag in `settings.calendar.workweek` uit of aan. Een verschil tussen zaterdag en zondag verschijnt als gemengde checkbox. Datumuitzonderingen blijven gelden.

De medewerkerkalender opent de bestaande `ui.selectedEmployeeId`, zodat de resourceknop de juiste medewerker toont. Uren per weekdag en werkbaarheid zijn afzonderlijke gegevens: een werkbare dag kan nul beschikbare uren hebben. Weekstart is een weergavevoorkeur; ISO-weeknummers en bestaande datums veranderen niet.

## Afzonderlijke schermen en bediening

De catalogus bevat 30 rechtstreekse bestemmingen en behoudt daarnaast het venster voor een eigen item. De tabellen en hun oorspronkelijke velden blijven beschikbaar. De onderstaande controles verwijzen naar de afzonderlijke afbeeldingen in de lokale auditmap `settings_audit/screenshots` en naar de ontwerpboekpagina’s, niet naar een algemene schermaanduiding.

| Scherm of venster | PDF | Controle en resultaat |
|---|---:|---|
| Instellingen hoofdscherm | 60 | Bedrijfsnaam, werkweek, weekendmarkering, weekendplanning, dichtheid en planningweergave; openen schrijft niets |
| Bedrijf | 61, 124 | Toevoegen, inline bewerken, CSV, herladen, verwijderen; andere bedrijfsgegevens blijven staan |
| Profiel | 61, 124 | Volledige recordcyclus en CSV |
| Bedrijfslogo | 61, 126 | Werkelijke bestandsupload, preview, opslaan, herladen en verwijderen; bedrijfsnaam behouden |
| Algemeen | 62, 125 | Voorkeurformulier plus alle oorspronkelijke records; recordcyclus en CSV; weekstart werkt in kalender |
| Weergave | 62, 125 | Thema, dichtheid, raster, preview; opgeslagen voorkeuren en oorspronkelijke records behouden |
| Afdelingen | 63, 124 | Recordcyclus, CSV, centrale kleurkeuze met zichtbaar kleurvlak en kleurnaam; bestaande eigen kleur blijft behouden |
| Templates, fasen en taken | 64, 126 | Nieuw template, naam, fase, taak, voorgangerdialoog, herladen en verwijderen; ander template en eigen kleuren behouden |
| Medewerkers | 65, 124 | Recordcyclus en CSV; uren van alle zeven dagen blijven beschikbaar |
| Medewerkerwerkweek en jaarkalender | 66, 126 | Juiste medewerkerselectie, weekpatroon, datumuitzondering, bedrijfssluiting, terugnavigatie |
| Bedrijfskalender | 67, 126 | Twaalf maanden, werkdagtoggle, gemengde weekenden, datumuitzonderingen, behoud bij herladen |
| Niet-werkbare datumtabel | 68, 124 | Recordcyclus en CSV; expliciet `Werkdag? = ja` werkt daadwerkelijk door in kalender |
| Tabellenoverzicht | 69 | Alle 16 standaardtabellen en 14 aanvullende bestemmingen afzonderlijk geopend zonder statewijziging |
| Nieuw item / item bewerken | 69, 126 | Toevoegen, omschrijving en naam wijzigen, herladen, verwijderen; knop ook bij 1280×720 bereikbaar |
| Kolommenbeheertabel | 70, 124 | Volledige recordcyclus en CSV |
| Kolommendialoog | 71 | Zoeken, leegmaken, kolom verbergen, label aanpassen en opnieuw openen na herladen |
| Klantportaalrecords | 72, 125 | Recordcyclus en CSV; registratie is geen bewijs van een verstuurde uitnodiging |
| Gebruikers en toegangsrechten | 72, 125 | Route naar het echte accountbeheer; autorisatie blijft bij de serveridentiteit |
| Teams | 72, 125 | Recordcyclus en CSV; bestaande teamleiderverwijzing behouden |
| Projectcategorieën | 72, 125 | Recordcyclus en CSV |
| Labels | 72, 126 | Recordcyclus en CSV; eigen kleur niet vervangen bij openen |
| Import/exportprofielen | 73, 124 | Recordcyclus en CSV; alle oorspronkelijke velden behouden |
| Integraties | 73, 124 | Recordcyclus en CSV; expliciete uitleg dat een endpointregistratie geen verbinding activeert |
| Beveiligingsrecords | 73, 125 | Recordcyclus en CSV; expliciete uitleg dat deze registratie de identiteitsprovider niet wijzigt |
| Rollenmetadata | 74, 124 | Recordcyclus en CSV; onderscheid met echte accountrechten |
| Oud rollenvenster | 43, 126 | Rol aanmaken, naam opslaan, herladen en verwijderen; knoppen worden na de markup verbonden |
| Uurtypen | 75, 124 | Recordcyclus en CSV; factor en standaardwaarde als getal/boolean bewaard |
| Status en voortgang | 75, 124 | Recordcyclus en CSV; expliciet herstel naar drie projectstatussen bewaart oude metadata en taakstatussen |
| Projecteigenschappen | 75, 125 | Recordcyclus en CSV |
| Opdrachtgevers | 76, 125 | Recordcyclus en CSV |
| Contactpersonen | 76, 125 | Recordcyclus en CSV; zowel bestaande `company`- als `client`-velden behouden |
| Adressen | 76, 125 | Recordcyclus en CSV |
| Auditlog | 58, 126 | Openen, echte CSV-download, sluiten; geen automatische initialisatiewijziging |
| Databeheer | 58, 126 | Venster en bestaande import/demo/leegmaakroutes behouden; destructieve acties niet op productie uitgevoerd |

## Opgeloste concrete fouten

Het openen van instellingen, tabellen, templates, rollen en kalenders maakt geen verborgen standaardrecords of opslagverzoeken meer aan. De dataset-, rollen- en auditknoppen werden voorheen verbonden voordat hun HTML bestond; hun bediening wordt nu na het laden van de markup verbonden. Auditexport gebruikt de bestaande CSV-downloadfunctie. De oude vaste hoogte van het tabellenoverzicht kon eigen items buiten het klikbare gebied duwen; het overzicht groeit nu met de inhoud.

De gedeelde kalender negeert niet langer een expliciet werkbare zaterdag of zondag. De canonieke bedrijfskalender, medewerkerkalender en het capaciteitsmodel lezen dezelfde datumuitkomst. Een reset van jaaruitzonderingen raakt alleen het gekozen jaar. Kalenders behouden alle bestaande datumuitzonderingen tijdens het openen en tijdens wijzigingen aan de weekendinstelling.

Kleurselectors tonen een echt kleurvlak en een naam. Bestaande onbekende hexkleuren blijven als `Eigen kleur` selecteerbaar; openen vertaalt ze niet naar een standaardkleur. De gedeelde `UI.colorPalette` en `UI.enhanceColorSelect` worden gebruikt voor instellingen en Gantt.

## Reikwijdte en eerlijke grenzen

Thema, raster, tabeldichtheid, weekstart en weekendmarkering hebben werkende consumenten. Taal, tijdzone en datumformaat blijven opgeslagen voorkeurgegevens; er is geen volledige appvertaling of algemene datumformatterlaag toegevoegd. Bestaande plandatums worden niet opnieuw geïnterpreteerd.

Integraties, beveiligingsregistraties, import/exportprofielen en portalrecords blijven oorspronkelijke metadata. Deze controle activeert geen externe endpoint, wijzigt geen 2FA bij Cloudflare en verstuurt geen e-mail. Echte gebruikersrechten worden in de afzonderlijke servergestuurde gebruikersmodule beheerd. Het oude rollenvenster blijft voor bestaande gegevens beschikbaar en verleent geen nieuwe serverrechten.

De template-knop voor toepassen op projecten behoudt de bestaande projectselectie; de lokale CRUD-test maakt en verwijdert een apart template en bewijst dat het bestaande template behouden blijft. Een destructieve demo- of leegmaakactie is niet op de echte database getest.

## Testbewijs

- `tests/release/unit/calendar-r02.test.mjs`: vijf gerichte tests voor bestaande alle-dagenpatronen, leeszuiverheid, datumprioriteit, medewerkerregels, ongeldige datums en capaciteitsdelegatie.
- `tests/release/e2e/settings-complete-r02.spec.js`: afzonderlijke browserchecks voor de catalogus, alle 16 tabellen, zes aanvullende datasets, voorkeuren, kleuren, statusmetadata, kalenders, resourcecontext, kolommen, rollen, auditexport, templates, eigen items en logo.
- De lokale controles gebruiken een aparte fixture-API op poort 8792. Source-response-overlay is uitsluitend een testoptie; de releasecontrole bouwt en test de echte distributie opnieuw. Geen productierecord is voor deze instellingencontroles gewijzigd.

De PDF-afbeeldingen zijn afzonderlijk opgeslagen met namen `p60-settings-home`, `p61-logo-uploaded`, `p62-algemeen`, `p62-weergave`, `p63-department-color-list`, `p64-template-predecessor-dialog`, `p66-werkweek`, `p67-bedrijfskalender`, `p69-settings-catalog` en `p71-column-dialog`, naast de afbeeldingen per tabel en per aanvullende bestemming.
