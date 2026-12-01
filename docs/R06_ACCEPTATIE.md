# R06 — acceptatiematrix van de resterende R02/R04-punten

## Reikwijdte en status

Deze matrix verbindt de open punten uit **CWS_Planning_R05_Projectreferentie_R02_R04_2026-12-01.md** met de R06-bron, relevante testbestanden en de vereiste bewijssoort. Uitgangspunt is R05-commit `724bf9ef9c308293beec5ecde6015e3e4b8b42d6`, samengevoegd als `364658a1351bd3a1c0eb31d665e6d12aef2c97a2` met dezelfde bronboom. De PDF-paginaverwijzingen zijn overgenomen uit die bewaarde projectreferentie.

De matrix is een **acceptatiekandidaat**, geen definitieve releaseverklaring. De genoemde implementaties en tests staan in de werkbron; het definitieve resultaat moet worden verbonden aan dezelfde volledige commit-SHA, verificatielog en publicatiepakketten. Er worden hier geen definitieve testtotalen, deploymentresultaten of voltooiingspercentages toegekend. Het bestaan van een testbestand is geen bewijs dat die test op de uiteindelijke commit geslaagd is.

- R02 — programma: `CWS_Planning_Compleet_Nieuw_Voorstel_R02.pdf`, de aangeleverde referentie van 129 pagina's.
- R04 — website, betalen, platform en beheer: `CWS_Planning_Visueel_Voorstel_Website_Betalen_SEO_R04.pdf`, de aangeleverde referentie van 104 pagina's.
- [Bestaande volledige R02-schermmatrix](pdf-r02-schermmatrix.md): blijft behouden en wordt niet door deze openpuntenmatrix vervangen. Dit document verklaart niet dat ieder ouder scherm, iedere instellingsvariant of iedere afdruk opnieuw visueel is gecontroleerd.

De laatste gebruikerscorrecties blijven leidend: behoud van alle 19 modules en bestaande functies/data, Open Sans, compacte donkere navigatie, Apps-overlay en brede planningswerkruimte; de afgesproken projectstatussen en latere kalender-/Ganttcorrecties blijven gelden. De bestaande 31 instellingsschermen of varianten blijven onderdeel van de volledige R02-acceptatie. De ontwerpvideo gebruikt bewust fictieve gegevens. PDF-voorbeeldprijzen, domeinen en quota zijn geen vastgestelde commerciële configuratie.

**Bewijslezen:** broncontrole toont aanwezige implementatie; unitproeven toetsen geïsoleerde logica; integratieproeven gebruiken echte handlers met lokale SQLite/D1-fixtures; browserproeven bedienen de lokale applicatie in Chromium. Gesimuleerde betaalproviderantwoorden zijn geen echte providerbetaling. Een deelbeeldcontrole is geen volledige visuele PDF-audit. De testcodes in de tabellen verwijzen naar de concrete bestanden in het testregister onderaan.

## Rapporten — bewezen fouten herstellen

| PDF / pagina | R06-implementatie | Relevante proeven en bewijsgrens |
| --- | --- | --- |
| R02 p53–54, p102 REP-01/REP-02, p114 — aandachtspuntenafbakening | `js/core/attention.js` en `layers/laag8_rapporten.html` gebruiken dezelfde project-, status-, week/periode- en A/B-scenarioselectie voor inhoud en tellingen. | **U-R, B-R:** geselecteerde week/projecten, Gereed, scenario’s en afwijkende capaciteitsvraag. Unit + lokale browser; productiebediening en definitieve afdrukacceptatie afzonderlijk vastleggen. |
| R02 p53, p102 REP-01, p114 — benodigde projecturen | Rapport gebruikt canonieke `needHours` en bewaart een echte nul; project met en zonder Gantt wordt behandeld. | **U-R, B-R:** urenbron, preview en CSV. Geen claim dat alle overige oude rapportvarianten opnieuw visueel zijn beoordeeld. |

## Website en SEO

