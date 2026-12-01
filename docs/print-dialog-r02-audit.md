# R02 — audit van afdrukken en afzonderlijke dialogen

## Methode en grens

Deze controle gebruikt uitsluitend de lokale fixture en de lokale Pages-server op poort 8792. Er zijn geen productiegegevens gewijzigd. De eerste capture gebruikte de door root gebouwde 93 assets zonder bronoverlay. Iedere afdruk is via de echte knop geopend; de aangemaakte afdruk-iframe is als HTML vastgelegd, door Chromium naar een PDF met `preferCSSPageSize` afgedrukt en met Poppler naar PNG gerenderd. Iedere gerenderde pagina is visueel bekeken. Schermen zijn afzonderlijk op 1440 × 960 vastgelegd en beoordeeld.

De capture is geen vervanging van de functionele CRUD-/rechten-/reloadtests. Fixturegegevens verschillen van het ontwerpboek. De audit beoordeelt velddekking, bereikbare bediening, zichtbare gegevens, afsnijding, kalender/raster en het daadwerkelijke papierformaat. Een verschil met de referentie staat expliciet vermeld; een algemene claim dat alle schermen pixelgelijk zijn is niet gemaakt.

Bewijs staat in `../print_dialog_audit/` ten opzichte van de repo:

- `manifest.json`: 29 screenshots, 13 afdrukvarianten, 14 gerenderde PDF-pagina's, SHA-256 per bestand, gebruikte assethashes, afdruktekst, papiermetadata en individuele visuele uitslag.
- `screens/`, `html/`, `pdf/`, `render/`: oorspronkelijke bewijsbestanden.
- `capture.mjs`: reproduceerbare capture; bouwt de app niet.
- `recapture/manifest.json`: gerichte hercontrole van de twee gevonden afdrukfouten plus de Gantt A3-afdruk met afhankelijkheden.
- `recapture.mjs`: beperkte bronoverlay van `complete_prompt_layers.js`, `interactive_planning.js` en `ui.js` voor de gecorrigeerde week-/A0-afdruk; geen aanpassing aan `dist`.
- `final/manifest.json`: volledige hercontrole na de broncorrecties, opnieuw 29 schermen en 13 echte afdrukvarianten / 14 pagina's, op de gedeelde 93-assetbuild zonder bronoverlay.
- `final/screens/`, `final/html/`, `final/pdf/`, `final/render/`: bewijs van die hercontrole. Alle gewijzigde screenshots zijn opnieuw afzonderlijk bekeken; vijf ongewijzigde screenshots zijn exact op SHA-256 gelijk aan het eerder bekeken bewijs.
- `capture-final.mjs`: reproduceerbare volledige hercontrole zonder build of bronoverlay.
- `release-details/manifest.json`: zes aanvullende screenshots op de definitieve `20261201-r03`-build: projecteditor op 960 en 720 px hoogte, Planning toevoegen met twee panelen, Project 360 Algemeen met twee kaarten, Audit-detail na selectie en Preflight. Alle zes afzonderlijk visueel goedgekeurd; nul browser-JavaScriptfouten en nul state-PUTs.

De drie runs leverden nul browser-JavaScriptfouten. Alle afdrukdocumenten bevatten nul `button`, `input`, `select` of `textarea`. De volledige captureruns registreerden elk twee lokale state-PUTs tijdens afdruk-auditregistratie; er zijn geen project- of planningsvelden via de UI bewerkt.

## Afdrukken

| Variant | Werkelijk papier | Pagina's | Visuele uitslag |
|---|---|---:|---|
| Afdelingsplanning maand | A3 liggend, 1191,12 × 841,92 pt | 1 | Goed: maandraster, vrije dagen en taakvoorbeelden leesbaar. Dagcel telt overige taken met `+N meer`, zoals de schermweergave. |
| Afdelingsplanning week | A3 liggend | 2 | Na correctie goed: taakachtergronden vormen volledige blokken; de dag- en datumkop herhaalt op pagina 2. Alle 108 fixtureplanningsregels behouden. |
| Afdelingsplanning dag | A3 liggend | 1 | Goed: alle 24 geselecteerde regels, datum, tijd, project, afdeling en medewerker in tabel. |
| Werkvoorraad | A3 liggend | 1 | Goed: vier relevante taken met reden, status en afdeling; geen bediening afgedrukt. |
| Resources | A3 liggend | 1 | Goed: acht medewerkers, één materieel en één gereedschap; alle tien regels en beschikbaarheid zichtbaar. |
| Conflicten | A3 liggend | 1 | Goed: alle 36 conflicten, oorzaken en betrokken gegevens leesbaar. |
| Mijn werk dag | A4 staand, 594,96 × 841,92 pt | 1 | Goed: zes regels voor de aangemelde fixturemedewerker. |
| Mijn werk week | A4 staand | 1 | Goed: 26 regels over vijf dagen; daadwerkelijk andere scope dan dag. Titel breekt bij de weekdatum over twee regels, zonder verlies. |
| Projectoverzicht | A0 liggend, 3370,08 × 2383,92 pt | 1 | Na correctie goed. Oorspronkelijk leverde `A0 landscape` US Letter op; expliciete 1189 × 841 mm werkt. |
| Projectplanning | A3 liggend | 1 | Goed: vijf projecten, eigenaar, prioriteit, status en notitie. |
| Transport | A3 liggend | 1 | Goed: rit, datum, begin/einde, voertuig, chauffeur, route, reistijd en status. |
| Rapport per project | A3 liggend | 1 | Goed: vijf projecten en 32 uur geselecteerde resourcetoewijzingen; preview en afdruk gelijk. |
| Rapport per afdeling | A3 liggend | 1 | Na correctie goed: gedeeld kalendercapaciteitsmodel, vier afdelingen bij naam en ieder 80 medewerkeruren in de fixtureweek. Materieel/gereedschap tellen niet mee. Preview en echte PDF hebben dezelfde waarden. |
| Gantt via Uitvoer → Gantt A3 print/PDF | A3 liggend | 1 | Goed: twee fasen, vijf taken, één mijlpaal, vijf zichtbare FS/SS/FF-pijlen; één lege rij; identieke vier kalenderlagen boven/onder; niet-werkdagen grijs; bereik exact veertien dagen voor/na taken. |

