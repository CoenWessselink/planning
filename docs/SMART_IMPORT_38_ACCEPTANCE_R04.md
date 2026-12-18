# Slimme import — clausulecontrole punt 38 — R04

Normatieve bron: **CWS-Planning-Algemene-Verbeterpunten-R01.md**, Library-versie **20**, 488 regels, punt38 op regels346–488. Library-ID `libfile_fde3_f-f56eb871a17c8191b5a4b440b83ed2e3_afb9b90150ac8191b19a1378fd1a9cc2`; gewijzigd17december2026 om19:28:01.729790Z. De eerdere importuitsluiting voor afbeeldingen is door de laatste aanvulling vervangen. PDF, oude `.xls`, macro-uitvoering, native MS Project en nieuwe externe API-koppelingen zijn niet toegezegd. De gebruikersopdracht “Werk alle punten af” heeft de oorspronkelijke uitvoeringspauze opgeheven.

Dit is een onafhankelijke controle van de gedeelde ontwikkelbron na `b67294a`, inclusief de hierna genoemde vrije-bordcorrectie. **Geen certificaat voor de volledige releasegate of livegang.** De eerdere883-browserrun hoort bij de voorafgaande productieversie en bewijst de nieuwe import niet. R04/20261218 is het dossierlabel; de uitvoertijd staat in de testlogs; er worden geen nieuwe klant- of mailontvangstbewijzen verondersteld.

## Bewijs en leeswijzer

Bestanden zijn relatief aan deze repository. `M`=`js/core/smart-import-model.js`; `UI`=`js/core/smart-import.js`; `D`=`smart-import-derived.js`; `L`=`smart-import-layout.js`; `I`=`smart-import-image-model.js`+`smart-import-images.js`; `X`=`import_excel.js`. Deze hulpmiddelen hebben afzonderlijke verantwoordelijkheden: voorstellen zijn zuiver, de wizard past alleen expliciet bevestigd werk toe via de bestaande bedrijfsstate/API.

- **U61:** zeven `tests/release/unit/smart-import-*.test.mjs`-bestanden:61/61 geslaagd op de actuele bron; log `/tmp/import-preservation-unit-final.log`.
- **B29:** `smart-import-complete.spec.mjs`, `smart-import-images.spec.mjs`, `smart-import-onboarding.spec.mjs`; actuele onafhankelijke browserronde: **29/29 geslaagd in circa60s**, log `/tmp/import-preservation-browser-final.log`. De echte lokale Tesseractworker is één afzonderlijk geval. De raster-/wachtrijgevallen gebruiken gecontroleerde OCR-uitvoer om broncoördinaten, pixelbetekenis en veiligheidsregels exact te toetsen; ze bewijzen geen algemene OCR-nauwkeurigheid.
- **X27:** eerdere gerichte actuele import/Excel-ronde:27/27 geslaagd44,3s; log `/tmp/si-all-final-browser.log`. Inclusief de onafhankelijke nativeExcel-/vrije-bordlezers en beschadigde/oversized XLSX-negatieven.
- **C3/C41:** `planning-calendars-r04.spec.mjs`3/3 geslaagd12,9s; kalendermodel plus bestaande dagplanning41/41 geslaagd. Import/undo behoudt afdelings-/resourcekalenders en broninzet.
- **Start:** child rapporteerde35/35 onboardingregressies (4nieuwe startgevallen+25bestaande klantreis+3signupNL/EN/DE+3starterdemo), commit `b120e63738160c0cf4413485b8444e74c38ebb15`. De onafhankelijke B29-ronde voert de vier nieuwe gevallen opnieuw uit. Geen echte betaling of externe mail wordt daarmee bewezen.

“Getoetst” hieronder betekent een gericht uitgevoerd model-/browsergeval, niet alle denkbare bronbestanden. “Broncontrole” benoemt aanwezige werking waarvoor geen afzonderlijk nieuw volledig eind-tot-eindgeval is afgetekend. Begeleide correctie is vereist bij twijfel; dat is geen automatische succesclaim.