Bronnen: `website/source.py`, `website/experience.py`, `website/templates/`, `website/pages.json`, `website/generate.mjs`, `assets/website/site.js` en `site.css`. Detailbeschrijving en uitgevoerde deelbeeldcontroles: [R06_WEBSITE_REVIEW.md](R06_WEBSITE_REVIEW.md).

| R04 / pagina | R06-implementatie | Relevante proeven en bewijsgrens |
| --- | --- | --- |
| V01/V18, p7/p24 | Hero met bestaande 3D-beeldtaal, rijk Ganttvoorbeeld en pointerparallax. | **B-W:** hero op responsive grenzen, parallax en reduced motion; bron + deelbeeldcontrole. De planning is een benoemde demo. |
| V02/V06, p8/p12 | Gedetailleerde tijdlijn, taken/datums/uren, groepen en afhankelijkheden; taakselectie, vergroten, zoom en verschuivende opvolgers. | **B-W:** selecteren, zoom, focusherstel, gewijzigde/herstelde datums en urensamenhang; lokale browser. |
| V03, p9 | Voorbereiding, productie en montage worden tijdens scrollen afzonderlijk geaccentueerd. | **B-W** voor algemene motion-/bedieningsregressie; specifieke opeenvolging via bron-/deelbeeldcontrole in websiteverslag. Geen aparte veldmeting van scrollgedrag. |
| V04/V07, p10/p13 | Brede capaciteitsmatrix, dag/week/maand, mobiele afdelingskaarten en vullen bij binnenkomst. | **B-W:** uren sluiten per tijdschaal aan, beide weken na verschuiving, beperkte maanduitsnede en 0/0-toestand; animatie ook via broncontrole. |
| V05, p11 | Bedrijfskaarten bewegen afzonderlijk met vertraagde start; actieve bedrijfscontext is herkenbaar. | Bron-/deelbeeldcontrole in websiteverslag; **B-W** bewaakt responsive presentatie. Fictieve kaarten zijn geen klantreferenties. |
| V08, p14 | Iedere moduletegel opent een eigen uitlegpagina met relevante demonstratieroute. | **B-W:** unieke links en routes, zoeken en inhoud. Werkelijke moduletoegang blijft servermatig afhankelijk van bedrijf en rol. |
| V09, p15 | Afzonderlijke voorbeeldroutes voor Voorbeeld Metaal, Noord Montage en meerdere bedrijven. | **B-W:** routes en expliciete fictieve context; geen echte bedrijfsdata. |
| V10/V17, p16/p23 | Hoofdstukken naast video op desktop en eronder op smal scherm; captions, transcript, poster en zes scènes behouden. | **B-W, U-V:** hoofdstukbediening, video en Range-logica; **HTTP** controleert na deployment Range 206. Geen claim van reeds geslaagde definitieve livecontrole. |
| V11, p17 | Drie zelfstandige tours: Project plannen, Capaciteit beoordelen en Bedrijf inrichten, met terug/vooruit en herstart. | **B-W:** stappen doorlopen op mobiel zonder API-schrijfacties. |
| V12, p18 | FAQ met native uitklapgedrag en inhoudelijke footerlinks. | Bron-/inhoudsvergelijking in websiteverslag; **B-W** en **HTTP** voor route-/paginaregressie. Dit is geen pixelkopie. |
| V13, p19 | Expliciete verplichte toestemmingscheckbox, validatie, inputbehoud en succes pas na opslag. | **B-W, I-E:** browser + lokale opslagproeven. Externe e-mailaflevering blijft afzonderlijk open. |
| V14/V15, p20/p21 | Mobiel menu, passende beeldbronnen, vergrootbare Ganttmodal, leesbare capaciteitskaarten en video. | **B-W:** smalle en middelgrote viewports, modalgrenzen en bediening; handmatige deelbeelden beschreven in websiteverslag. |
| V16, p22 | Gerichte parallax-, proces-, vul- en kaartanimaties; reduced motion behoudt inhoud en bediening. | **B-W** voor parallax/reduced motion; broncontrole voor afzonderlijke scroll-/kaartovergangen. |
| E01/E02, p34–35 — bestaande SEO-basis behouden en uitbreiden | Nieuwe inhoudsroutes met metadata; canonicals/sitemap volgens build-origin; private/formulierpagina’s blijven noindex. VideoObject alleen met opgegeven werkelijke publicatiedatum. | **B-W, HTTP** en generatorbron. Exacte live-HTML, indexering en Search Console-uitkomst nog aan definitieve release verbinden. |
| E03, p36 — passende beeldbronnen | Hero-, workflow- en posterformaten met `srcset`/`sizes`, vaste maten, laadprioriteit en lazy loading; R06-cachetokens. | **B-W:** werkelijk gekozen kleinere bron; **HTTP:** WebP-formaten en CSS/JS-tokens. Dit bewijst geen p75-prestaties. |
| E03, p36 — prestatie-eis | `scripts/review-website-lab.mjs` beschrijft een afzonderlijke labcontrole; bronoptimalisaties zijn aanwezig. | **Extern open:** LCP ≤2,5 s, INP ≤200 ms en CLS ≤0,1 op p75, afzonderlijk mobiel/desktop. Een labrun vervangt deze veldmetingen niet. |

