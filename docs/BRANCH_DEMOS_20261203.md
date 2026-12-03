# Branchevoorbeelden en vindbaarheid — 3 december 2026

## Doel en bron

De gebruiker vroeg om extra branches voor CWS Planning, bijbehorende demo’s en SEO, met een aantrekkelijke presentatie die bruikbaar blijft. De uitbreiding is gebaseerd op de planningbron na `f0dcf9af6747f3fa7a6617c27b8dd8ba08b1337f` en samengevoegd met de later gepubliceerde taal- en klantflows uit `0b92f9332e4d8d5f1770af4118e67861defbd43e`. De bestaande Gantt-bewerking, 19 modules, betalingen en bedrijfsscheiding blijven de basis.

De drie bestaande branches blijven beschikbaar: staalbouwer, aannemer en projectontwikkelaar. Toegevoegd zijn installatiebedrijf, machinebouwer, interieurbouwer, prefab en houtskeletbouw, dak- en gevelbedrijf, infra en GWW, engineering- en tekenbureau, onderhoud en renovatie. Dit zijn toepassingen van projectplanning, afdelingen, taken en uren; de branchepagina’s voegen geen claims over ERP/MRP, CAD, technische berekeningen of automatische storingsdispatch toe.

## Onderhoudbare inhoud

- `website/branches.json` bevat de elf marketingvoorbeelden, metadata, fotoverwijzingen, vier afdelingen/taken, drie fictieve projecten, oefening en FAQ per branche.
- `website/branches.py` rendert de branchepagina’s en overzichten binnen de bestaande websiteopmaak. `website/source.py` maakt de gecontroleerde templates en paginamanifesten; `website/generate.mjs` levert de canonicals, sitemap, breadcrumbs en sociale previews.
- `js/demo/fixtures.js` bevat de uitvoerbare, fictieve projecten. `branch-catalog.test.mjs` vergelijkt namen, projecten, afdelingen, taken en groepen met de website. `public-demo.test.mjs` vergelijkt de frontend en de servercatalogus en toetst de voorbeelden met de echte capaciteitsberekeningen.
- De elf voorbeelden bevatten samen 33 projecten. Nieuwe voorbeelden en **Opnieuw beginnen** gebruiken de actuele Amsterdamse week. Bewaarde wijzigingen schuiven niet automatisch op en blijven per bezoeker en branche gescheiden.
- Foto’s zijn echte stockbeelden; bron, maker, licentie, afmetingen en bestandsnamen staan in `website/branch-media.json`. De pagina’s benoemen fictieve demoprojecten en sfeerfotografie. Er worden geen klantreferenties gesuggereerd.

Voor marketing, metadata en demo geldt: houd het branche-id gelijk en laat de cataloguscontrole slagen. Verander bestaande ids niet zonder migratie van bewaarde demo’s en links.

## Bezoekersroute

Een branchepagina verwijst naar `/demo/aanvragen/?sector=<bekend-id>`. De aanvraag blijft verplicht. De serverhandoff wordt eerst op de bekende demo-origin, vaste `/start/`-route en getekend fragment gecontroleerd. Alleen een geldige branchehint en `nl`, `en` of `de` kunnen daarna als publieke hints worden toegevoegd; persoonsgegevens en willekeurige retour-URL’s worden niet doorgegeven.

Na de aanvraag staat de gekozen branche herkenbaar bovenaan. De bezoeker kiest bewust een demo. Zoek- en groepsfilters houden elf opties overzichtelijk, ook op mobiel. Wisselen en resetten blijven beperkt tot de eigen voorbeelden. Het token wordt na de overdracht direct uit de URL verwijderd. Een verlopen sessie bewaart uitsluitend de gevalideerde branche- en taalhint.

De branche-interface gebruikt dezelfde Nederlandse, Engelse en Duitse taalkeuze als de website, klantflow en app. De catalogi bevatten de nieuwe uitleg, filters, aanvraagstatus en rondleidingen. De websitegenerator markeert uitsluitend eigen presentatietekst. Projectnamen, taaktitels, afdelingsgegevens en opgeslagen gebruikerswijzigingen blijven gegevens en worden niet automatisch vertaald. De fictieve projectnamen op de website verwijzen daardoor herkenbaar naar dezelfde voorbeelden in de demo.

De taalkeuze en de branchehint worden afzonderlijk gevalideerd en samen door de aanvraagroute doorgegeven. Controleer zowel de expliciete vertaalcatalogi als de werkelijk weergegeven pagina’s en browserroute; alleen het behoud van een `lang`-parameter is geen vertaalbewijs.

## Publicatie en demodatabase

`demo_sessions.selected_sector` had oorspronkelijk een databasecontrole met uitsluitend drie ids. Migratie `demo/migrations/0002_expand_demo_sectors.sql` breidt de controle uit naar elf, behoudt alle sessiekolommen en unieke tokenhashes, herstelt de expiry-index en laat gebruikte grants intact.

Pas deze migratie uitsluitend toe op de expliciet gecontroleerde `DEMO_DB`, na export/herstelpunt en schemacontrole. De gewone productieplanningsdatabase heeft voor deze uitbreiding geen migratie nodig. Wrangler verwerkt een migratie transactioneel. De regressietest controleert zowel behoud van sessies als rollback na een onderbroken tabelvervanging. Zie de officiële uitleg over [D1-migraties](https://developers.cloudflare.com/d1/reference/migrations/) en [D1-transacties](https://developers.cloudflare.com/d1/sql-api/sql-statements/).

De bestaande releaseprocedure blijft leidend: een schone, definitieve commit, `npm run verify`, een bij dezelfde bron passend verificatierapport en manifest, daarna demo → app → website. Controleer vóór publicatie de actuele hoofdbranch zodat gelijktijdige wijzigingen behouden blijven. De livecontrole omvat branchepagina’s en assets, sitemap/canonicals en de echte aanvraag→demokeuze→planning-route.

## SEO-basis

Iedere branche heeft een eigen werkproces, oefening, projectvoorbeelden, titel en beschrijving, aangevuld met relevante interne functielinks. Dit volgt het uitgangspunt van [Google Search Central over bruikbare inhoud voor bezoekers](https://developers.google.com/search/docs/fundamentals/creating-helpful-content). Het zijn inhoudelijk verschillende toepassingen, geen identieke pagina’s met alleen een andere plaats- of branchenaam. Er worden geen zoekvolumes, gegarandeerde posities, beoordelingen of verzonnen publicatiedatums opgegeven.

De demoaanvraag en beschermde demo blijven niet-indexeerbaar. De echte branchepagina’s worden via de bestaande canonieke website-origin opgenomen in de sitemap. De actieve bronconfiguratie en domeinstatus bepalen de URL; een voorgesteld alternatief domein wordt niet stilzwijgend als actief gebruikt.

## Bewijsgrens

Dit document beschrijft de implementatie en verplichte controles. De definitieve uitvoering en resultaten staan in het releaseverificatielog en de deploymentuitvoer bij dezelfde commit. Een inhoudelijke broncontrole vervangt geen werkende browsertest of gecontroleerde livepublicatie.
