# SEO-inrichting CWS Planning — 3 december 2026

## Reikwijdte en status

De websitebron is gecontroleerd en aangepast ten opzichte van commit `33564515a3e69710d1adef6f62e6766c3a970e2a`. De site bevat nu 48 routes: dezelfde 38 indexeerbare informatiepagina’s en 10 pagina’s met `noindex`, waaronder aanmelden, betalen en de juridische documenten. Er zijn geen extra pagina’s toegevoegd om zoekwoorden te herhalen.

Deze notitie beschrijft de lokale SEO-controle. Publicatie, DNS, het opvragen van productieheaders en Google Search Console worden afzonderlijk gecontroleerd bij de release. De notitie is geen bewijs dat Google de pagina’s al heeft geïndexeerd of dat een bepaalde positie wordt gehaald.

## Aangepast

- Alle 38 openbare informatiepagina’s hebben een eigen titel en omschrijving, afgestemd op hun onderwerp. De manifestmetadata, HTML-title, description, Open Graph en Twitter-metadata worden uit dezelfde bron opgebouwd. De generator controleert dubbele routes, ontbrekende metadata en het aantal H1-koppen.
- De startpagina benoemt projectplanning en capaciteit direct. De staalbouw-, aannemer- en projectontwikkelaarpagina’s leggen elk een concreet werkproces uit. De 19 bestaande modulepagina’s bevatten eigen uitleg over gebruik, samenhang en grenzen. De teksten beschrijven functies die de broncode ondersteunt; er zijn geen klanten, beoordelingen, meetbare besparingen of garanties verzonnen.
- De capaciteitsuitleg onderscheidt capaciteit en benodigde uren in de geselecteerde periode van vaste projectbudgetten en totalen van de hele planning. Contextuele links verbinden de relevante functies, branches, demo en tarieven.
- Kruimelpaden volgen de bestaande, navigeerbare structuur. De zichtbare links en `BreadcrumbList` verwijzen naar dezelfde bovenliggende pagina’s; een niet-bestaande tussenroute wordt overgeslagen.
- `Organization`, `WebSite` en `WebPage`/`ContactPage` zijn gekoppeld met vaste identifiers. De organisatiegegevens gebruiken de gecontroleerde handelsnaam en contactgegevens. Er zijn geen gefingeerde reviews, ratings of video-publicatiedata toegevoegd.
- Productiecanonicals verwijzen consequent naar `https://www.cws-planning.nl`. De productiesitemap bevat precies de 38 openbare informatiepagina’s. Preview heeft `noindex` en een lege sitemap. Account-, betaal- en juridische pagina’s blijven buiten de sitemap; de juridische downloads krijgen ook een `X-Robots-Tag`.
- Het bestaande Pages-hostname houdt dezelfde canonicalbestemming. Er is geen algemene hostname-redirect toegevoegd die API’s, webhooks of andere hosts zou kunnen raken.
- De HTML wordt vooraf gegenereerd: kerntekst, navigatie, metadata en juridische inhoud vereisen geen client-rendering. Afbeeldingen houden hun afmetingen, responsieve bronnen en lazy loading waar passend; `decoding="async"` is toegevoegd.
- De lokale Open Sans-fonts kregen drie herleidbare Latin-subsets en preload voor regular/bold. De oorspronkelijke fonts blijven beschikbaar voor aanvullende tekens. De drie subsetbestanden zijn samen 69.836 bytes tegenover 183.288 bytes voor de oorspronkelijke drie WOFF2-bestanden. Dat is een bestandsvergelijking, geen belofte van dezelfde reductie op elke pagina; pagina’s met aanvullende tekens kunnen ook een volledig font laden.
- De subsetgenerator behoudt de oorspronkelijke tekenbreedtes. Voor alle 502 tekens in iedere subset zijn de advance widths vergeleken met het oorspronkelijke font, zonder verschillen. De oorspronkelijke copyrightvermelding, wijzigingsvermelding en volledige Apache 2.0-licentie zijn opgenomen.
- Mobiele koppen, contentgrids en juridische tabellen zijn gecorrigeerd zodat lange Nederlandse woorden geen horizontale pagina-overflow veroorzaken. Brede tabellen scrollen binnen hun eigen kader. De bestaande visuele stijl blijft behouden.
- Alle pagina’s linken in de footer naar voorwaarden, privacy, verwerkersovereenkomst en gegevens/overstappen. Publieke contact- en demoformulieren vragen om kennisname van de privacyinformatie bij het verwerken van de aanvraag.

