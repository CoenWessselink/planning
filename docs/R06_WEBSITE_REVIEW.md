# R06 — website, demo’s en betaalroute tegen R04

Controlebasis: `CWS_Planning_Visueel_Voorstel_Website_Betalen_SEO_R04.pdf`, 1 december 2026, en de openpuntenlijst in `CWS_Planning_R05_Projectreferentie_R02_R04_2026-12-01.md`. De paginanummers hieronder zijn de echte PDF-paginanummers. Dit document maakt onderscheid tussen gebouwde functionaliteit, uitgevoerd bewijs en nog benodigde externe verificatie. Het is geen claim dat iedere afgebeelde functie in een echte klant- of betaalomgeving is doorlopen.

## Uitkomst en afbakening

De openbare website heeft 41 afzonderlijke routes. Open Sans, de donkerblauwe basis, afdelingskleuren en bestaande 3D-beelden zijn behouden. De eerdere vier schematische balken zijn vervangen door een gedetailleerd, lokaal bedienbaar Ganttvoorbeeld. Alle 19 modules hebben een eigen uitlegpagina. Er zijn drie begeleide tours en drie ingangen voor voorbeeldbedrijven. De website gebruikt uitsluitend expliciet fictieve projecten en bedrijven; er zijn geen klantreviews, gebruikscijfers, prijzen of gebruikerslimieten verzonnen.

De betalingspagina heeft de stappen Gegevens, Controleren, Betalen en Aan de slag. Hervatten gebruikt dezelfde bewaarde bestelling en volledige factuurgegevens. De browser toont een bevestigde betaling en een beschikbare omgeving als afzonderlijke toestanden. Een testbetaling krijgt geen live-activeringstekst.

De algemene inlogpagina toont de methoden uit `/api/auth-methods`. In de aangetroffen productieconfiguratie is alleen de e-mailcode daadwerkelijk bevestigd. Google, Microsoft en andere identiteitsproviders worden pas als beschikbare keuze getoond wanneer hun configuratie expliciet is bevestigd. De uiteindelijke providerkeuze blijft op de native Cloudflare Access-pagina. De toelichting en nog benodigde beheerconfiguratie staan in `docs/R06_CLOUDFLARE_LOGIN.md`.

## R04: website en productbeleving

