# CWS Upgrade 9/10 — R02 afronding

Uitvoeringsdatum: 13 december 2026. Werkbranch: `upgrade-910-r02-completion-20261213`.

## Bronkeuze

De oudere 91001-, 91002- en 91003-werkbranches zijn opgenomen in de actuele main. De uitvoering begon op `bd27b27a98384b5d8edc6c47f1b36afb390bb4a4`. De aansluitende SEO-wijzigingen zijn overgenomen via een fast-forward naar `90618114b7dd452a0212cd206c35dc501edefc78`. Vervolgens zijn ook de website-optimalisatie `20b06b4` en het ledenbeheer met revisievoorkeuren/migratie 0038 uit `62d6d9eb863bdfb902c0f7b856c762cb62ea1b15` geïntegreerd. Beide wijzigingen blijven behouden; de twee conflicten betroffen uitsluitend scriptreferenties. De oorspronkelijke losse werkbranches zijn niet opnieuw over de geïntegreerde versie gelegd.

Material heeft een eigen werkbranch vanaf de actuele Material-main. De WeldInspectPro API en frontend hebben afzonderlijke bronnen en verificatie; een geslaagde Planning-test bewijst hun productieconfiguratie niet.

## Uitgevoerde onderdelen

| Onderdeel | Werking en gegevensbron |
|---|---|
| Negen gedateerde weergaven | Tijdlijn, lijst, klassieke week, kalender, Kanban, capaciteitsheatmap, geografisch overzicht, dubbele tijdlijn en werkplaatsmonitor. Alle gebruiken de bestaande canonieke dagboekingen. |
| Kanban | Slepen en statusselectie gebruiken dezelfde rechten, voorwaarden, bronidentiteit en opslagroute als het bestaande planbord. |
| Capaciteitsheatmap | Mensen, middelen en afdelingen. Verborgen boekingen blijven bezetting vormen; de officiële afdelingsvraag gebruikt uitsluitend projecten met status Ingepland. Onbekende beschikbaarheid wordt niet als nul gepresenteerd. |
| Dubbele tijdlijn | Eigen filter, afdeling en lens per paneel; verstelbare verdeling en optionele scrollsynchronisatie. Geen gekopieerde capaciteit. |
| Werkplaatsmonitor | Alleen lezen, echte voortgang en uren, ontbrekende registraties en ingestelde werkstroommeldingen. Vernieuwt iedere 30 seconden via de server zonder de bewerkstate te overschrijven. Details en afdruk volgen de nieuwe snapshot. |
| Geografische planning | Opgeslagen coördinaten en locatie-invoer; veilige routeknoppen. Adressen zonder coördinaten blijven apart zichtbaar. Het overzicht gebruikt geen verzonnen geocoding, straatkaarttegels of optimalisatietijden. |
| Activiteitvenster | Zijpaneel met negen secties: algemeen, resources, materialen, documenten, checklist, afhankelijkheden, uren/kosten, reacties en historie. Alles-weergave en toetsenbordnavigatie blijven beschikbaar. |
| Documenten en checklist | Opgeslagen documentlinks en controlepunten. HTTP(S)-links worden gevalideerd; uitvoerbare URL's worden geweigerd. |
| Afhankelijkheden | Alleen bestaande voorgangers binnen hetzelfde project; geen cycli of omgekeerde tijdvolgorde. Vrijgeven of uitvoeren vereist afgeronde voorgangers, ook bij rechtstreeks API-gebruik. |
| Uren en kosten | Mensuren × ingevoerd tarief en afzonderlijke materiaalbegroting. Ontbrekende bedragen/uren blijven onbekend en veranderen geen projectbudget. |
| Reacties en historie | Reacties met geauthenticeerde auteur, servertijd en herhaalbeveiliging. Historie leest het bestaande serverlog. Interne detailvelden worden niet aan projectgasten toegevoegd. |
| Werkstroommeldingen | Instelbare signalen voor ontbrekende voorwaarden/mensen, een verstreken deadline, complete voorwaarden en overdracht naar een volgende afdeling. Geen automatische vrijgave of ongevraagde e-mail. |
| Herhalen | Bestaande herhalende reeks bereikbaar vanuit het detailvenster. Nieuwe kopieën beginnen als concept; gewerkte uren, vrijgaven en afgeronde checklistpunten worden niet overgenomen. |
| Vrije borden en Excel | Lettergrootte, verticale uitlijning, voorwaardelijke opmaak en echte OOXML-import/export. Scherm en afdruk gebruiken dezelfde opmaakberekening. Zie `upgrade-910-r02-excel.md` voor exact ondersteunde gegevens en limieten. |
| Sjablonen | Zestien vrije bordsjablonen, met extra uitgangspunten voor inspectie, magazijn en onderhoud. |
| Mijn Werk | Servergestuurde start/pauze/hervat/stop-timer, oorspronkelijke storingsfoto met private download en koppeling naar de exacte uitgifte-/retouractie in Material. |

