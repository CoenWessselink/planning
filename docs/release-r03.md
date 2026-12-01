# R03 — projectstatus, Gantt en individuele schermcontrole

## Doel en uitgangspunt

Deze correctieronde volgt het 129 pagina's tellende R02-ontwerpboek en de aanvullende instructies van 1 december 2026. De nieuwere gebruikersinstructies gaan voor op oudere voorbeeldstatussen en Gantt-afbeeldingen. De bestaande applicatie, accounts en planning blijven de basis; voorbeeldgegevens zijn uitsluitend in geïsoleerde testdatabases gebruikt.

## Wijzigingen

### Projecten

Een nieuw project krijgt **In te plannen**. Een daadwerkelijk opgeslagen Gantt-fase maakt het project **Ingepland**; een template bekijken of een voorbeeld genereren doet dat niet. **Gereed** is een expliciete gebruikerskeuze en blijft behouden bij verdere planningbewerkingen, import en herstel. De standaardtab **Alle** bevat de twee actieve statussen. Afgeronde projecten staan in **Gereed**. De projectstatus **In uitvoering** is vervallen; voortgang van afzonderlijke taken behoudt haar eigen status.

Projecten kunnen afzonderlijk of als selectie worden verwijderd en met hun gekoppelde gegevens worden hersteld. De bestaande bevestigingen, herstelcontrole en bescherming tegen onbedoeld gegevensverlies blijven actief.

### Gantt en kalenders

- Het kalenderbereik loopt van de eerste taak min veertien kalenderdagen tot de laatste taak plus veertien dagen en volgt wijzigingen.
- Tabelrijen, taakbalken, horizontale lijnen en beide tijdassen gebruiken dezelfde geometrie. Er staat één lege rij na de laatste taak.
- Niet-werkbare dagen zijn donkerder grijs; daglijnen blijven zichtbaar en weekgrenzen zijn zwaarder. Boven- en onderkalender tonen hetzelfde bereik.
- Weekenden markeren en weekenden niet planbaar maken zijn afzonderlijke instellingen. De aangetroffen productie-instelling met zeven werkbare weekdagen wordt niet stil gewijzigd.
- Kleurkeuzes tonen een kleurvlak en Nederlandse naam. Afdelingskleuren worden centraal gelezen; bestaande eigen kleuren blijven behouden.
- Afhankelijkheden gebruiken echte begin-/eindpunten, haakse routes, pijlpunten en een lichte onderlijn voor contrast. Tijdens slepen worden betrokken routes incrementeel bijgewerkt.
- Mobiele Gantt heeft afzonderlijke Lijst- en Tijdlijnweergaven, onafhankelijk van Dag/Week/Maand. Mobiele Capaciteit gebruikt leesbare afdelingskaarten met dezelfde cijfers als de matrix.

### Opslaan en opstarten

De gewone laadfase toont geen verbindingswaarschuwing meer. Ook de normale korte wachttijd vóór automatisch opslaan toont geen storingsbanner. Een daadwerkelijk mislukte verbinding of opslagconflict blijft zichtbaar, met herstelacties. De aanduiding **Alles opgeslagen** blijft gekoppeld aan bevestigde opslag.

De applicatie haalt bij opstarten één volledige planning op. Alleen een scherm, rapporttemplate, filter of instellingenoverzicht openen schrijft geen planningsgegevens. De lokale testmodus bewaart testgegevens apart per browservenster, blokkeert gedeelde mutaties en keert terug naar de actuele gedeelde planning.

### Overige schermen en uitvoer

De controle heeft concrete fouten hersteld in maand-/week-/dagplanning, werkvoorraad, resources, conflictdetails, Project 360, taakvoortgang, projectplanning, planbord, transport, rapporten, import, auditlog en Preflight. Afdelingsrapporten gebruiken de echte medewerkerskalenders en beschikbaarheidscorrecties; materieel en gereedschap tellen niet als personeelsuren mee. Rapportpreview, CSV en afdruk delen dezelfde waarden.