| R04 | Gerealiseerd in R06 | Controle en grens van het bewijs |
| --- | --- | --- |
| **V01, p7** — hero, concreet productverhaal, korte introductie en parallax | `/`: bestaande werkplaatsillustratie met responsive bronnen, een herkenbaar Ganttvenster, primaire videoroute, producttekst en subtiele pointerparallax. De introductie blokkeert de daaropvolgende parallax niet. | Desktop en mobiel visueel bekeken. Er is een aparte browsercontrole voor werkelijk veranderende transform en voor verminderde beweging. De laatste gezamenlijke browserrun heeft ook de parallaxcorrectie bevestigd. |
| **V02, p8** — groot productbeeld, vergroten en uitleg | `/` en `/functies/projectplanning/`: brede tijdlijn met taaknummer, naam, start/eind, groepen, zes taken, afhankelijkheden, afdelingskleuren, weekenden, lege slotregel en tijdschalen boven/onder. Taakselectie geeft datums en uren; Vergroten opent een modal met zoom. | Taskselectie, tijdschalen, toetsenbordzoom, Escape, focusherstel en modalbegrenzing zijn getest op 1440, 768 en 390 px. Het is een HTML-demo volgens de productvormgeving, geen screenshot van productiegegevens. |
| **V03, p9** — processtappen tijdens scrollen | De drie stappen van voorbereiding naar uitvoering worden bij scrollen afzonderlijk geaccentueerd. De 3D-illustratie wordt als illustratie benoemd. | Broncontrole van de waarnemers en CSS; verminderde beweging behoudt alle inhoud. Geen automatisch geluid of doorlopende animatielus. |
| **V04, p10** — capaciteit in uren en percentage, vullen bij scrollen | De kaart toont 224 geplande / 200 beschikbare uren, 112 procent, en 24 uur overschrijding. De meter vult bij binnenkomst. De brede matrix bevat alle vier voorbeeldafdelingen. | De rekensamenhang en beide weken na een verschuiving zijn in de browser gecontroleerd. De data is expliciet fictief. |
| **V05, p11** — bedrijfskaarten en eigen omgeving | Bedrijfskaarten bewegen met een korte onderlinge vertraging en tonen één actieve accentlijn. Rollen, instellingen en bedrijfskeuze worden toegelicht. | Desktoppresentatie visueel bekeken; broncontrole bevestigt afzonderlijke animatievertragingen en een rustige variant. De kaarten stellen geen echte klanten voor. |
| **V06, p12** — inhoudelijke projectpagina en verschuivende opvolgers | `/functies/projectplanning/`: één H1, uitleg over tijdschaal, afdelingen en afhankelijkheden. In het wijzigingsvoorbeeld verplaatst Afwerking, 40 uur, van vrijdag 11 naar maandag 14 december. Transport en montage volgen één werkdag later. Groepsbalken, datums en pijlen veranderen mee. | Browserasserties controleren gewijzigde en herstelde datums, onveranderde fabricage, beide capaciteitsuitkomsten en het projecttotaal van 344 uur. Dit voorbeeld wijzigt geen bedrijfsplanning. |
| **V07, p13** — capaciteit per dag, week en maand | `/functies/capaciteitsplanning/`: werkende tijdschaalkeuze met dezelfde basisgegevens. De maandweergave benoemt de beperkte voorbeeldperiode 7 december t/m 3 januari. | Browsercontrole: week 50 heeft 224/200 productie-uren; vijf werkdagen hebben samen dezelfde uren; de getoonde decemberperiode heeft 648/760 uur. De januariuitsnede heeft 0/0 en toont geen verzonnen percentage. |
| **V08, p14** — alle 19 modules | `/functies/` heeft 19 zoekbare tegels met een eigen link. `/functies/modules/{slug}/` geeft inhoudelijke uitleg, gebruikspunten en een relevante tour. | Alle 19 unieke links en routes zijn gecontroleerd, met één H1 per pagina. Toegang tot de werkelijke modules blijft afhankelijk van bedrijf, pakket en rol. |
| **V09, p15** — routes voor doelgroep/voorbeeldbedrijven | `/voor-wie/productie-montage/` linkt naar `/demo/voorbeeld-metaal/`, `/demo/noord-montage/` en `/demo/meerdere-bedrijven/`. | De drie routes zijn in de browser geopend. Ze benoemen expliciet dat het illustratieve bedrijfsvoorbeelden zijn. De zichtbare bedrijfs- en projectnaam in de Noord Montage-route is bij de eindcontrole consistent gemaakt. |
| **V10, p16** — video met hoofdstukken naast het beeld | `/demo/`: zes hoofdstukken naast de speler op desktop, onder de speler op smallere schermen; actieve hoofdstukindicatie, zichtbare bediening, Nederlandse captions en transcript. | De bestaande lokale video is getest op 40 seconden, mediabereikverzoeken, captions en hoofdstuknavigatie. Desktopcompositie is in Cloud CUA visueel bekeken. |
| **V11, p17** — drie zelfstandige tours | `/demo/project-plannen/`, `/demo/capaciteit/`, `/demo/bedrijf-inrichten/`, elk met vier stappen, terug/vooruit, directe stapkeuze en opnieuw bekijken. | Alle drie de tours zijn op mobiel van begin tot eind doorlopen. De test bewaakt dat ze geen API-schrijfacties doen. |
| **V12, p18** — FAQ en volledige footer | Native uitklapbare vragen op home, tarieven en `/veelgestelde-vragen/`. De footer verwijst naar product, doelgroep, demo, tarieven, contact, privacy, voorwaarden en de eigen omgeving. | Inhoud tegen p18 vergeleken; alle statische interne routes en ankers gecontroleerd. De exacte vraagteksten zijn redactioneel afgestemd op het huidige product; geen pixelkopie van de PDF. |
| **V13, p19** — formulier, toestemming en foutbehoud | `/contact/`: expliciete verplichte checkbox voor reageren op de aanvraag, labels, focus, e-mail/berichtvalidatie en bestaande fout-/successtatus. | Ongeldige of onvolledige inzending doet geen POST. Succes wordt pas getoond na opslag in lokale D1. Dit bewijst opslag, geen aflevering door een externe mailprovider. |
| **V14, p20** — mobiele route en rustige beweging | Mobiel menu, grote CTA’s, één kolom, leesbare tekst en responsive beeldkeuze. De globale afbeeldingsbegrenzing die de hero te ver uitsneed is gecorrigeerd. | Browsercontrole zonder horizontale paginaoverloop op 360 en 390 px; product/modal ook op 768 px. Screenshots handmatig bekeken door website-agent en onafhankelijk door platform-agent en root. |
| **V15, p21** — vergroten, mobiele capaciteitskaarten, video | De Ganttmodal behoudt de zichtbare periode bij zoom. Mobiel toont capaciteit vier afdelingskaarten met een periodekeuze; de brede tabel is daar verborgen. Geen afdelingen of perioden gaan verloren. | De laatste kaartvariant is expliciet aangepast op p21. De test controleert alle vier afdelingen, weekwissel, maanduitsnede en de 0/0-toestand. De laatste gezamenlijke browserrun bevestigt deze kaartvariant; de definitieve mobiele capture is daarna handmatig bekeken. |
| **V16, p22** — korte gerichte animaties, reduced motion | Hero, hover, procesaccenten, bedrijfskaarten, capaciteitsvulling en de taakverschuiving. De verminderde-bewegingvoorkeur zet introductievertraging uit en stopt parallax/bewegende overgangen. | Bron- en browsercontroles. De presentatie blijft zonder beweging volledig bedienbaar. |
| **V17, p23** — volledig storyboard in zes scènes | Dezelfde openbare, afzonderlijk afspeelbare `/demo/`-route met poster, transcript, captions en zes echte hoofdstuktijden. | Bestaande videobrowserproef blijft groen; geen automatische afspeelactie met geluid. |
| **V18, p24** — 3D-beeldtaal en productidentiteit | De merkstijl en werkplaatsillustratie keren in de responsive hero terug; het rijke Ganttvoorbeeld kan vergroot worden. | Handmatige visuele vergelijking van desktop en mobiel. De werkplaats blijft marketingbeeld; de planning is een benoemde voorbeeldweergave. |