## Platform en bedrijfsbeheer

Bronnen: `js/portal/portal.js`, `functions/api/platform.js`, `company.js`, `users.js`, `support.js`, `support-sessions.js`, `_tenancy.js` en additieve migratie `0008_platform_r06.sql`. Detailbewijs en begrenzingen: [R06_PLATFORM_QA.md](R06_PLATFORM_QA.md).

| R04 / pagina | R06-implementatie | Relevante proeven en bewijsgrens |
| --- | --- | --- |
| P01/P02, p43–44 | Bedrijvenzoeker, status-/pakketfilter, rijselectie en CSV; dashboard met support en werkelijk documentgebruik; dossierhistorie. | **I-P, B-P:** echte lokale API-/opslagflows, filters en export. |
| P03, p45 | Dossier met Overzicht, Gebruikers, Modules en abonnement, Gebruik, Support en Historie; contactpersonen, notities en activiteit. | **I-P, B-P:** bewaren/herladen, tabs, tenantgrenzen en behoud van gelijktijdige wijzigingen. |
| P04–P07, p46–49 | Stapsgewijze inrichting, hervatbaar concept en afronding; stabiel aanvraag-ID; eerste eigenaar krijgt rechten pas na geverifieerde acceptatie. | **I-P, B-P:** onderbreken/herhalen zonder dubbel bedrijf, uitnodiging accepteren, geen token in concept. Hervatten geldt binnen dezelfde browsersessie; geen apparaatoverschrijdende belofte. |
| P08, p50 | Afzonderlijke proefperiode met begin/einde en geplande/actieve/verlopen status; bestaande betaalde toegang blijft onderscheiden. | **I-P:** kalenderdatums, toegang en legacygedrag. Een proefperiode registreert geen betaling. |
| P09, p51 | Centrale gebruikerszoeker, filters en alle lidmaatschappen van één persoon; wijziging voor gekozen bedrijf. | **I-P, B-P:** ander lidmaatschap behouden, laatste beheerder en plaatsenlimiet. |
| P10/P11, p52–53 | Bedrijfsgebonden tickets, behandelaar en interne notities; tijdelijke supporttoestemming en gelogde alleen-lezen-sessie met reden/banner. | **I-P, B-P:** tenant-/notitiegrenzen, weigering echte schrijfactie, intrekken/verlopen/beëindigen. Geen tijdelijke beheerdersrol. |
| P12, p54 | Gebruik per categorie, laatste upload, CSV en waarschuwing vanaf 80% van daadwerkelijk ingestelde quota. | **I-P, B-P** en dossierbeeldcontrole. PDF-opslagvoorbeelden zijn geen vastgesteld quotum. |
| B02, p56 | Rapportweergavenaam, regio voor datums/getallen, logo/kleur en live rapportkopvoorbeeld. | **I-P, B-P:** bewaren en weergave; logo-/profielraces in integratie. Regio is geen vertaling van de gehele interface. |
| B03/B04, p57–58 | Gebruikerszoeken, rol-/statusfilter, afdeling en activiteit; persoonlijk uitnodigingsbericht en uitleg per rol. | **I-P, B-P** plus bestaande platformregressie; uitnodigingsmailaflevering extern open. De vier bestaande serverrollen blijven leidend. |