## Gerichte verificatie

Uitgevoerd met Node 24.22.3 en Chromium 158.0.8127.0, met de standaard Playwright-launchinstellingen.

| Controle | Uitkomst |
| --- | --- |
| `node --test tests/release/unit/website-seo.test.mjs tests/release/unit/domain-migration.test.mjs` | 9 tests geslaagd; 0 mislukt |
| Bouw van de gegenereerde website | 48 pagina’s; juridische downloads en fonts worden meegenomen |
| Browsercontrole van alle 48 routes op 1440, 390 en 320 px breedte | 144/144 weergaven zonder horizontale pagina-overflow, page errors, ontbrekende H1 of foutstatus |
| Laatste gerichte controles op zes pagina-/breedtecombinaties | Geen page errors, overflow of onvolledig geladen beelden; fontaanvragen vastgelegd |
| Visuele inspectie | Home en staalbouw op 390 px, voorwaarden en DPA op 320 px, exitdocument op 1440 px; bestaande uitstraling en leesbare content behouden |
| Fontvergelijking | 3 × 502 tekens; geen gewijzigde advance width |

De SEO-regressietests controleren unieke en consistente metadata, samenhang tussen zichtbare kruimelpaden en schema, geldige interne fragmentlinks, en uitsluiting van private routes en juridische downloads uit de zoekmachine-inrichting. Een aanvankelijk verouderde privacy-fragmentlink is hiermee gevonden en gecorrigeerd. De volledige verplichte releasegate blijft een afzonderlijke stap.

## Gecontroleerde laadproeven

Het bestaande script `scripts/review-website-lab.mjs` is ongewijzigd gebruikt voor drie runs per route en apparaatprofiel, met een nieuwe browsercontext, uitgeschakelde HTTP-cache, acht seconden observatie na load en een daaropvolgende controle van lazy images. Desktop: 1440 × 1000, DPR 1, CPU 1×, 20 ms netwerklatentie, 1.250.000 B/s download. Mobiel: 390 × 844, DPR 3, CPU 4×, 150 ms, 200.000 B/s. Beide versies draaiden op dezelfde lokale host; echte CDN-, DNS- en hostbelasting vallen buiten deze controle.

Onderstaande medianen gebruiken uitsluitend geldige runs. Voor de twee functiepagina’s waren zowel vóór als na de wijzigingen alle drie runs per profiel geldig.

| Profiel / pagina | LCP vóór → na | CLS vóór → na | Eerste ontvangen bytes vóór → na |
| --- | --- | --- | --- |
| Desktop / projectplanning | 336 → 348 ms | 0,0005 → 0 | 377.924 → 336.722 |
| Desktop / capaciteitsplanning | 320 → 344 ms | 0,0007 → 0 | 372.901 → 333.530 |
| Mobiel / projectplanning | 1.660 → 1.652 ms | 0,0812 → 0,0001 | 377.924 → 336.722 |
| Mobiel / capaciteitsplanning | 1.644 → 1.620 ms | 0,0022 → 0 | 372.901 → 333.530 |

De eerste bytes daalden hier ongeveer 10,9% en 10,6%, terwijl extra uitleg en juridische verwijzingen zijn toegevoegd. De kleine LCP-verschillen bewijzen geen algemene snelheidsverbetering; desktop werd in deze proeven iets trager. De mobiele layoutverschuiving op projectplanning was in deze proeven veel kleiner.