## R04: bestellen en betalen

De bedragen en limieten die R04 als ontwerpvoorbeelden noemt, zijn niet overgenomen als een vastgesteld aanbod. `/tarieven/` vult bedragen en limieten uitsluitend uit een beschikbare livecatalogus. Zonder die configuratie blijft de contactroute zichtbaar en start geen checkout. De technische route ondersteunt eenmalige en terugkerende pakketten; een daadwerkelijke methode hangt af van de providerconfiguratie.

| R04 | R06 gedrag | Bewijs en externe grens |
| --- | --- | --- |
| **C01, p25** — beschikbare pakketten | Dynamische catalogus; geen hardgecodeerde 79/790-europrijs of 10-gebruikersbelofte. | Browsercontrole van de gesloten, ongeconfigureerde toestand. Prijsbeleid en productiecatalogus blijven een vast te stellen aanbod. |
| **C02, p26** — gegevens en pakket | Afzonderlijke bedrijfs-/accountcontext, volledig factuuradres, pakket en blijvende samenvatting. Bestaande factuurgegevens worden voorgesteld; bewaarde bestellingen herstellen hun eigen snapshot. | UI-contracttests met fictieve bedrijfsgegevens; behoud van bedrijf en identiteit wordt bewaakt. |
| **C03, p27** — expliciete controle | Eigen reviewstap met gegevens, pakket, modules, limiet, looptijd, btw/totaal en verlenging. Wijzigen gaat terug zonder inputverlies. Actuele voorwaarden en eventueel recurringtoestemming worden opnieuw gevraagd. | Browsercontrole voorkomt overslaan van de voorwaarden, ook bij hervatten. |
| **C04, p28** — betaalmethode | Alleen beschikbare methoden van de gekozen betaalroute worden getoond. De eindknop volgt na review en toestemming. | Gesimuleerde providerantwoorden testen het UI-contract; dit is geen Mollie-testbetaling. |
| **C05, p29** — externe bevestiging | De toepassing verwijst naar de geldige checkout-URL van de provider. Er is geen nagebouwde bankbevestiging. | Een echte bank-/kaartbevestiging is niet door deze websitecontrole uitgevoerd. |
| **C06, p30** — pending | Open/pending blijft bij de bestaande order en status. Een antwoord met order-ID zonder nieuwe betaallink wordt als statusroute behandeld. | Browserproef bevestigt dat hervatten van een pending order geen tweede checkoutverzoek doet. |
| **C07, p31** — betaald en gereed | Betaalstatus en fulfilmentstatus zijn afzonderlijk. Test, intrekking, beoordeling en nog lopende verlengingsinrichting krijgen passende teksten. | Regressietests controleren dat testbetalingen geen live-abonnement claimen en dat betaalde maar ingetrokken/beoordelingsorders niet onjuist “wordt geactiveerd” melden. |
| **C08, p32** — dezelfde order hervatten | Failed/canceled/expired kan via `?orderId=...` worden hervat. Het pakket, adres, factuurmail, methode en order-ID blijven behouden; de nieuwe poging heeft eigen idempotentie. Gewijzigde prijs/entitlement blokkeert met `ORDER_PRICE_CHANGED`. | UI- en backendcontracttests; echte providerpogingen, dubbele webhooks en live-activering vragen afzonderlijke providerproeven. |
| **C09, p33** — factuurgegevens en betaalafspraken | Het portaal heeft afzonderlijk factuurgegevensbeheer via `/api/billing/profile`; checkout kan dit hergebruiken. Maandelijkse toestemming toont de gekozen bedragen en frequentie. | Portaal/backend vallen ook onder de gezamenlijke platformtests. Een geldig extern mandaat en een uitgevoerde vervolgincasso zijn hiermee niet bewezen. |

