# R06 — documenten en zoeken

## Gedrag en gegevensbehoud

De documentmodule gebruikt de bestaande bedrijfsgebonden bestandsopslag. Migratie `0010_documents_r06.sql` voegt uitsluitend metadata en een index toe. Bestaande bestanden blijven bedrijfsdocumenten met toegang voor actieve bedrijfsleden. Bestandsbytes, bestands-ID, checksum en oorspronkelijke uploadinformatie blijven behouden wanneer metadata wordt gewijzigd.

De documentweergave biedt zoeken op bestandsnaam, project en revisie, filters voor project, bestandstype, categorie en toegang, en paginering. Uploaden kan via een bestandskiezer of door meerdere bestanden naar de dropzone te slepen. Project, revisie, categorie en toegang worden vooraf gekozen en servermatig gevalideerd. Revisie is een leesbaar metadataveld; het vervangen van bestandsbytes is geen onderdeel van deze wijziging.

## Toegang

| Toegang | Wie kan lezen? | Wie kan wijzigen of verwijderen? |
| --- | --- | --- |
| Bedrijf | Actieve leden van hetzelfde bedrijf | Bedrijfsbeheerder en schrijvende bedrijfsrollen |
| Projectteam | Expliciet gekozen actieve bedrijfsleden en bedrijfsbeheerders | Bedrijfsbeheerder en de uploader met schrijfrechten |
| Beheerders | Bedrijfsbeheerders | Bedrijfsbeheerders |

Een project-ID is geen bewijs van teamlidmaatschap. Projectteamdocumenten vereisen daarom een bestaand project én een expliciete lezerslijst. De uploader moet zichzelf opnemen wanneer deze geen beheerder is. De lijst accepteert alleen actieve leden van het geselecteerde bedrijf. Een gedeactiveerde gebruiker verliest via de bestaande bedrijfscontrole ook toegang tot bestanden.

Dezelfde toegangscontrole geldt voor lijsten, zoekresultaten, directe downloads, afbeeldingsvoorbeelden en verwijderverzoeken. Niet-zichtbare bestanden leveren een 404 op. De lijst met gekozen lezers wordt alleen aan gebruikers met beheerrechten voor het bestand getoond. Bestanden van een ander bedrijf zijn niet bereikbaar met een bekend bestand-ID.

Het actieve bedrijfslogo blijft een bedrijfsdocument zonder projectkoppeling. Een logo kan niet via documentmetadata worden afgeschermd voor gewone bedrijfsleden.

## Gelijktijdige wijzigingen

Elke metadatawijziging gebruikt `metadataVersion`. De aangeleverde `baseVersion` moet overeenkomen met de rij die de server voor die aanvraag heeft gelezen en geautoriseerd. De uiteindelijke update en verwijderactie controleren opnieuw exact die rijversie. Daardoor kan een voorspelde toekomstige versie geen gelijktijdige toegangsbeperking overschrijven. Bij een conflict antwoordt de API met 409 en moet de gebruiker opnieuw laden.

Metadatawijzigingen worden gelogd met oude en nieuwe waarden. Een metadatawijziging raakt de bestandinhoud of checksum niet. De bestaande opslagquota en bestandstypecontroles blijven servermatig actief.

## API

- `GET /api/files?q=Atlas&projectId=P1&type=pdf&category=tekening&audience=project&limit=50&offset=0` geeft uitsluitend toegankelijke resultaten, het totale resultaatenaantal en de paginastatus.
- `GET /api/files?action=options` geeft projecten uit de actuele bedrijfsplanning, categorieën, bestandstypen en, voor schrijvende rollen, actieve bedrijfsleden.
- `POST /api/files?name=...&projectId=...&revision=R02&category=tekening&audience=project&readers=...` bewaart de ruwe bestandsbody met gevalideerde metadata.
- `PATCH /api/files?id=...` accepteert `baseVersion`, `projectId`, `revision`, `category`, `audience` en `readerEmails`.
- `GET /api/files?id=...` downloadt de oorspronkelijke bytes. `preview=1` staat uitsluitend een afgeschermd inline afbeeldingsvoorbeeld toe voor PNG, JPEG of WebP.
- `DELETE /api/files?id=...` verwijdert alleen een bestand waarvoor de actuele gebruiker beheerrechten heeft.

Schrijfverzoeken blijven gebonden aan de geselecteerde bedrijfscontext en dezelfde origin. De nieuwe velden moeten via de migratie aanwezig zijn voordat de nieuwe API wordt gepubliceerd.

## Globaal zoeken

Globaal zoeken toont expliciet welk bedrijf wordt doorzocht. Vanaf twee tekens wordt de document-API na een korte debounce geraadpleegd. De bestaande lokale resultaten blijven bruikbaar wanneer de bestandszoekvraag mislukt. Documentresultaten openen de documentmodule met bestands-ID en zoekterm, waar het betreffende document wordt gemarkeerd.

Elke zoekopdracht bewaart de bedrijfs-ID en aanvraagvolgorde. Reacties voor een inmiddels ander bedrijf, een oude zoekopdracht of een onverwachte bedrijfs-ID worden verworpen. Oude documentresultaten worden niet naar een ander bedrijf overgenomen. De zoekactie schrijft geen planningsgegevens.

## Verificatie

De gerichte integratietests gebruiken SQLite met alle echte D1-migraties en de API-handlers. Ze controleren bytebehoud, filters, paginering, toegangsgrenzen, bestaande projecten, expliciete actieve lezers, metadata-CAS, auditgegevens en logobescherming. Een interleavingtest beperkt de toegang direct na de geautoriseerde rij-read en bewijst dat zowel de oude als een voorspelde toekomstige versie wordt geweigerd.

De zoektests controleren meerdere documenten binnen één project, bedrijfswisseling, reacties in omgekeerde volgorde en netwerkfouten. De browserproeven in `tests/release/e2e/r06-documents.spec.mjs` gebruiken de echte lokale portal/API en controleren uploaden, metadata wijzigen, filteren, downloaden, globaal zoeken, drag-and-drop en een smalle mobiele viewport. De release-evaluatie legt apart vast welke browserproeven en productiecontroles daadwerkelijk zijn uitgevoerd; het bestaan van een testspecificatie geldt niet als een geslaagde test.
