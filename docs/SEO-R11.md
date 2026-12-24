# CWS Planning · SEO R11 · 24 december 2026

Basis is CoenWessselink/planning, main op 1df9319. De wijziging betreft de openbare website cws-planning met bestaande Functions voor de betaalbevestiging. De app en demo houden hun bestaande versies. De bestaande CWS-websitegenerator levert taalkeuze, navigatie, productvoorbeelden, toestemmingsbeheer en styling. De vier aanvullende branches zijn interactieve rekenvoorbeelden, geen nieuwe bedrijfsmodules.

## Uitvoeren en controleren

Gebruik Node 24, npm ci en de productievariabelen CWS_PUBLIC_ORIGIN, CWS_APP_ORIGIN, CWS_APP_URL, CWS_DEMO_URL en CWS_PUBLIC_INDEXING uit de bestaande releaseconfiguratie. Voer npm run build:website uit. Het productieresultaat bevat 300 sitemaproutes. De dashboards, betaling en overige privépagina’s blijven uitgesloten. Op een proefomgeving blijft indexering uit. De gecontroleerde XLSX- en PDF-bestanden staan in scripts/growth/r11/resources. Regeneratie staat in downloads.py en downloads-source.mjs. De reguliere bouwstap gebruikt uitsluitend de opgeslagen uitvoer.

Controleer de tests website*, organic, *billing* en deployment-review onder tests/release/unit met node --test. Gebruik LF voor de vastgelegde bronbestanden die de mediacontrole byte voor byte vergelijkt. Voer node scripts/growth/r11/audit.mjs uit voor de gegenereerde site en herhaal na publicatie met --live voor de openbare steekproef. Controleer in de websitebundel wrangler.website.toml als wrangler.toml, dist-website als dist, de map functions, copyPrivateSharedModules en validatePublicRoutes uit scripts/build-release.mjs. Publiceer uitsluitend deze bundel naar Cloudflare Pages cws-planning. Herstel bij problemen de voorgaande Pages-deployment 54522572. Bestaande betalingen hebben geen statistiektabellen nodig.

## Meting per landingspagina

Gebruik scripts/growth/r11/organic.sql eenmalig op de aangesloten D1-binding DB. Alleen twee nieuwe tabellen en een index worden aangemaakt. Lees uitsluitend geaggregeerde dagcijfers met scripts/growth/r11/report.sql. Er is geen openbaar rapportendpoint. Wijzig bij nieuwe sitemaproutes de letterlijke lijst in functions/api/_organic.js en controleer met de audit.

De bezoeker moet toestemming geven. Eerdere weigeringen blijven geldig. Een verwijzing door Google zonder herkende advertentieparameters geeft een indicatie van organisch verkeer. In hetzelfde tabblad gedurende maximaal 24 uur kan de succesvolle terugkeer van de gastbetaling meetellen. Alleen door de server als live en betaald bevestigde bestellingen met actieve toegang tellen mee. De telling omvat geen latere facturen, betalingen via een ander tabblad, alle proefconversies of latere terugbetalingen. Geen betaling of zoekterm naar Analytics. Vergelijk datum en startpagina met de geaggregeerde zoektermen in Search Console. Dit geeft geen individueel koopbewijs per zoekwoord. De GA4-gebeurtenis template_download registreert de klik, niet het openen van een document.

## Publicatie en verwijzingen

Start bij de gratis downloadpagina en de twee uitgewerkte gidsen. Vraag de vakredactie of klant zelf te beoordelen of het voorbeeld voor hun lezers bruikbaar is. Geen wederzijdse links als voorwaarde, gekochte plaatsing of fictieve referenties.

- https://www.cws-planning.com/functies/gratis-tools/excel-planning-template/#downloads
- https://www.cws-planning.com/functies/praktijkgids/werkplaatsplanning-staalbouw/#praktijkproef
- https://www.cws-planning.com/functies/praktijkgids/bouwplanning-aannemer/#praktijkproef

### Voor de gratis productaanmelding bij G2 en Capterra

Productnaam CWS Planning. Aanbieder CWS Projectmanagement & Engineering. Categorieën Project Management, Resource Management en Construction Scheduling, voor zover beschikbaar. Productpagina https://www.cws-planning.com/en/ . Demo https://www.cws-planning.com/en/demo/ . Tarieven https://www.cws-planning.com/en/tarieven/ . Invoer via https://www.g2.com/add_product_requests/new na verificatie van het bedrijfsaccount.

CWS Planning helps contractors, fabricators and installation teams coordinate projects, people and equipment. Place tasks on a Gantt chart, compare required hours with available capacity and share a revised schedule with the crew. Try a sample project before importing your own schedule. The web interface is available in Dutch, English and German. Five user accounts are included per company. Online ordering currently requires a Dutch billing address.

### Concept voor een vakredactie

Hoe houd je de afgesproken vracht als de werkplaats zes lasuren tekortkomt? In ons uitgewerkte voorbeeld is per werkdag te zien waar de uren knellen en welke keuze ruimte vrijmaakt. De bijbehorende planning is gratis te downloaden, ook zonder CWS-account. Als dit aansluit bij jullie lezers, mogen jullie naar het rekenvoorbeeld verwijzen.