## R04: SEO, bronnen en snelheid

| R04 | Ingebouwd en gecontroleerd | Nog te bewijzen of te kiezen |
| --- | --- | --- |
| **E01, p34** — inhoudelijke routes en metadata | 41 unieke paginatitels en descriptions; één H1 per route; Nederlandse documenttaal; beschrijvende links; OG-metadata en breadcrumbgegevens. Er zijn 34 inhoudsroutes die in een indexeerbare productiebuild in de sitemap kunnen staan. | De zoekmachine bepaalt weergave en positie. Er is geen ranking- of snippetgarantie. |
| **E02, p35** — video-SEO | Eigen videopagina, statische speler in HTML, poster, captions, transcript en echte hoofdstuktijden. `VideoObject` wordt alleen met een opgegeven werkelijke `CWS_VIDEO_UPLOAD_DATE` gepubliceerd. | Publicatiedatum niet verzinnen; uiteindelijke live-HTML en Search Console-video-indexering na de release controleren. |
| **E03, p36** — assets, mobiel, indexering, Web Vitals | Hero-varianten 800/1200/1672 px, workflow 640/960/1672 px, teaserposter 640/960/1440 px, `srcset` en `sizes`. Hero heeft hoge laadprioriteit; latere beelden lazy loading; afmetingen staan vast. De browser koos daadwerkelijk een kleinere hero-bron. Alle 41 templates gebruiken `site.css?v=r06` en `site.js?v=r06` tegen oude langdurig gecachte assets. | R04 noemt LCP ≤2,5 s, INP ≤200 ms en CLS ≤0,1 op het 75e percentiel, afzonderlijk mobiel/desktop. Lokale functionele tests en screenshots zijn geen veldmetingen. Deze veldcriteria en Search Console-gegevens ontbreken nog. |

### Canonical, indexering en definitief domein