## Documenten, bedrijfsherstel, audit en zoeken

Details: [R06_DOCUMENTEN_ZOEKEN.md](R06_DOCUMENTEN_ZOEKEN.md) en de herstel-/gegevensbehoudparagrafen in [R06_RELEASE_PLAN.md](R06_RELEASE_PLAN.md).

| R04 / pagina | R06-implementatie | Relevante proeven en bewijsgrens |
| --- | --- | --- |
| D23, p89 | `files.js`, `js/portal/documents.js`, eigen CSS en migratie `0010`: zoeken, project/type/categorie, projectkeuze, revisie, dropzone en toegang Bedrijf/Projectteam/Beheerders. | **I-D, B-D:** bytes/checksum, upload/download, filters, expliciete actieve lezers, metadata-CAS, logo-/ACL-races en mobiel. Project-ID bewijst geen teamlidmaatschap; Projectteam gebruikt een expliciete lezerslijst. |
| S02/S03, p91–92 | `recovery.js`, `_state_storage.js`, `company_recovery.js`, `_state_diff.js` en migratie `0011`: automatische bedrijfsversies, gevolgen vooraf, actuele export, downloadbare vergelijking en `HERSTEL <BEDRIJFSNAAM>`. | **I-R, B-R, B-RR:** echte lokale export/herstel, uitgestelde edits, oude responses, state-CAS, atomiciteit van commit/receipt/audit, expiratie/opruiming. Alleen gedeelde planning wordt hersteld; rechten, documenten en abonnementen blijven afzonderlijk. Geen onbeperkte/dagelijkse bewaartermijn beloofd. |
| S04, p93 | `audit.js`, `audit_history.js`, `_state_diff.js`: oude/nieuwe veldwaarden, zoek-/datum-/typefilters, CSV en openen van bijbehorende taak. | **I-R, B-R:** inhoudelijke veldwijzigingen, tenantgrenzen, filters, export, echte taaklink en late mislukte response. Begrensde verschillen melden afkapping; volledige planning staat in de export. |
| S11, p100 | `js/core/global_search.js` zoekt ook toegankelijke documenten en benoemt het geselecteerde bedrijf; documentlink opent de juiste context. | **U-S, I-D, B-D:** meerdere documenten per project, bedrijfswisseling, omgekeerde responsevolgorde, netwerkfout en browserdoorklik. |

## Bestellen, hervatten en betaalafspraken

Details: [R06_WEBSITE_REVIEW.md](R06_WEBSITE_REVIEW.md), [R06_PLATFORM_QA.md](R06_PLATFORM_QA.md) en [R06_RELEASE_PLAN.md](R06_RELEASE_PLAN.md).