## Basiseisen en eerste acceptatie

| Clausule | Concrete werking / controle | Bewijs en grens |
|---|---|---|
| Eén assistent vanuit Projecten, Gantt, Planbord en inrichting | Shellknop `workspaceImport`, Planbordactie `smart-import`, startintent in `smart-import-start.js`; één wizard en centrale modelbron. | B29 opent Projecten en startinrichting; C3 gebruikt werkelijke Planbordknop; Ganttknop is gedeelde shellroute (broncontrole). |
| Vijf stappen | Bestand → herkennen → koppelen → voorbeeld → bevestigen; navigatie bewaart expliciete keuzes. | B29 doorloopt volledige ketens, gaat terug en annuleert. |
| Koppen/nummers/taken/datum/week/uren/resources/groepen | M `recognize`, `columnProposal`, `records`; NL/EN/DE-aliases, inhoudcontrole, koprijkeuze, groepsvoorstel met bevestiging. | U61 NL/EN/DE herordening, Gereed-datum versus status, ordernummer niet blindprojectnr; B29 weekjaar/broncorrectie. |
| Doel expliciet; vrij bord geen capaciteit | Doelen Projecten, Projecttaken, Mensen/middelen, Beschikbaarheid, Vrij bord, combineren/voorstellen. | B29 vrije-bordgeval bewaart onbekende kolommen/voorloopnullen/totaaltekst exact, Gantt/projecten/inzet onveranderd. |
| Bron links, velden/resultaat rechts; overslaan/correctie | Bronveldcellen, kolomkoppelingen, preview en diff; broncorrecties herberekenen plan. | B29 echte OCR-correctie, nietgekoppeldekolomkeuze, selectieve updates. |
| Geldig/onzeker/fout met tekst en kleur; geen onbekend invullen | `si-badge valid/uncertain/error`, issues perrij; nulluren en ontbrekend jaar blokkeren/blijven onbekend. | U61 + B29 weekjaar, nulluren, ongedateerde taken; er is geen kleurafhankelijke informatie zonder tekst. |
| Visuele datum-/kleurrasters | M `gridProposal/gridRecords`; bereik, dag/week/maand, kleurbetekenis planning/status/afdeling/overslaan en bevestiging. | B29 Excel en fotoraster; U61 statuskleur maakt geen balk, tegenstrijdigekleuren blokkeren. |
| Bestaande lezer; deterministisch; geen verplichte AI | X leest XLSX; M gebruikt vaste regels; lokale OCR-assets, geen externe API. | Echte Tesseractbrowser bewaakt alle externeHTTP-verzoeken:geen; macro's niet uitgevoerd. |
| Bedrijfsprofielen, meerdere profielen, structuur herbeoordelen | `settings.excelImportProfiles`; naam+target+bronstructuursignature+mapping+header+grid, maximaal50. Exacte structuurmatch vereist; plan wordt opnieuw gevalideerd. | Broncontrole UI profileKey/analyze/commit; model blijft alle input opnieuw valideren. Geen nieuw volledige profielcyclus over twee bedrijven afzonderlijk geobserveerd. |
| Toevoegen/bijwerken/overslaan, duplicates, stabiele identiteit | ID/projectnr expliciet, ambiguematches blokkeren, previewtellingen en oud/nieuwdiffs. | U61 herhalen/duplicate/ambigueID; B29 bronrijselectie en bijwerken; geen matching op willekeurig ordernr. |
| Resources koppelen; expliciet nieuw; geen accounts | Email/person/resource-ID wordt opgelost; creatie vereist keuze; import schrijft geen gebruikers/uitnodigingen. | U61 bestaande email/explicietecreatie/multiresource; B29 werkweekimport met bevestiging. |
| Bevestiging/rechten/annuleren/herhalen | Bedrijfs-/rol-/supportfence, versiecontrole, centrale state-CAS; geen mutatie bij preview/cancel. | B29 preview/cancel/herhalen; U61 startintentbedrijf/email/viewer/support-negatieven. API-state-autorisatie blijft dezelfde als normale statewrites. |
| Herkenbare actie/undo/later werk/fout | Eén `smart_import` mutatie, perpad before/after; undo weigert later gewijzigde importrecords, behoudt ander project. Mislukte persist toont lokale pendingstatus+Opnieuw opslaan. | B29 scopedundo+laterwerkconflict; de503→pending→retry-browserproef bewaakt de centrale state en bewijst één opgeslagen record na herstel. |
| Kalender/status/uren aansluiten; geen dubbeltelling | Echte Ganttbron, taskstatusallowlist; onbekend manualHours:null; geen automatische inzet uit resourceimport. | U61 nulls doorstore, legacyautobudget blijft werken, perdagkalender; B29 dated/undated+geenassignments. |
| Formules/macro's/grafiek/merge/hidden/grootte duidelijk | Bronwaarschuwingen+dekkingsrapport, opgeslagen formulecache, geenformule/macro-uitvoering; hiddenoptie;10MB importlimiet en ZIP-expansielimieten. | X27 corrupt/oversized onafhankelijkExcel; broncontrole waarschuwingen. Geen volledige workbook-conversieclaim. |
| Vijf–tien representatieve bedrijfsbestanden | Realistische afwijkende patronen + onafhankelijk aangemaakte openpyxlExcel en bestaande onafhankelijke vrije-bordfixture. | **Geen bewijs van vijf–tien werkelijk van verschillende bedrijven ontvangen/toegestane bestanden.** Testpatronen zijn uitvoerbaar en divers; deze specifieke externe collectieacceptatie blijft apart. |