`website/generate.mjs` gebruikt uitsluitend de geconfigureerde `CWS_PUBLIC_ORIGIN` als canonicalbasis. De huidige releaseconfiguratie gebruikt de bestaande openbare oorsprong `https://cws-planning.pages.dev` en de applicatie `https://planning-cop.pages.dev`. In een productiebuild voor de openbare website wordt indexering aangezet; preview- en verificatiebuilds blijven `noindex,follow`. Formulier-/account-/betaalpagina’s, privacy/voorwaarden en de foutpagina blijven buiten de inhoudssitemap. `/inloggen/` is een openbare ingang maar geen indexeerbare productpagina.

Er is in deze bouw geen nieuw eigen domein gekozen of geconfigureerd. Zodra dat domein vaststaat, moeten canonicalbasis, sitemap, redirects, toepassingsoorsprong en publicatiecontrole in samenhang worden bijgewerkt. Dit is een externe configuratie-/productkeuze; een fictieve domeinnaam toevoegen zou geen afronding zijn.

`noindex` vervangt geen authenticatie. Bedrijfsgegevens, facturen en beheer blijven achter de bestaande Access- en servercontroles. Robots laat crawlers de noindexinstructie lezen en is geen privacygrens.

### Uitgevoerde controles

- Een gerichte lokale Chromiumrun van `r05-payment-ui.spec.mjs`, `r05-website.spec.mjs` en `r06-website.spec.mjs` had **37 geslaagde scenario’s**. Dit omvat bestaande betaalguards, vierstapsflow, hervatten, tours, modallogica, modulelinks en de expliciete fictieve demo’s.
- Na verbetering van Ganttscrolling, zoomen, datums en afdelingsbereik was de gerichte websitehertest **21/21 geslaagd**. De daarna aangebrachte mobiele kaartvariant, parallaxcorrectie en cachetokens zijn vervolgens in de gezamenlijke eindrun meegenomen. Die eindrun meldt 183 unit-, 124 integratie-, 13 statische en 215 browsercontroles geslaagd; de exacte commit hoort bij het releaseverslag.
- Screenshots op 1440, 768 en 390 px zijn bekeken. Root en platform-agent hebben daarnaast onafhankelijk de desktop/mobile home en mobiele modal beoordeeld. Een gevonden verouderde modalvoetnoot is opgelost.
- Statische controle over alle 41 routes vond geen ontbrekende interne bestemmingen/ankers/assets/srcsets, dubbele element-ID’s, onbenoemde formuliervelden of naamloze knoppen. De bestaande tarieventabel kreeg als concrete correctie een toegankelijk bijschrift en kolomscope.
- Cloud CUA bevestigde de desktopcompositie, taakselectie, vergroting/zoom en videohoofdstukken. De geautomatiseerde browserproeven gebruiken een echte lokale Chromiumbinary; de betaalantwoorden daarin zijn fixtures.

De gedeelde eindverificatie is groen; de exacte commit, deployment en live-uitkomst horen bij het gezamenlijke releaseverslag. Dit document kent geen voltooiingspercentage toe en behandelt externe Access-/Mollie-/mail-/Search Console-configuratie niet als bewezen door lokale tests.

## Bronbestanden

- `website/source.py`: bewerkbare pagina’s, formulier-/betaalstappen, module- en demonstratieroutes.
- `website/experience.py`: expliciete fictieve Gantt- en capaciteitsgegevens, tours en module-uitleg.
- `website/templates/` en `website/pages.json`: 41 gegenereerde bronpagina’s en metadata.
- `assets/website/site.js`: lokale demonstraties, modal, motion, authmethoden, review/checkout/hervatten.
- `assets/website/site.css`: merkstijl, responsive kaarten, leesbare modal en reduced motion.
- `tests/release/e2e/r05-website.spec.mjs`, `r05-payment-ui.spec.mjs`, `r06-website.spec.mjs`: functionele browserproeven en gerichte screenshots.

De websitegenerator is een deterministische auteursstap. De release zelf gebruikt de opgeslagen templates en heeft geen Pythonruntime nodig. De bestaande 19 applicatiemodules zijn door deze websitewijziging niet verwijderd of samengevoegd.