De Gantt-hercontrole gebruikt een aparte, vers geladen browsercontext en fixture met vijf voorgangerrelaties. Het manifest bewaart het afdrukmodel en de daadwerkelijk gerenderde SVG-paden. Het bereik is 16 november t/m 31 december voor taken van 30 november t/m 17 december. Er is geen gewijzigde productieplanning gebruikt.

## Individuele schermen en dialogen

| Referentiepagina | Werkelijke variant | Uitslag |
|---|---|---|
| 8 | Dashboard | Leesbare KPI's, afdelingskleuren, bezetting en aandachtspunten; geen overlap. |
| 10 | Projecteditor | Op de eindbuild goed: drie kolommen projectvelden, vier afdelingsuurvelden en correct totaal. Ook op 1440 × 720 zijn alle velden en de vaste Opslaan-/Annuleren-knoppen zichtbaar. |
| 26–28 | Afdelingsplanning maand, week en dag | Alle drie afzonderlijk bekeken. Maandraster, resourceweek en uur-/dagraster aanwezig. Lange lijsten behouden intern scrollen. |
| 29 | Planning toevoegen | Op de eindbuild goed: twee afzonderlijke panelen Taak en toewijzing / Status en bron. Alle tien velden en de vaste acties zichtbaar. |
| 29 | Taakdetail | Na correctie goed: Open Gantt, Open capaciteit en Open dagplanning zichtbaar. Afdeling en bron hebben leesbare Nederlandse namen. |
| 37 | Werkvoorraad | Zoek-/afdelingsfilter, negen categorieën, kolommen, selectie, export en vier relevante taken leesbaar. |
| 38 | Resources | Alle tien resourcegegevens passen; drie typen en gedeelde afdelingskleuren zichtbaar. |
| 39 | Resourcedetail | Type, afdeling, e-mail, rol en beschikbaarheid zichtbaar; Werkweek & kalender, Uitnodigen en Sluiten passen. |
| 40 | Conflicten | Filters, statusfamilie, tabel en gerichte acties leesbaar. |
| 40 | Conflictdetail | Oorzaak, planning/beschikbaar, voorstel en acties zichtbaar zonder afsnijding. |
| 41 | Mijn werk | Eigen identiteit, aparte dag-/weeklijsten en beide printknoppen aanwezig. |
| 45 | Projectoverzicht | Projecten, voortgang, gezondheid en dynamische taakkolommen leesbaar. |
| 46 | Project 360 Algemeen | Op de eindbuild goed: projectgegevens en tweede contextkaart passen naast elkaar. Alle zes tabs en de vaste Sluiten-knop zichtbaar. |
| 46 | Project 360 Planning | Na correctie goed: alle zes kolommen passen, inclusief Start, Einde en Voortgang. |
| 46 | Project 360 Capaciteit | Na correctie goed: alle vier kolommen passen, inclusief beschikbare afdelingscapaciteit. De fixture toont 464 uur per afdeling over zes weken. |
| 46 | Project 360 Status | Werkelijke Gantt-voortgang, status, feedback en actie zichtbaar. |
| 46 | Project 360 Notities | Bestaande notitie en expliciete Opslaan-knop zichtbaar. |
| 46 | Project 360 Historie | Taak, oude/nieuwe voortgang, tijdstip en feedback zichtbaar. |
| 47 | Voortgang | Na correctie goed: brede modal toont alle negen kolommen, feedbackvelden, snelle voortgangskeuzes en vaste footer. |
| 48 | Projectplanning | Week, overnemen, toevoegen, vijf projectregels en notities zichtbaar. |
| 49 | Planbord week | Gekoppelde planningblokken, resources, uren en gedeelde afdelingskleuren zichtbaar. |
| 50 | Planbord tabel | Vrije tabel met rij-/kolomacties, tien resources en aparte weeknotities zichtbaar. |
| 51 | Transportlijst | Alle ritvelden en bewerken/verwijderen zichtbaar. |
| 52 | Transporteditor | Na correctie goed: alle tien velden en acties zichtbaar, drie kolommen met labels boven velden. |
| 53 | Projectrapport | Templates, filters, KPI's en preview leesbaar. |
| 54 | Afdelingsrapport | Na correctie goed: vier afdelingen bij naam, elk 80 medewerkeruren; dezelfde kalenderregels als de gedeelde capaciteit. |
| 77 | Audit | Op de eindbuild goed: server/lokale bron expliciet, onbekende rol `—`, metadata veilig als tekst, leesbare samenvatting en volledig detail. Klik op een regel of Details bekijken brengt de detailkaart zichtbaar in beeld, ook bij tien regels. |
| 78 | Preflight | Na correctie goed: echte gedeelde berekening levert 2.132 geplande / 2.496 beschikbare uren over acht weken. Nul fouten. De twee geldige waarschuwingen blijven staan: vier taken zonder resource en vier capaciteitstekorten. |