## Superslimme herkenning en samenhang

| Bronclausule | Implementatie en toets | Status/grens |
|---|---|---|
| Kolomnamen+inhoud+context/synoniemen/afkortingen | M aliascatalogus, samples; Gereedstatus/datum, voortgangpercentages, urenunits; bronbestand/werkbladcontext in uitleg. | U61. Onbekende termen blijven ongekoppeld, gebruiker kan ze expliciet kiezen. |
| Wisselende/meerrijige koppen, meerdere blokken, scheidingsregels | M zoekt eerste40rijen, combineert aangrenzende koprijen; L stelt regio's voor en bewaart originelecoördinaten. | U61 regio/transponeren; B29 twee blokken en transponering, herhaaldekoppen niet alsproject. |
| Projecttitels alleen binnen herkende groep doortrekken | `GROUP_CONFIRM` en `inheritGroups`; lege regel stopt de groep. Fasen en explicieteprojectIDs scheiden taken. | U61 groepslogica/identiteiten; de nieuwe hiërarchieroute stelt vier niveaus voor uit native Excel-inspringing, tekstinspringing of WBS-code; per regel kan de gebruiker Project/Subproject/Fase/Taak kiezen. Expliciete bevestiging blijft vereist. |
| Datum/week/uren-/localevarianten; eenheid bevestigen | Strikte datumvalidator, Excel1900/1904, weekjaar, NLdag-maand, duizendtal/decimaalcontrols; perdaguren alleen expliciet. | U61; B29 native1904 + code000014; X beheert native styles. Ambigue Amerikaanse dag/maand eerst corrigeren. |
| Onbekende kolommen eigenveld; geenstilverlies | Customveld-ID perbewustekolom, behoud bestaandecustomvelden, dekkingsrapport en explicietskip. | U61 customfieldmerge; B29 unmappedkeuze; vrije-borddata wordt volledig behouden. |
| Alleen onzekerheden richten, groepsgewijzecorrectie, aantallen/gevolgen | Bron+preview bereikbaar; foutfilter, paginering, perpagina/regelselectie; projectgroepmatching en veldselectie. | B29 106bronregels→100geselecteerd, groepssleutelbevestiging; broncontrole foutfilter/bulkzelfdeproject. |
| Plakken dezelfde keten | M paste met quote-/separatorcontrole, pastebroncontexttijdstip; zelfde records/buildPlan. | U61 quotednewlines+zerocodes; B29 plakken→centraleopslag→reload→undo. |
| Werkblad/project/regelselectie | SelectedSheets, rowselection, targetperbrononderdeel; nietgeselecteerdebron blijft intact. | B29 tweeCSV's/paginaselectie; U61 deselectedderivations. |
| Oud/nieuw perveld, blanco's bewaren/bewustwissen | updateFields+clearFields, explicietdiff, geenimplicitblankclear. | U61 projectupdate+undo; B29 legeurenbehoud. |
| Herkomst bestand/blad/rij/plakmoment; geenpadverzinnen | ImportSource met originalName/sourceRange/sourceCellRefs, joinedsourceparts, OCRregions; pastebenaming/tijdstip. | U61 L provenance+M join; B29 transponering/originelecel en fotoregio. Onbekend bestandspad wordt niet gemaakt. |
| Leverdatum/deadline/werkelijk/gepland apart | Afzonderlijkefields `deliveryDate/deadline/actualEnd/start/end`. | U61; B29 actual/progress/plannedremain apart. |
| Voorgangers/ontbrekend/ambigu/cycli | Eerst taakIDs oplossen, dan deps; D werkt scoped, inclusief explicieterelatie/lag; cycli blokkeren. | U61 bronIDs, exactPRESS-ID, bestaandepredecessors, cycli. |
| Uitleg voorstellen en hergebruikkeuzes | Begrijpelijkereasonstrings/derivedexplanation, bedrijfsprofielen. | U61 derived; broncontrole UI. Geen ruwe technischeJSON alsuitleg. |
| Wijziging na preview; laterwerk nietoverschrijven | Remoteversion+M beforecompare+stateCAS; reload/conflictmelding, undoaftercompare. | U61 conflict-safeundo; B29 latereimportrecordedit blokkeertundo. Voor echte tweegebruikersrace blijft definitieveintegratiegate relevant. |
| Beveiligd/beschadigd/oversized/unsupported, herstelroute | XLSX/ZIPvalidatie; bestandstype/encodingfout; bruikbarexlsx-kopie/plakroute, HEICexportinstructie. | X27+I-unitmagicbytes; B29 HEICpendingqueue. |
| Formules/opmaak/waarden samen als signalen | Formulecache wordt getoond, styles leverenrastervoorstel; kleuren alleengeenplanning. | X27 + B29. Formulegrafieken worden niet opnieuwberekend; waarschuwing blijft zichtbaar. |