| R04 / pagina | R06-implementatie | Relevante proeven en bewijsgrens |
| --- | --- | --- |
| C02–C04, p26–28 | Vierstapsflow met gegevens, expliciete controle, betaalmethode en afronding; opgeslagen bedrijfs-/factuurprofiel als voorstel; toestemming vóór checkout. | **B-W, I-B:** inputbehoud, voorwaarden, actuele serverprijzen en gesimuleerde providerkeuze. Echte bank-/kaartbevestiging niet bewezen. |
| C08, p32 | `site.js`, `_billing.js`, `_billing_resume.js`, `_billing_lifecycle.js` en migratie `0009`: dezelfde order, volledig adres, pakket/methode en afzonderlijke poging-idempotentie; prijswijziging blokkeert. | **I-B, B-W:** failed/canceled/expired, pending/paid, dubbele acties, late callbacks, monotone betaalstatus en handmatige beoordeling. Providerantwoorden zijn fixtures, ook bij testnamen met “live”. |
| C09, p33 | `/api/billing/profile` beheert toekomstige factuurgegevens zonder historische facturen te herschrijven. Afzonderlijk paneel Betaalafspraken in `portal.js` en `billingOverview` in `_billing_lifecycle.js`: bewaarde bedragen, frequentie, volgende datum, toestemming en mandaatkenmerk. | **I-B, B-P, B-BA:** gerichte lokale integratie-/browserproeven en deelbeeldcontrole afgerond, waaronder jaarvooruitbetaling op desktop en maandelijkse SEPA op mobiel. Ook behoud van bedrag, company/modeisolatie, oudere toestemming en overgang na opzegging zijn afgedekt. Definitieve releasebevestiging volgt op de exacte commit. Een opgeslagen mandaatkenmerk bewijst geen actuele provider-geldigheid of uitgevoerde vervolgincasso. |

## Externe activering en ontbrekend praktijkbewijs

Deze punten blijven afzonderlijk open totdat de echte inrichting en passende praktijkproef zijn vastgelegd. Zij worden niet door een groene lokale suite afgesloten.

| Punt uit de referentie / opdracht | Aanwezige voorbereiding | Nog benodigd bewijs |
| --- | --- | --- |
| Cloudflare Access voor externe klanten; meerdere inlogmethoden uit de huidige gebruikersopdracht | `auth-methods.js`, harde JWT-verificatie en native Access-keuze; **U-A, B-W**. Echte OTP-loginpagina gezien zonder code te versturen. Concrete OTP + Passkeys-inrichting in [R06_CLOUDFLARE_LOGIN.md](R06_CLOUDFLARE_LOGIN.md). | Bestaande app via dashboard **Manage** identificeren: deploymentcredential gaf apps/providers `200 []`, organisatie `403`. App-ID/scope/rechten niet aannemen. OTP en policies behouden, Passkeys toevoegen in de juiste bestaande app, toegelaten én geweigerde externe identiteit beproeven. Een knop is geen volledige login. |
| Mollie-account, verkoop- en betaalconfiguratie | Catalogus blijft gesloten zonder geldige configuratie; **I-B, B-W, HTTP**. | Werkelijk account, sleutel/webhookgeheim, verkoper-/belastinggegevens, goedgekeurde pakketten/prijzen/limieten/voorwaarden en expliciete live-inrichting. Geen voorbeeldwaarden als goedgekeurd aanbod gebruiken. |
| Echte providerproeven, incl. C05–C09 p29–33 | Gesimuleerde betaling, webhook-, hervat-, mandaat-, factuur- en incassologica in **I-B** en UI-contracten. | Werkelijke Mollie-testbetaling; daarna afzonderlijk geautoriseerde live-/vervolg-/terugbetaalproeven waar van toepassing. Fixturebenaming “live” is geen providerbewijs. |
| Wero | Methodekeuze volgt het antwoord voor de betreffende betaalroute; **I-B, B-W** bewaken contract en beperkingen. | Alleen aanbieden als de werkelijk ingerichte provider die methode voor die route beschikbaar teruggeeft. |
| Uitnodigingsmail | Veilige uitnodigingslink, persoonlijk bericht en geverifieerde acceptatie; **I-P, B-P**. | Resend-sleutel/afzenderinrichting en echte aflevering aan een toegelaten testontvanger. Opgeslagen uitnodiging of contactaanvraag bewijst geen verzonden mail. |
| Eigen domein | Bestaande pages.dev-omgevingen en configureerbare public/app-origin. | Domeinkeuze en eventuele configuratie; daarna canonicals, sitemap, redirects, callback en toegang samen controleren. |
| E03 p36 en zoekmachinebewijs | Responsive bronnen, metadata, video-inhoud en voorbereid labscript. | Search Console-/video-indexeringsbewijs en p75-veldmetingen per mobiel/desktop. Geen rankinggarantie of vervanging door lokale labwaarden. |