**Home heeft geen geldige labmediaan.** In beide versies annuleerde Chromium tweemaal een aanvraag van hetzelfde hero-srcset-bestand voordat dat bestand met HTTP 200 volledig geladen werd. De strikte bestaande health-check markeerde daarom alle zes home-runs per versie ongeldig. De criteria zijn niet versoepeld. De afzonderlijke beeldcontrole constateerde wel complete beelden, zonder HTTP- of JavaScript-fouten. Er wordt geen home-performancescore gerapporteerd.

Na deze laadproef is de unicode-range van de volledige fontfallback beperkt tot zijn werkelijke aanvullende tekendekking. De laatste browsercontroles bevestigen de uiteindelijke fontbestanden en weergave. Er is geen tweede volledige benchmark uitgevoerd voor die beperkte CSS-correctie of de distributie van de licentietekst.

Dit zijn lokale labobservaties, geen Lighthouse-score, geen meting van INP en geen veldpercentiel van echte bezoekers. Search Console/Core Web Vitals en indexering moeten na publicatie op echte gegevens worden beoordeeld. De directe publieke WWW-controle was vanuit deze lokale omgeving niet bereikbaar; de productiecontrole wordt via de toegestane release-/Search Console-route uitgevoerd.

## Afgezonderd bewijs

De ruwe meetbestanden en screenshots zijn gescheiden van de gepubliceerde website opgeslagen onder `/workspace/scratch/b4a5d7193841/seo-proof/`:

- `baseline-valid/website-lab-2026-12-03T14-47-51.226Z.json` en `.md`: ongewijzigde baseline op commit `33564515`.
- `after-fonts/website-lab-2026-12-03T14-54-55.363Z.json` en `.md`: vergelijkende laadproef met de nieuwe content en fonts.
- `browser-final/browser-crawl.json`: alle 144 route-/breedtecontroles, met `failures: []`.
- `browser-final/*.png`: volledige opnamen van geselecteerde pagina’s op de drie breedtes.
- `visual/visual-review.json` en `visual/*.png`: zes laatste controles, inclusief geladen fonts en beelden, plus de visueel bekeken viewportopnamen.

De mappen `baseline/` en `after/` bevatten eerdere afgebroken technische aanlopen en zijn **niet** gebruikt voor de tabel of de conclusie.

## Primaire richtlijnen

- [Google Search Essentials](https://developers.google.com/search/docs/essentials) en [SEO Starter Guide](https://developers.google.com/search/docs/fundamentals/seo-starter-guide): bruikbare, toegankelijke pagina’s, beschrijvende metadata en crawlbare links.
- [Canonical-URL’s](https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls) en [sitemaps bouwen](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap): consistente voorkeurs-URL’s en alleen relevante indexeerbare pagina’s aanbieden.
- [Breadcrumb structured data](https://developers.google.com/search/docs/appearance/structured-data/breadcrumb) en [Organization](https://developers.google.com/search/docs/appearance/structured-data/organization): feitelijke entiteiten en herkenbare navigatiestructuur.
- [Software-app structured data](https://developers.google.com/search/docs/appearance/structured-data/software-app): geen ontbrekende review/rating verzinnen om een rich result mogelijk te maken.
- [Web Vitals](https://web.dev/articles/vitals): onderscheid tussen labdiagnostiek en veldmetingen, inclusief INP.
- [Cloudflare Pages redirects](https://developers.cloudflare.com/pages/configuration/redirects/): beperkingen van Pages-redirectregels en de relatie met Functions; daarom geen ongeteste algemene hostname-redirect ingevoerd.

De onderhoudbare inhoud staat in `website/seo-content.json` en `website/seo.py`. De juridische bron blijft afzonderlijk in `website/legal-content.json` en `website/legal.py`; `website/source.py` past beide hooks toe en genereert de templates. Nieuwe juridische teksten kunnen daardoor worden gepubliceerd zonder de SEO-inhoud te overschrijven.