## Directe Gantt, onboarding en uitbreidingsmatrix

| Mogelijkheid/clausule | Concrete werking / uitgevoerd bewijs | Grens |
|---|---|---|
| Direct Ganttproject/fase/taak; echtepreview | M schrijft uitsluitend `ganttV2.byProject`, echte Ganttreader vóórcommit; open selecteert geïmporteerdeproject/taak. | B29 raster/ongedateerd/composiet/onboarding; geen tweedeplanning. |
| Ongedateerd Noginteplannen | Geenverzonnensched; `unscheduled` metnulldates, vaste taskidentity. | U61 + B29 bewerken/herladen. |
| Nieuwebedrijfstart: Excel/branche/leeg | Portal3opties, overslaanbaar; scoped one-timeintent, starterdemo duidelijkvoorbeeld. | B29 vier onboardinggevallen: Excelconceptterug/cancel/reload, Later, handmatigeimport, eigenGantt, branchDE, leegEN, skip. |
| Heropen/herhaal onboarding | Eéncompanycreate; reload kiestzelfdecompany; geenherhaaldevoorbeelddata; bestaandetaakgeteld. | B29. Herhaalpreview isgeenclaimdat iederanderbestand dezelfdeidentiteitheeft. |
| Excel/CSV/TSV/plak/encoding/quotes | XLSX+UTF8/UTF16-BOM decodefatal; quote-awarecomma/semicolon/tab. | U61 quotedpunctuation; B29multifileCSV; X27 nativeExcel. Unsupportedencoding zichtbaarafwijzen; geenstillevervangingskarakters. |
| ERP/calculatie/export | Profielen overdezelfdeExcel/CSV-route. | Geen nativeERP/APIkoppeling geclaimd. |
| Meerderebestanden joins | Project/resourceeerst, taakeind; joinalleenbevestigdeproject+taskIDs; conflictingfields blokkeren. | U61 composite+multiresource+joinconflict; B29 bronproject + taak en aanvullendeurenlijst. |
| Oriëntaties/dag/week/maand/blocks | L transpose/regions; M gridDateunits+yearboundaries. | U61 maandjaarovergang, B29 getransponeerd/tweeblokken/dagraster. Geenautomatischeinterpretatievanwillekeurigegekruisterasters. |
| Project→deelproject→fase→taak | Projectidentiteit, fasen, taken en bronvolgordebehouden; groupedtitels vragenbevestiging. | **Gebouwd en echt getoetst:** afzonderlijk projectrecord met `parentProjectId` en `projectKind`, vaste bronkoppeling, zichtbaar ouderlabel in Projecten. Code- en native Excel-inspringing leveren uitsluitend bevestigbare voorstellen. U61 controleert ontbrekende ouders, cycli, fase-uren en deselectie; B29 bewaart/herlaadt de echte ouderkoppeling, acht taakuren en vier bestaande identiteiten bij herhalen. |
| Mijlpaal/onderbroken/deeltaken/meerdereinzetten | Explicietmijlpaal, losseperiodes krijgenstabieleIDs; totaalurenalleenbevestigdverdeeld; meerdereconcreteresources gekoppeld. | U61 + B29. Onderbrokenbronmetvoorganger vereist explicietopsplitsen (geenraadwerk). Nieuwecapaciteitsboekingen worden nietstildoorimportgecreëerd. |
| Meerderepersonen/ploeg/machine/middel | `peopleIds/resourceBookings`koppelingnaarbekendeofbewustnieuweIDs. | U61 meerderepersonen/resources zonderaccounts. Vrije ploegnaam isgeenbewijsvanexactteamleden. |
| 3×8×2/duur/mens/machine/hoeveelheid | Dderivedbevestiging en apartevelden; factor/scale/unitsconflict blokkeren. | U61 48mensuren; B29 afgeleid+werkelijk/rest/progressafzonderlijk. |
| Relatievedatums | Start/einde+duur en explicietevoorganger inclrelation/lag volgensbedrijfskalender; bevestiging. | U61 + B29; ontbrekendekalender/anchor houdtwerkongedateerdofblokkeertvoorstel. |
| Begroot/gepland/besteed/rest/%/status | Afzonderlijkecanonieketaakvelden, status/progressconflictissue. | U61 + B29; geen nieuwetijdregistratie. |
| Beschikbaarheid/afspraken/verlof | Apartcalendar-doel company/personal; explicieteja/neebetekenis+scope enbestaandepersoon vereist. | U61 + B29 calendarimport/undo; C3 houdtdepartment/resourcecalendarongewijzigd. |
| Labels/locatie/opdrachtgever/notities/eigenveld | Bekendeveldenofbewustcustom; unrelatedcustomfieldsbehouden. | U61; broncontrole mappingUI. |
| Nieuwebronversie nieuw/gewijzigd/verdwenen | `missingSourceRows`toontverdwenenIDs; verwijdertnooit. Perfield/projectupdatesbewaakt. | U61 missingrows+unchangedsource+fieldselection. |
| Schaal/verschovenkolommen/subtotalen/bronconflict | Getal/unitvalidatie, dekkingsrapport, `SOURCE_SUMMARY_REVIEW`, `JOIN_FIELD_CONFLICT`; brongerichtcorrectie. | U61; B29 daadwerkelijkejoin. Verschovencellen zijnnietaltijdautomatischdetecteerbaar; onzekerheidblijftbroncontrole. |
| Proefimport zonderopslag, relatiescompleet | Previewclone+validatie; foutenblokkerennext; deselectieherberekentdeps/derived. | U61 + B29 exactstategelijkvóórbevestiging. |

