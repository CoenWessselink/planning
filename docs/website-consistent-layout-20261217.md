# CWS Planning — uniforme openbare pagina's

Datum: 17 december 2026. Basis: main 5d55fdfcb743732321bf1a41e9f09e0ee67beec2.

## Wijziging

111 kennisbank-, praktijkgids-, vergelijking-, deel- en toolpagina's (37 per taal)
gebruiken de gerenderde kop en voettekst van de homepage in hun eigen taal.
Het bestaande SVG-logo, Open Sans, kleuren, inlog-/bestelknoppen en navigatie
zijn daardoor dezelfde als op de hoofdsite. De afzonderlijke tool- en leesstijlen
zijn beperkt tot de inhoud en kunnen het logo/menu/de voettekst niet meer aanpassen.
Taalkoppelingen verwijzen naar de echte vertaalde URL van hetzelfde artikel of tool.
Het mobiele menu ondersteunt openen, sluiten en Escape.

## Controle vóór publicatie

- Productiewebsitebuild: 396 bestanden, alle lokale verwijzingen gecontroleerd.
- 204 unieke indexeerbare URL's met titels, beschrijvingen, H1, canonicals en wederzijdse taalverwijzingen.
- 15 gerichte growth-/website-SEO-tests geslaagd, inclusief dezelfde merkcomponenten op alle 111 resourcepagina's en preview-noindex.
- Headless Chromium: homepage, NL/EN/DE-capaciteitsgids, Top 10 en calculator op desktop en mobiel; geen scriptfouten of horizontale overflow.
- Artikel/navigatie gecontroleerd op 320, 390, 768, 1024, 1200, 1280 en 1440 px; geen overlappende navigatie.
- Mobiel menu opent/sluit; Escape sluit en herstelt focus.
- NL → EN → DE navigeert naar juiste vertaalde slugs; vertaalde voettekst gecontroleerd.
- Calculator herberekent netto 136 naar 176 uur bij vijf in plaats van vier personen.
- Excel-download behoudt bestandsnaam CWS-projectplanning.xlsx.

## Gepubliceerd en live gecontroleerd

- Codecommit: e5fb8ebd12d52e75ad45853132a9e774282c0c44.
- Cloudflare Pages deployment: 204757a2.cws-planning.pages.dev, project cws-planning, branch main.
- Remote bronfingerprint gelijk aan de lokaal geteste bron: 6a07cc29a3b595164dd3aa9a2b7b546781220c2c898935d73e3b55a432f60ff0.
- Gevalideerd websitepakket: 509 bestanden; fingerprint 71669b9326eff7434112fba926d4455dca42e6320e57881df65d4acd4c0c8907.
- Alle 111 aangepaste pagina's op https://www.cws-planning.com/ antwoorden HTTP 200 en komen overeen met het gepubliceerde pakket, na terugvertaling van de door Cloudflare aangebrachte e-mailobfuscatie.
- Zowel het hoofddomein als het www-domein leveren de nieuwe vormgeving; redirect naar www werkt.
- De gedeployde capaciteitsgids is ook visueel in de browser gecontroleerd: correct SVG-logo, volledige hoofdnavigatie, taalkeuze, blauwe links, artikelkolom en inhoudsopgave.
- Publicatielog en controlebewijs: C:/Temp/CWS-Layout-20261217/ op de verbonden pc; live-audit.json bevat de 111 individuele resultaten.