## Testregister

De codes maken de matrix compact; hieronder staan de bijbehorende repositorybestanden. Het definitieve releaseverslag vermeldt welke daarvan op de uiteindelijke commit daadwerkelijk zijn uitgevoerd en met welk resultaat.

| Code | Bestand(en) | Bewijssoort |
| --- | --- | --- |
| U-R | `tests/release/unit/report-scope-r06.test.mjs` | Geïsoleerde rapport-/urenlogica |
| B-R | `tests/release/e2e/r06-reports-recovery.spec.mjs` | Lokale browser: rapport, herstel en audit |
| B-RR | `tests/release/e2e/r06-recovery-races.spec.mjs` | Browser: late herstelreacties en annuleren |
| I-R | `tests/release/integration/recovery-audit-r06.test.mjs`; `tests/release/integration/state-storage.test.mjs` | SQLite/D1-handlerproeven, rollback en gelijktijdigheid |
| B-W | `tests/release/e2e/r06-website.spec.mjs`; `tests/release/e2e/r05-website.spec.mjs`; `tests/release/e2e/r05-payment-ui.spec.mjs` | Websitebediening; betaalantwoorden gesimuleerd |
| U-V | `tests/release/unit/product-video-range-r05.test.mjs` | Videobereikcontract |
| I-E | `tests/release/integration/enquiries.test.mjs` | Validatie en lokale opslag van aanvragen |
| I-P | `tests/release/integration/platform-r06.test.mjs`; `tests/release/integration/multicompany.test.mjs` | Platform-/bedrijfsgrenzen, onboarding, support en behoud |
| B-P | `tests/release/e2e/r06-platform.spec.mjs`; `tests/release/e2e/r05-platform.spec.mjs` | Lokale portaalflows en opgeslagen gegevens |
| I-D | `tests/release/integration/documents-r06.test.mjs` | Documentbytes, metadata, ACL en gelijktijdigheid |
| B-D | `tests/release/e2e/r06-documents.spec.mjs` | Documentbediening, download, mobiel en zoeken |
| U-S | `tests/release/unit/global-search-documents-r06.test.mjs` | Zoekvolgorde en bedrijfscontext |
| I-B | `tests/release/integration/billing-r05.test.mjs`; `tests/release/unit/billing-r05.test.mjs` | Betaal-/factuurcontracten met gesimuleerde provider |
| B-BA | `tests/release/e2e/r06-payment-agreements.spec.mjs` | Lokale contractproeven Betaalafspraken en deelbeelden; definitieve releasebevestiging volgt |
| U-A | `tests/release/unit/auth.test.mjs`; `tests/release/unit/auth-methods-r06.test.mjs` | Ondertekende test-JWT’s en veilige loginpresentatie |
| HTTP | `scripts/review-deployment.mjs` | Voorbereide uitsluitend lezende deploymentcontrole; uitvoering en resultaat apart vastleggen |

## Definitieve acceptatie vastleggen

Volg [R06_RELEASE_PLAN.md](R06_RELEASE_PLAN.md): bind broncommit, verificatie en beide pakketten aan hetzelfde release-manifest; leg migratie-/backupcontrole en gegevensvergelijking afzonderlijk vast. De aanwezige migratie- en multicompanyproeven zijn fixturebewijs, geen vervanging van de vergelijking met de werkelijke productieback-up. [R06_REVIEW_PRODUCTIEKOPIE.md](R06_REVIEW_PRODUCTIEKOPIE.md) beschrijft de aparte controle op een lokale productiekopie en de beperkingen daarvan.

Vermeld bij de eindbeslissing per nog open rij de feitelijke uitkomst en het passende bewijs. Neem de nieuwe C09-proeven mee. Bewaar daarnaast de volledige R02-schermmatrix en beoordeel de toepasselijke oudere schermen/afdrukken op hun eigen bewijs; een geslaagde R06-openpuntencontrole geeft daarover geen nieuwe algemene visuele goedkeuring. Externe activering blijft herkenbaar apart van de technische release.