## Afbeeldingen: iedere aanvullende clausule

| Clausule | Implementatie / bewijs | Praktische grens |
|---|---|---|
| PNG/JPEG/WebP/HEICinstructie | Magicbytes+dimensions vóórdecode; UIformats/limits enexportuitleg. | I-unit+B29 HEIC; geenHEICdecoderofPDFclaim. |
| Mobielecamera/meerderebeelden/volgorde/overlap | `capture=environment`, queueup/down/remove, SHA256duplicate, contentoverlapreview. | B29 wachtrij echtebestandsinvoer enreorder; I-unit overlap. Cameraopenen opfysieketelefoon nietapartgeobserveerd. |
| Crop/rotate/perspectief | Procentcrop,90°rotate,4cornershomography+inverse; orignaleimage/sourcemapblijftbehouden. | Echte OCR-proef met vier rotaties; I-unit corners+inverse; geen garantie dat onleesbare beelden met vervorming bruikbaar worden. |
| Kwaliteit/reflectie/afgesneden/klein | Contrast/edge/blank/sizeheuristieken, croppedtextboxwarnings; reviewall bijqualityissues. | I-unit flat/sharp/dark/small/cropped. Reflectieisheuristischsignaal, geenperfectclassificatie. |
| OCR+layout+kleurraster/tijdlijn | Wordboxes→columns/rows, rasterpixelregionsincllegekleurcellen; dagkoppenenbetekenisbevestigd. | B29 echte worker+gecontroleerd kleurraster; I-unit mixed/white/dark gevenonzekerheid. |
| Handschrift/whiteboard/0O/1I/5S | Supervisedcheckboxforceertelkgevuldveldreview; ambigueglyphs/tekkleinwordenonzeker. | I-unit+B29 begeleide handschriftcontrole. Geen fictieveconfidenceofherkenningsnauwkeurigheid. |
| Origineel+brongebiedklik+directcorrectie | ImageobjectURL inreview, SVGrectopfieldfocus; sourcecelltextenlayoutreview. | B29focus→exactrect engekoppeldepixelsource, echteOCRcorrectie. Geenimagebase64incentraleplanning. |
| Pasna datum/balkbevestigingGantt; pixelsgeenuren | `OCR_RASTER_REVIEW`, gridconfirm, urenblijvennull; buiten datumgeenbalk. | B29 fototaak met onbekende uren, geen inzet, preview/opslag/herladen/undo. |
| Bestaanderechten/herhalen/undoookfoto | ZelfdeM+commit/undo. | B29 imageundo +U61reviewblocking; serverzelfdeauthroute. |
| ExterneOCRalleenkeuze; dataisdata | UitsluitendlokaleTesseract, geenexterneOCRoptieofuitgaandeklantenimage; tekstwordtnietalsinstructieuitgevoerd. | Echteworkerproef zonder externe HTTP; geenautomatischeAIbewerking. |
| Representatievebeeldacceptatie | Screenshots/pixelrasters/donker/klein/onscherp/overlap/handwritingcontrole/HEICnegatiefinunit+browser. | Geenclaimvanechtevariëteittelefoonfoto'sofhandgeschrevenklantwhiteboards; verderepraktijkcollectieisafzonderlijkeacceptatie. |