De weekafdruk herhaalt kolomkoppen op vervolgpagina's. Projectoverzicht gebruikt werkelijk A0 liggend. Gantt A3 bevat hetzelfde bereik, één lege slotrij, afhankelijkheden en beide kalenderstroken. De audit heeft individuele PDF-bestanden daadwerkelijk gerenderd en visueel beoordeeld. De bijbehorende pagina- en dialoogdekking staat in `pdf-r02-schermmatrix.md`, `print-dialog-r02-audit.md` en `settings-calendar-r02-audit.md`.

## Back-up en terugkeer

Vóór deze correctieronde zijn bron, distributie en volledige database gecontroleerd veiliggesteld in:

`C:\CWS_Backups\Planning\20261201_130609_voor_status_en_pdf_controle`

Het bron-/distributiearchief bevat 264 gecontroleerde bestanden van commit `b5215c067244d1f348171f7d6231168754d9ef99`. De SQL-export van 276.345.308 bytes is onafhankelijk hersteld in SQLite: `integrity_check = ok`, nul foreign-keyfouten. SQL-SHA256: `f633aa12030f78b6c00fc16eb84953ddb6b1ac1ae0a9ea6c536032abc7cac4db`.

Het herstelpunt bevat stateversie 3736 met 128 projecten en 1004 Gantt-regels. Een latere alleen-lezende controlekopie is gemaakt in `C:\CWS_Backups\Planning\20261201_135301_voor_publicatie`: versie 3741, 128 projecten en 1005 regels; SHA256 `196c9beee06c192ca71824d43c3bad4a8e60c7ea02f9b805576802862673e020`. Gebruikerswijzigingen na deze kopieën blijven leidend. Geen van deze testfixtures of herstelkopieën wordt als nieuwe productieplanning geplaatst.

Een vers checkpoint vlak vóór de publicatievoorbereiding staat in `C:\CWS_Backups\Planning\20261201_142345_voor_publicatie\live_state_before_publication.json`: versie 3754, 3.219.984 bytes, 128 projecten, 93 Gantt-projectmodellen en 1005 regels. Alle 18 chunks, het manifest en de commitchecksum zijn gecontroleerd. SHA256: `ff44ecfcf556317ca7d44d31408d8e8ae6df5a5730b376429e7dd757d58ff9e6`. De identieke TimeTravel-positie vóór en na het ophalen is `00000200-00000000-00005134-ec7e62a8968d19b1bbc9bd807e25415a`.

De goede applicatieversie vóór deze release is Pages-deployment `bba77795-8875-4460-b3bf-8e0e69dde05c` van commit `b5215c067244d1f348171f7d6231168754d9ef99`. De bestaande productieconfiguratie en databasebinding blijven behouden. Voor R03 is geen nieuwe databasemigratie nodig.

## Verificatie en grenzen

De definitieve gezamenlijke `npm run verify` is geslaagd: **92 unit-, 24 API-, 13 statische en 153 echte browsertests: 282/282, nul fouten**. Syntaxcontrole, beveiligingscontrole van 81 runtimebestanden en de bouw van 93 publieke bestanden zijn eveneens geslaagd. De browsertests duurden 2,8 minuten. De exacte runtimevingerafdruk en het bewijs vóór publicatie staan in `r03-verification.json`; de geauthenticeerde productiecontrole wordt na uitrol afzonderlijk in de Windows-overdracht vastgelegd. De eerdere R02-resultaten zijn historische resultaten en tellen niet als bewijs voor deze release.

De 129 PDF-pagina's bevatten ook leeswijzers, functiekaarten en controletabellen. Die zijn gekoppeld aan de relevante scherm- en functietests en worden niet als 129 zelfstandig geslaagde schermen geteld.

Integratie-, portal- en beveiligingsrecords zijn instellingenregistraties. Een registratie activeert niet vanzelf een externe dienst of een mailverbinding. Er is geen e-mail verstuurd. De server bepaalt daadwerkelijke accountrechten; rolbeschrijvingen kunnen geen extra servertoegang verlenen. Taal, tijdzone en datumformaat blijven bestaande voorkeursmetadata; deze correctieronde voegt geen volledige appvertaling of algemene datumconversie toe.

De prestatiemetingen gelden voor lokale Chromium-tests met geïsoleerde gegevens. Ze voorspellen niet de netwerkvertraging van iedere productieverbinding. Tijdens werkelijk onbereikbare opslag blijft de applicatie de toestand eerlijk melden en lokaal herstel mogelijk maken.
