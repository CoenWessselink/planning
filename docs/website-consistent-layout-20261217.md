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

Dit is een wijziging aan de openbare presentatie. Publicatie en de daaropvolgende
live-controle moeten bij de daadwerkelijke release worden vastgelegd.