## Concrete grenzen vóór een alles-afgetekendclaim

1. De implementatie en gerichte proeven ondersteunen brede begeleide import. Ze bewijzen **geen universeel automatisch begrip** van ieder bestand en geen verzameling van vijf–tien ontvangen bestanden van verschillende echte bedrijven.
2. De echte deelprojectroute is nu gericht afgetekend: voorstellen uit WBS-code/native inspringing, vier expliciete regeltypen, bewuste bevestiging, aparte projectidentiteit met ouderkoppeling, herladen, herhalen, undo en exact urenbehoud. Dit geeft geen garantie dat een willekeurige inspringing zonder controle dezelfde bedrijfsbetekenis heeft.
3. Productie-publicatie, definitieve volledige testgate, actuele websiteclaims en fysieke camerabediening volgen de gezamenlijke releaseprocedure. Deze matrix verklaart geen livegang of echte betaling/mailontvangst.

## Onafhankelijke bewaakregelcontrole na de parallelle audit

Een tweede broncontrole vond echte hiaten in de eerste selectieve import. Deze zijn afzonderlijk hersteld en met negatieve gevallen getoetst; vergelijkbare functies uit een andere architectuur zijn niet overgenomen.

| Risico | Afgedwongen gedrag en uitgevoerd bewijs |
|---|---|
| Niet-geselecteerde bronuren veranderen urenmodus of waarden | `incoming` vereist een aanwezig én geselecteerd bronveld. U61 bewaart automatische urenbron en null; de echte browser kiest alleen Notitie en bewaart oorspronkelijke8uren, naam, datums, fase en voorgangers ondanks99bronuren en een ontbrekende bronvoorganger. |
| Leegmaken wist een afwezig of niet-geselecteerd bronveld | `Object.hasOwn` plus veldselectie plus expliciete clear. Gemapte lege taakuren worden `null`, niet0; afwezige datums/deadline blijven intact. U61 controleert alle drie voorwaarden afzonderlijk. |
| Fase/voorgangers worden buiten de selectie toegepast, of een echte alleen-fasewijziging blijft zonder effect | Alleen geselecteerde, aanwezige velden veranderen de relatie. Alleen fase/voorganger bijwerken en expliciet wissen werkt; de diff toont de uiteindelijke opgeloste voorganger-ID. U61. |
| Eigen velden worden ook bij alleen-notities ongevraagd veranderd | De wizard heeft nu een expliciete standaard ingeschakelde groep Eigen velden. U61 controleert uitsluiten, samenvoegen zonder verlies van andere velden en alleen een werkelijk gemapte lege cel wissen. |
| Gemapte gegevens of onbekende status verdwijnen | Niet-ondersteunde geselecteerde doelvelden geven een zichtbare fout met herstelroute. Onbekende project-/taakstatus blokkeert. Gereed werk heropenen vereist een aparte expliciete keuze. U61. |
| Een oude berekeningsbevestiging blijft staan na bronwijziging | Jaar, koprij, koppeling, broncel, selectie, profiel en rasterbetekenis vernieuwen de bevestiging. De echte browser wijzigt jaar/koppeling/broncel en controleert telkens de uitgeschakelde bevestiging; na herbevestiging worden de actuele36uren opgeslagen. |
| Positieve werkuren verdwijnen in een mijlpaal | Zowel de rekenhulp als de taaktoepassing blokkeren een mijlpaal met positieve werkuren. U61 negatieve proef; bestaande geldige nulurenmijlpaal blijft werken. |

Na deze correcties:61/61 importunits,29/29 gezamenlijke import/image/onboardingbrowsergevallen en13/13 statische controles geslaagd. Na de laatste twee extra invalidatieaanroepen (rastermodus en paginaselectie) is dezelfde gerichte bewaar-/bevestigingscontrole opnieuw uitgevoerd; de definitieve releasegate herhaalt de bevroren complete bron. Het veldkeuzepaneel blijft bij opeenvolgende wijzigingen open, zodat selectief bijwerken daadwerkelijk bruikbaar blijft.