## Gegevens en rechten

De bestaande `planningAssignments` blijven de bron voor capaciteit en reserveringen. Een nieuwe weergave, import of reactie creëert geen tweede boeking. Opslaan blijft via de bestaande state-versiecontrole lopen. De activiteitdetails worden zowel in de browser als op de server gevalideerd. Projectgasten houden de bestaande expliciete gegevensprojectie.

Mijn Werk gebruikt de exacte medewerker, het bedrijf, de opgeslagen werkbon en diens fingerprint. Timeracties bevatten geen clienttijd. Er is maximaal één lopende timer per medewerker en bedrijf; herhaalde commando's registreren geen dubbele uren. Gewijzigde werkbonnen houden oudere registraties herkenbaar voor beoordeling. Foto's blijven aan de oorspronkelijke storingsmelding gekoppeld en gebruiken de bestaande bestandsopslag en quota.

De Material-knoppen worden uitsluitend samengesteld uit de actieve bronkoppeling, het project, de brontaak en de actuele middelmapping. Het openen van een link verandert geen voorraad. Bevestiging gebeurt in het bestaande, door Material geautoriseerde formulier.

## Migratie en release

`migrations/9104_personal_work_timer_photos.sql` voegt timer-/herhaalregistratie, seconden en fotoverwijzingen toe. Bestaande urenregistraties blijven behouden. De productiedatabase moet deze migratie krijgen voordat de nieuwe werkbonroute wordt gebruikt. De applicatie geeft een concrete opslagmelding wanneer de migratie ontbreekt.

De release-opbouw bevat expliciet `activity-details-model.js` bij de private gedeelde modules. De browserreferenties voor gewijzigde JavaScript/CSS krijgen een nieuwe versie, zodat de bestaande dagcache geen oude bediening met de nieuwe API combineert.

De officiële releasecontrole blijft `npm run verify` op de vastgelegde bron. `scripts/build-release.mjs` bindt bewijs, commit en bronfingerprint aan de te publiceren app, demo en website. Publicatiebewijzen en migratieresultaten horen bij de uiteindelijke release; deze implementatienotitie is op zichzelf geen bewijs dat een versie al live staat.

## Controlepunten

- Bestaande dagplanning plus het nieuwe detailpaneel: 51 browsertests geslaagd in de gerichte controle.
- Nieuwe weergaven: vier browserflows en elf model-/capaciteitcontroles geslaagd in de gerichte controle.
- Integraties vóór de laatste mobiele aanvulling: 462 geslaagd.
- Statische pakket-/beveiligingscontroles: 13 geslaagd; de bewuste SEO-buildmap is opgenomen in de testinventaris.
- Werkelijke Workers-runtime: acht controles geslaagd.
- Excel: onafhankelijke openpyxl-bron en lezer, echte API-opslag/herladen, afdruk en download; geen CSV met een XLSX-extensie.
- Mijn Werk, foto, documenten, delen en Material-koppeling: 45 unieke API-/migratiecontroles en elf mobiele browserflows geslaagd, inclusief gelijktijdige verzoeken en gewijzigde toegang.
- De gezamenlijke eindcontrole omvat alle nieuwe suites; de release bewaart het volledige uitvoerlog van die exacte versie.

Er wordt geen kwaliteitscijfer of volledige productieacceptatie afgeleid uit alleen aanwezige broncode of één groene deelsuite.