## Aanvullende labcontrole voorbereiden en uitvoeren

`scripts/review-website-lab.mjs` is voorbereid en alleen op JavaScriptsyntaxis gecontroleerd. Bij het opstellen van dit verslag is dit meetscript niet uitgevoerd; er zijn dus geen LCP-/CLS-resultaten uit deze nieuwe labcontrole geclaimd.

Het script vereist drie expliciete argumenten. Gebruik de openbare website-origin van de bedoelde staging- of productieomgeving en een reeds aanwezige Chrome/Chromiumbinary:

```sh
node scripts/review-website-lab.mjs \
  --base-url=https://cws-planning.pages.dev \
  --chrome=/absoluut/pad/naar/chrome \
  --output=/absoluut/pad/naar/lab-resultaten
```

Het script start geen bouw- of webserver en installeert niets. Per combinatie van route en apparaatprofiel voert het drie koude browserruns uit: `/`, `/functies/projectplanning/` en `/functies/capaciteitsplanning/`, in totaal 18 runs. Iedere run gebruikt een nieuwe anonieme browser/context, uitgeschakelde HTTP-cache, geblokkeerde serviceworkers, `nl-NL`, `Europe/Amsterdam`, een lichte kleurstand en normale beweging. Er is geen login, formulierinzending, screenshot, HTML-export of publicatie. Uitvoer blijft in de opgegeven map; URL-queries en fragmenten worden niet opgeslagen. Console-/pageerrors worden als telling en vingerafdruk vastgelegd, zonder ruwe paginagegevens.

| Labprofiel | Viewport / DPR | CPU-vertraging | CDP-netwerkcondities |
| --- | --- | --- | --- |
| Desktop | 1440 × 1000 / 1 | 1× t.o.v. de host | 20 ms minimum request-to-headers, 1.250.000 B/s download, 625.000 B/s upload |
| Mobiel | 390 × 844 / 3, touch/viewport-emulatie | 4× t.o.v. de host | 150 ms minimum request-to-headers, 200.000 B/s download, 93.750 B/s upload |

Dit zijn zelfgekozen, expliciete labcondities, geen claim over een bepaald telefoonmodel of een fysiek gemeten RTT. De echte browser-UA, browserversie, host-CPU en ingestelde condities worden in JSON vastgelegd. CPU-vertraging is relatief aan de host; OS/DNS/CDN-caches en de werkelijke achtergrond-/netwerklast worden niet gewist of gelijkgetrokken. Als het protocol de condities niet kan toepassen, wordt de run ongeldig en verschijnt geen stilzwijgend onbegrensde meting.

Een `PerformanceObserver` bewaart de laatste LCP-kandidaat vóór interactie en de grootste CLS-sessiewindow, zonder shifts met recente input. De eerste snapshot volgt na `load`, geladen fonts en acht seconden observatie. Daarna start een aparte scrollcontrole die ook lazy images controleert. Eerste viewport en complete pagina krijgen afzonderlijke netwerkbytetotalen; ook de CLS na de scrollcontrole staat apart. CDP registreert ontvangen bytes per request, Resource/Navigation Timing tevens transfer- en bodygroottes. Cross-origin timingvelden kunnen zonder Timing-Allow-Origin nul zijn.

JSON en Markdown tonen iedere run plus mediaan en spreiding van geldige runs. Ontbrekende beelden, HTTP-/console-/pageerrors, onjuiste routes, mislukte requests of niet toegepaste omstandigheden maken een run ongeldig. Een ongeldig resultaat wordt niet in de prestatiemediaan meegerekend. Het script berekent geen Lighthouse-score, INP of veld-p75. Gebruik de uitkomst als reproduceerbare technische aanwijzing en houd de veldcriteria van R04 p36 afzonderlijk.

Methodereferenties: [LCP](https://web.dev/articles/lcp), [CLS](https://web.dev/articles/cls), [Chrome DevTools Network](https://chromedevtools.github.io/devtools-protocol/tot/Network/) en [CPU-emulatie](https://chromedevtools.github.io/devtools-protocol/tot/Emulation/).