## Gevonden oorzaken en herstelcontrole

De weekprint en het A0-formaat zijn gecorrigeerd. Beide zijn in de gerichte hercontrole en daarna op de nieuwe gebouwde assets daadwerkelijk afgedrukt en visueel goedgekeurd. De oorspronkelijke foutbeelden blijven bewaard; de hercontrole overschrijft het historische bewijs niet.

De Project 360-/voortgangafsnijding kwam door de algemene `table`-regel in `laag6_projectoverzicht.html` met `min-width:1500px`. Tabellen in Project 360 hebben nu een eigen passende breedte; de voortgangsmodal is breder en behoudt bereikbare feedback en vaste acties. De gewijzigde varianten zijn afzonderlijk opnieuw vastgelegd en visueel goedgekeurd.

Het afdelingsrapport bouwde capaciteit zelf op uit alle `resources` met `ma` t/m `vr` of `daily`. Het gebruikt nu de gedeelde medewerker-/kalendercapaciteit voor alle zeven dagen van iedere gekozen ISO-week. In de fixture daalt de onterechte 120 uur van twee afdelingen naar de juiste 80 uur. De preview en het echte afdrukdocument bevestigen dezelfde uitkomst.

Audit bouwt dynamische inhoud uitsluitend met `textContent` op. De ontbrekende rol krijgt `—`; de echte bron staat boven de tabel. De volledige metadata blijft in de detailkaart beschikbaar, ook wanneer de samenvatting in de tabel wordt ingekort. De capaciteitscontrole van Preflight gebruikt de werkelijke `CWS_CapacityModel.build` met de geselecteerde periode. Een ontbrekend model, rekenfout of ongeldige uitkomst blijft een echte foutmelding.

## Gerichte regressies en eindbuildcontrole

`tests/release/e2e/audit-preflight-r03.spec.js` heeft drie browserregressies: onbetrouwbare lange audittekst en rol-/selectieweergave; eerlijke lokale fallback wanneer serveraudit niet beschikbaar is; en een echte kalenderberekening met acht geplande / 32 beschikbare uren in een week met een feestdag. De tests controleren daarnaast dat echte rekenfouten en niet-eindige uitkomsten fouten blijven. De eerste run op de nieuwe gebouwde assets is 3/3 geslaagd, zonder state-PUT of browser-JavaScriptfout.

Na die run is de Audit-selectie aangevuld zodat een klik op een regel of **Details bekijken** de volledige detailkaart in beeld brengt. De test is aangescherpt met tien regels en een zichtbaarheidsassertie. Alle drie tests zijn vervolgens opnieuw geslaagd op de definitieve `20261201-r03`-build (3,4 s). De eigen lokale server is daarna gestopt.

De aanvullende eindbuildcapture heeft de Project 360 Algemeen-tweekaartenvariant, de twee panelen van Planning toevoegen en de compacte projecteditor daadwerkelijk opnieuw geopend. Bij 720 px totale schermhoogte ligt de Opslaan-knop op 508–540 px binnen de 604 px hoge iframeviewport. De ingevoerde 12 en 7 uur geven zichtbaar 19 uur totaal; de modal is daarna geannuleerd. Bij Audit ligt de volledige metadata op 585–827 px binnen de 844 px hoge iframeviewport na selectie. De fixture-endpoint met tien auditregels is in het bewijs expliciet als mock vermeld; de echte server-/fallbackfunctionaliteit is afzonderlijk door de regressies en eerdere capture gecontroleerd.

De 13 afdrukvarianten, alle hierboven genoemde correcties en de zes laatste varianten zijn hiermee op echte gebouwde assets visueel herbeoordeeld. Binnen deze toegewezen controles zijn geen open layout- of functiecorrecties over. De totale releasegate en livecontrole blijven aparte controles van root.
