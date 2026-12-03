# CWS Planning R05 — gebruikers- en beheerhandleiding

Deze handleiding beschrijft de R05-broncode en inrichting op 1 december 2026. Zij legt uit hoe gebruikers met hun eigen bedrijfsomgeving werken en hoe een beheerder de twee Cloudflare-projecten voorbereidt en uitgeeft. Een beschreven functie of gereserveerde hostname is geen bevestiging van een productiepublicatie; daarvoor zijn de releasegegevens en de controle op de gepubliceerde versie bepalend.

## Huidige uitgangspunten

| Onderdeel | Inrichting en status |
|---|---|
| Werkapp | Bestaande host: `https://planning-cop.pages.dev`. R05 gebruikt `/app/` voor de planning en `/beheer/` voor bedrijfsbeheer. |
| Openbare website | `https://cws-planning.pages.dev` is gereserveerd. De bron bevat publieke pagina's, betaalpagina's, SEO en media; deze handleiding meldt de nieuwe site niet als live. |
| Eigen domein | Een gekozen domein kan later worden gekoppeld. De publieke website en beschermde app houden ieder hun eigen origin, bijvoorbeeld het hoofddomein en `app.<domein>`. Er is geen definitieve nieuwe domeinnaam vastgelegd. |
| Bestaande gegevens | De oorspronkelijke planning en bestaande gebruikers blijven gekoppeld aan de interne bedrijfsomgeving `internal`. Nieuwe bedrijven krijgen een eigen lege planning. |
| Betalen | Mollie-integratie is gebouwd. Live Mollie-sleutels, goedgekeurde prijzen, definitieve verkopergegevens en verkoopvoorwaarden zijn nog niet gekoppeld of vastgesteld. Online betalen blijft geblokkeerd zolang de benodigde configuratie ontbreekt. |
| Uitnodigingsmail | Er is nog geen Resend-koppeling met afzender ingericht. Uitnodigingen kunnen als persoonlijke link worden aangemaakt; dat betekent niet dat een e-mail is verzonden. |
| Bestanden | R2 is niet voor dit traject op het account geactiveerd. Zonder R2-binding gebruikt de app private, begrensde D1-opslag. |

De bronrepository is [CoenWessselink/planning](https://github.com/CoenWessselink/planning). Gebruik de commit in het releasebewijs om vast te stellen welke versie is gecontroleerd en uitgegeven.

## Inloggen en een bedrijf aanmelden

Op de openbare website kiest een gebruiker **Inloggen** of **Aan de slag**. De bedrijfsomgeving loopt via Cloudflare Access. De beschikbare inlogmethode, zoals een e-mailcode of een gekoppelde zakelijke identiteit, wordt bepaald door de Access-inrichting. Een klant hoeft voor het gebruik van CWS geen eigen Cloudflare-dashboardaccount te beheren.

Na het inloggen controleert CWS het geverifieerde e-mailadres, het bedrijfslidmaatschap, de rol en de bedrijfsstatus. De websiteknop of een bedrijfs-ID verleent op zichzelf geen toegang.

Een nieuw bedrijf aanmelden:

1. Open **Bedrijfsbeheer → Bedrijven** en kies **Bedrijf toevoegen**. De aanmeldroute kan het formulier ook direct openen.
2. Vul de bedrijfsnaam, het contactadres en je naam in.
3. Kies **Bedrijf aanmaken**. Je wordt beheerder van de nieuwe bedrijfsomgeving.
4. Het bedrijf staat eerst **In afwachting** (`pending`). De planning wordt beschikbaar na toegestane activering.
5. Zolang online betalen nog niet is ingericht, kan de platformbeheerder de bedrijfsomgeving handmatig activeren. Een latere betaalroute activeert alleen na een serverzijdig gecontroleerde livebetaling.

Een bedrijf kan dus klaarstaan terwijl het abonnement nog niet is afgerond. Een onderbroken betaalroute hoeft geen tweede bedrijf op te leveren.

**Toegang tot de aanmeldpagina blijft afhankelijk van Cloudflare Access.** `CWS_SIGNUP_ENABLED=true` maakt bedrijfsaanmaak binnen CWS mogelijk, maar voegt geen klantadres toe aan een externe Access-policy. Als de inlogpoort alleen bestaande interne adressen toestaat, moet de beheerder die policy eerst passend voor de beoogde klanten inrichten. CWS-lidmaatschap en rollen blijven daarna afzonderlijk vereist.

## Bedrijf kiezen en veilig wisselen

Onder **Bedrijven** staan de organisaties waarvan je actief lid bent. **Open planning** opent de werkapp; **Beheren** opent het bedrijfsbeheer. De bedrijfsnaam in de bovenbalk maakt zichtbaar in welke omgeving je werkt. Eén e-mailadres kan in verschillende bedrijven verschillende rollen hebben.

Een wissel geldt voor de geselecteerde bedrijfscontext van de browsersessie. Reeds geopende tabbladen krijgen een blokkering zodra hun bedrijf of identiteit niet meer overeenkomt. Open de juiste omgeving opnieuw voordat je verdergaat. Eventuele nog niet opgeslagen wijzigingen blijven gekoppeld aan de oorspronkelijke identiteit en het oorspronkelijke bedrijf; de herstelknop kan daarvan een download maken.

Wanneer **Nog niet opgeslagen** of **Verschil beoordelen** wordt getoond, is een wijziging nog niet door de gedeelde opslag bevestigd. Houd het scherm open en gebruik de aangeboden herstelacties. De melding **Alles opgeslagen** duidt op een bevestigde opslag; controleer bij belangrijke wijzigingen ook na herladen.

## Een bedrijfsomgeving inrichten

### Bedrijfsgegevens en logo

Ga als bedrijfsbeheerder naar **Bedrijfsgegevens**. Hier staan bedrijfsnaam, contactadres, telefoon, website, adres, land, registratie- en btw-nummer, factuuradres per e-mail en bedrijfskleur. Sla de wijzigingen expliciet op.

Via **Logo toevoegen** upload je PNG, JPG of WebP, maximaal 2 MB. Het logo wordt een privébestand van het bedrijf. **Logo verwijderen** maakt de logokoppeling los; het originele bestand blijft bij **Bestanden** staan. Een bestand dat nog als bedrijfslogo is gekoppeld, kan niet rechtstreeks worden verwijderd. Kies eerst een ander logo of verwijder de koppeling.

De interne omgeving behoudt de bestaande bedrijfsbranding waar die al in de planning is vastgelegd. Een nieuwe bedrijfsomgeving gebruikt de eigen naam en het eigen logo. Afdrukken gebruiken de bedrijfscontext van de betreffende planning.

### Afdelingen, medewerkers en kalender

Richt afdelingen in via **Planning → Apps → Instellingen**. Afdelingen worden alleen daar als stamgegevens toegevoegd of verwijderd. Een afdeling verwijderen wist de bestaande projecturen en historische verwijzingen niet. Stel daarna medewerkers/resources, werkweken en niet-werkbare dagen in, zodat de capaciteitsberekening bij het bedrijf past.

Maak vervolgens een eerste project en controleer de projecturen per afdeling. Een nieuw project krijgt **In te plannen**. Opgeslagen Gantt-fasen maken het project **Ingepland**. **Gereed** wordt handmatig gekozen; afgeronde projecten staan apart van de actieve projecten onder **Alle**.

### De 19 modules

Het beschikbare pakket en de gebruikersrol bepalen welke onderdelen worden aangeboden en welke wijzigingen toegestaan zijn.

| Module | Hoofdgebruik |
|---|---|
| Dashboard | Overzicht van de planning en aandachtspunten |
| Projecten | Projectgegevens, status en uren per afdeling |
| Gantt | Fasen, taken, afhankelijkheden, planning en revisies |
| Capaciteit | Beschikbaarheid en geplande belasting vergelijken |
| Afdelingsplanning | Werk verdelen over de eigen afdelingen |
| Werkvoorraad | Beschikbaar en nog te plannen werk bekijken |
| Resources | Medewerkers en overige planningsmiddelen beheren |
| Conflicten | Knelpunten in de planning onderzoeken |
| Mijn werk | Werk vanuit het medewerkersperspectief bekijken |
| Rollen & rechten | Rollen en toegangscontext inzichtelijk maken |
| Projectoverzicht | Voortgang, opmerkingen en projectinformatie |
| Projectplanning | Projecten in het planningsoverzicht plaatsen |
| Planbord | Werk in het planbord verdelen |
| Transportplanning | Transportmiddelen, locaties en ritten plannen |
| Rapporten | Overzichten voor beoordeling en export |
| Import / Export | Gegevens gecontroleerd invoeren en meenemen |
| Instellingen | Afdelingen, kalender en bedrijfsgebonden planninginstellingen |
| Auditlog | Vastgelegde wijzigingen en beheerhandelingen bekijken |
| Self-test / Preflight | Diagnostiek en inhoudelijke controles uitvoeren |

De extra kalender- en werkweekschermen vallen onder Instellingen. Een pakket zonder een module geeft ook via de API geen recht om de beschermde gegevens van die module te wijzigen. Het bedrijf houdt toegang tot noodzakelijk account- en abonnementsbeheer.

## Gebruikers en uitnodigingen

Gebruik **Bedrijfsbeheer → Gebruikers** voor de echte bedrijfslidmaatschappen en persoonlijke uitnodigingen.

| Accountrol | Betekenis |
|---|---|
| Beheerder (`admin`) | Beheert de eigen organisatie, gebruikers en planning binnen het beschikbare pakket. |
| Planner (`planner`) | Kan de planning wijzigen, maar krijgt geen platformbeheer of gebruikersbeheer. |
| Afdelingsplanner (`afdelingsplanner`) | Krijgt door de beheerder gekozen afdelingen en kan alleen de daarvoor toegestane planningsonderdelen wijzigen. |
| Lezer (`viewer`) | Kan toegestane informatie lezen; wijzigingen worden door de server geweigerd. |

Beschrijvende rollen in bestaande planningsschermen zijn geen automatische extra accountrollen. De server gebruikt het daadwerkelijke bedrijfslidmaatschap. De laatste actieve beheerder van een bedrijf kan niet worden gedeactiveerd of tot een lagere rol worden teruggezet.

Een medewerker uitnodigen:

1. Kies **Medewerker uitnodigen** en vul naam, e-mailadres en rol in. Selecteer voor een afdelingsplanner de bedoelde afdelingen.
2. Kies **Uitnodiging maken**.
3. Zonder mailkoppeling verschijnt **Persoonlijke uitnodigingslink**. Kopieer de link en deel die zelf met de bedoelde medewerker. Alleen het opgegeven, geverifieerde e-mailadres kan accepteren.
4. De medewerker opent de link, logt via de toegangsvoorziening in en kiest **Uitnodiging accepteren**.

Een uitnodiging is zeven dagen geldig en kan eenmaal worden geaccepteerd. **Opnieuw uitnodigen** maakt een nieuwe link en trekt de eerdere openstaande link in. **Intrekken** blokkeert een nog niet gebruikte uitnodiging. Aanmaken of vernieuwen meldt pas **Verzonden** wanneer een geconfigureerde mailprovider de verzending daadwerkelijk heeft geaccepteerd; een ontbrekende of falende provider wordt afzonderlijk getoond.

Via **Aanpassen** wijzig je de rol of zet je de toegang van een gebruiker op **Gepauzeerd**. Die wijziging geldt voor het geselecteerde bedrijf. Een ingestelde gebruikerslimiet wordt bij activering en uitnodigingacceptatie gecontroleerd.

## Bestanden en bedrijfsgegevens meenemen

Onder **Bestanden** kunnen bevoegde gebruikers documenten toevoegen en downloaden. De server controleert het bedrijfslidmaatschap en de rol bij iedere aanvraag. Een bestands-ID of objectpad vormt geen zelfstandige toegangssleutel.

| Opslag | Grens per bestand | Bedrijfsruimte |
|---|---:|---|
| D1 zonder R2-binding | 5 MiB | Standaard 100 MiB per bedrijf |
| Private R2-binding `FILES` of `R2` | 20 MiB | Dezelfde ingestelde bedrijfsquota |

De quota staan in `cws_companies.file_quota_bytes`. De bestands-API rapporteert het gebruik en de beschikbare grens; het portaal toont de afzonderlijke bestanden en hun grootte. Aanpassing van de quota is een beheerhandeling buiten het huidige bedrijfsformulier. De D1-grens is bedoeld om kleine bedrijfsdocumenten operationeel te houden zonder een nieuwe R2-accountactivatie.

Ondersteunde bestandstypen zijn onder meer PDF, PNG/JPEG/WebP, CSV/TXT/JSON, Office-documenten, ZIP en de technische formaten IFC, STEP/STP, NC/NC1, DXF en DWG. Uploaden betekent documenten opslaan; de websitebeelden zijn geen automatische viewer of validatie van een technisch projectmodel. Binaire signaturen van onder meer PDF en afbeeldingen worden gecontroleerd. De D1-opslag controleert daarnaast de inhoud met een SHA-256-checksum.

Bij **Bedrijfsgegevens → Bedrijfsgegevens exporteren** downloadt een beheerder een JSON-export met bedrijfsgegevens, planning, gebruikers, revisies, auditgegevens en bestandsmetadata. **De daadwerkelijke bestandinhoud en volledige betaaladministratie zitten niet in deze bedrijfsexport.** Download benodigde bestanden afzonderlijk en gebruik voor een volledig beheerdersherstel ook een databaseback-up en, indien aanwezig, een R2-back-up. Een bedrijfsexport is geen automatische éénknopsrestore van de volledige omgeving.

## Klantbeheer voor de platformbeheerder

Alleen expliciet aangewezen platformbeheerders zien de centrale beheeronderdelen.

| Onderdeel | Gebruik |
|---|---|
| Platformbeheer | Bedrijven aanmaken en naam, contact, status, gebruikerslimiet, pakketcode en modules beheren. |
| Aanvragen | Contact- en demonstratieaanvragen vanaf de openbare website lezen en afhandelen. |
| Betaalbeheer | Abonnementen, betalingen en facturen per bedrijf bekijken, betaalgegevens controleren en een abonnement opzeggen. |
| Betaalinstellingen | Verkopergegevens, btw, voorwaardenversie, pakketten en goedgekeurde prijzen beheren. |

Een aangemeld bedrijf handmatig activeren: open **Platformbeheer**, kies bij het bedoelde bedrijf **Beheren**, wijzig **Bedrijfsstatus** in **Actief** en sla op. Controleer meteen de modules en de gebruikerslimiet. Deze handeling verleent toegang, maar vormt geen registratie van een ontvangen betaling.

**Gepauzeerd** en **Gearchiveerd** blokkeren normaal gebruik van de planning; gegevens blijven bewaard. Een later betaalbericht mag een handmatig gepauzeerd of gearchiveerd bedrijf niet zelfstandig heractiveren. Bij abonnementsgebruik wordt ook de betaalde toegangstermijn gecontroleerd.

Open een contactaanvraag met **Bekijken** en kies **Nieuw**, **In behandeling** of **Afgerond**. Een ontvangstbevestiging op het contactformulier betekent dat de aanvraag is opgeslagen. Het formulier beweert niet dat een aanvullende notificatiemail is verstuurd.

## Abonnementen, betalingen en facturen

Een bedrijfsbeheerder vindt het eigen pakket en de eigen betaalgeschiedenis onder **Abonnement**. De betaalpagina gebruikt serverzijdige pakketgegevens; de browser kan niet zelf een bedrag of ander bedrijf afdwingen.

De gebouwde route ondersteunt maandelijkse terugkerende betaling en eenmalige vooruitbetaling. De provider bepaalt welke methoden voor de concrete combinatie van account, land, bedrag en betaalvorm beschikbaar zijn. Wero wordt alleen aangeboden wanneer Mollie die methode voor de gekozen eenmalige route teruggeeft. Beschikbaarheid van Wero of een andere methode is daarmee geen vaste belofte van de website.

Een terugkerende maandbetaling vereist expliciete toestemming en een passend geldig mandaat. Terugkeer naar een bedank- of statuspagina is geen betaalbewijs: CWS haalt de betaalstatus bij Mollie op en controleert bestelling, bedrag, valuta en test/live-modus. Dubbele meldingen mogen geen extra toegangstermijn of dubbel abonnement opleveren.

| Modus/status | Gevolg |
|---|---|
| Niet ingericht | Geen werkende checkout; bedrijf en contactaanvraag kunnen wel klaarstaan. |
| Testmodus | Testbestellingen en testfacturen blijven herkenbaar als test. Een geslaagde testbetaling activeert geen productiebedrijf. |
| Live, betaald en gecontroleerd | De gekochte toegang, modules en gebruikerslimiet worden verwerkt wanneer aan de overige voorwaarden is voldaan. |
| In behandeling, mislukt, geannuleerd of verlopen | Geen activering op basis van alleen de browserterugkeer. Het portaal kan de betaalgegevens opnieuw controleren. |
| Opgezegd abonnement | Toekomstige incasso wordt beëindigd; reeds betaalde toegang blijft tot de vastgelegde einddatum behouden. |

Bij een verwerkte betaling komt de factuur als PDF beschikbaar. Terugbetalingen worden bij de betaalprovider afgehandeld; na verificatie verwerkt CWS de geregistreerde terugbetaling en bijbehorende creditfactuur. Een volledige terugbetaling of terugboeking kan de betaalde toegang wijzigen. **Betaalgegevens controleren** helpt een onderbroken of vertraagde verwerking opnieuw met de provider te vergelijken.

Live betalen kan pas worden ingeschakeld nadat de verkopergegevens, registratie- en btw-nummers, prijzen, gebruikerslimieten, voorwaarden en de juiste Mollie-accountkoppeling zijn vastgesteld. De eerder besproken voorbeeldprijzen zijn geen goedgekeurde liveprijzen. Sleutels en geheimen worden niet in een paginaformulier of bronbestand opgenomen.

## Technische bedrijfs- en identiteitsgrenzen

De bedrijven delen binnen een omgeving één D1-database, met controles en sleutelvelden per bedrijf. `internal` blijft de sleutel voor de oorspronkelijke planning. Nieuwe bedrijven krijgen een eigen `cws_companies`-record, lidmaatschappen en lege state. Stateversies, chunks, commits, revisies, audit en bestanden worden in die context gelezen en geschreven.

De geselecteerde bedrijfscontext staat in een HttpOnly, SameSite-cookie. De frontend pinnt daarnaast `X-CWS-Company` en `X-CWS-Identity` aan het geopende tabblad. Deze headers dienen als controles tegen een verouderde context en kunnen geen identiteit of lidmaatschap verlenen. De server verifieert de echte identiteit en weigert een afwijking.

Browserherstelgegevens zijn gescheiden met de prefix `cws.r05:<gecodeerd-emailadres>:<gecodeerd-bedrijfs-ID>:`. De fallbackdatabase voor herstel heet `cws-conflict-recovery-v1:` gevolgd door die prefix; de objectstore heet `snapshots`. De oudere vaste `tenant:default`-herstelkeys zijn niet de R05-opslaglocatie. Zie [RECOVERY.md](RECOVERY.md) voor de herstelprincipes en hanteer deze R05-namespaces bij technisch onderzoek.

## Runtime en buildinstellingen

Configureer waarden per omgeving en per bedoeld Pages-project. De openbare website en app van dezelfde omgeving gebruiken de bijbehorende gedeelde database voor catalogus, aanvragen en betaalverwerking. Preview en productie gebruiken verschillende databases en passende afzonderlijke accountconfiguratie.

### Runtime

| Binding of variabele | Betekenis |
|---|---|
| `DB` | Verplichte D1-binding; controleer de daadwerkelijke database-ID voor de gekozen omgeving. |
| `ACCESS_TEAM_DOMAIN` | Vaste issuer van de bedoelde Cloudflare Access-organisatie op de beschermde app. |
| `ACCESS_AUD` | Vaste audience van de Access-app. De code accepteert `POLICY_AUD` als compatibiliteitsalias; gebruik in de releaseconfiguratie één duidelijke vaste waarde. |
| `CWS_ACCESS_AUTO_DISCOVERY` | Voor R05-productie `false`; issuer en audience worden expliciet vastgezet. |
| `CWS_BOOTSTRAP_ADMIN_EMAIL` | Exact adres voor de eerste interne admin wanneer de bestaande interne gebruikerstabel leeg is. Wijzigt bestaande gebruikers niet. |
| `CWS_PLATFORM_ADMIN_EMAILS` | Expliciete lijst platformbeheerders. Configureer deze afzonderlijk van gewone bedrijfsadmins. |
| `CWS_SIGNUP_ENABLED` | `true` staat eigen bedrijfsaanmaak toe na authenticatie. Wijzigt geen Access-policy. |
| `CWS_APP_URL` | HTTPS-origin van de beschermde app voor betaalterugkeer en uitnodigingslinks. |
| `CWS_PUBLIC_URL` | HTTPS-origin van de openbare site voor de bereikbare betaalcallback. |
| `CWS_APP_ORIGIN` | Optionele expliciete app-origin voor uitnodigingslinks; houd gelijk aan de bedoelde apphost. |
| `MOLLIE_API_KEY` | Runtime-secret voor test- of live-Mollie. Het voorvoegsel bepaalt de modus; een livekey alleen is onvoldoende om livebetaling vrij te geven. |
| `CWS_BILLING_WEBHOOK_SECRET` | Runtime-secret van minimaal 32 tekens voor de betaalcallback. De providerstatus wordt daarnaast met de Mollie-sleutel gecontroleerd. |
| `CWS_BILLING_LIVE_ENABLED` | Moet expliciet `true` zijn voor livebetalingen, naast complete en goedgekeurde betaalinstellingen. |
| `RESEND_API_KEY`, `CWS_MAIL_FROM` | Optionele uitnodigingsmail: providersecret plus geconfigureerde afzender. Zonder deze combinatie blijft de linkroute beschikbaar. |
| `FILES` of `R2` | Optionele private R2-bucketbinding. Zonder binding gebruikt de app D1-chunks voor bestanden. |
| `CWS_MAINTENANCE_TOKEN` | Afzonderlijk runtime-secret voor expliciet databaseonderhoud. |
| `CWS_LOCAL_AUTH_BYPASS` | Alleen de lokale ontwikkeladapter gebruikt `true`; dit hoort niet in een gedeelde preview- of productieomgeving. |

Pin de Access-issuer en audience op de waarden van de daadwerkelijk bedoelde Access-app. Een ondertekend token van een willekeurige andere Access-app is geen geldige bedrijfslogin. De R05-configuraties in `wrangler.toml` en `wrangler.website.toml` leggen de issuer, audience, platformbeheerder en aparte preview- en productiedatabases expliciet vast. De releasecontrole weigert afwijkingen van deze gecontroleerde configuratie. Een andere host, Access-app of database vraagt dus een bewuste bronwijziging en nieuwe verificatie.

De openbare website heeft alleen de benodigde publieke API-routes voor catalogus, betaalmethoden, betaalwebhook en aanvragen. De Mollie-callback moet bereikbaar blijven zonder een interactieve Access-login. De planning, het portaal en hun bedrijfs-API's blijven op de beschermde apphost. Zet geen brede uitzondering open voor alle app-API's om een webhook te laten werken.

Daarnaast draait uitsluitend `/assets/website/product-demo.mp4` via een Pages Function. De gewone statische Pages-afhandeling geeft bij een Range-verzoek het volledige bestand terug; deze specifieke videoroute haalt via `context.next()` het eigen statische bestand op en levert een geldig enkel bytebereik met `206` en `Content-Range`. Zo kan de videospeler ook op Safari delen van de video opvragen. Een niet-bestaand bereik krijgt `416`; `HEAD` geeft de volledige bestandsmetadata zonder body. De openbare `_routes.json` bevat daarom precies vier API-paden en dit ene videopad. De appvariant bevat `/api/*` en hetzelfde exacte videopad. Er is geen algemene assetproxy of `/assets/*`-uitzondering. Zie de [Cloudflare Pages-documentatie over Range-verzoeken](https://developers.cloudflare.com/pages/configuration/serving-pages/) en [HTTP Range-semantiek](https://www.rfc-editor.org/rfc/rfc9110.html#name-range).

### Websitebuild en SEO

| Buildvariabele | Betekenis |
|---|---|
| `CWS_PUBLIC_ORIGIN` | Definitieve publieke HTTPS-origin voor canonical-links, sitemap en openbare metadata. |
| `CWS_APP_ORIGIN` | App-origin voor login-, beheer- en aanmeldlinks; `CWS_APP_URL` is een fallback. |
| `CWS_PUBLIC_INDEXING` | Alleen `true` bij de bedoelde openbare productieversie. Zonder geldige publieke origin of deze instelling blijft indexering uit. |
| `CWS_VIDEO_UPLOAD_DATE` | Werkelijke publicatiedatum van de video in ISO 8601 voor videometadata; vul geen fictieve datum in. |

De releasebuild vult de origins voor de gekozen omgeving zelf in en zet indexering alleen aan voor de openbare productiebuild. Preview en private pagina's krijgen geen indexeerbare productiepresentatie. `noindex` en `robots.txt` vervangen nooit authenticatie. Controleer na de definitieve domeinkeuze canonical-links, sitemap, interne links, mobiele weergave en de bereikbaarheid van video, poster, ondertitels en transcript. Verifieer het domein afzonderlijk voor Search Console.

De meegeleverde video duurt **30 seconden** en toont echte handelingen in de lokale CWS-demo met **fictieve projectgegevens**: een project openen, een taak verschuiven, de planning herberekenen en capaciteit bekijken. De opvolgers verschuiven na de zichtbare opdracht **Herbereken planning**. De video opent direct met de planning en gebruikt originele instrumentale muziek van 136 BPM. Het is geen opname van een klantomgeving. De bronclips, actiegegevens en herbouwinstructies staan in `website/video-source/` en `scripts/media/`; `website/product-video.json` houdt hoofdstukken, ondertitels, transcript en duurmetadata gelijk. Vul `CWS_VIDEO_UPLOAD_DATE` uitsluitend met het werkelijke publicatietijdstip.

## Lokaal ontwikkelen en preview gescheiden houden

Met Node.js 22 of hoger:

```bash
npm ci
npm run dev
```

De lokale adapter is bereikbaar op `http://127.0.0.1:8788`, gebruikt een eigen SQLite-profiel en past migraties lokaal toe. `npm run dev:e2e` gebruikt een apart testprofiel en wist dat profiel bij het starten. Deze adapter levert een expliciete lokale testidentiteit; dat vervangt geen test van de echte Access-inrichting.

Een gedeelde Cloudflare-preview krijgt een **afzonderlijke D1-database**. Gebruik voor testpersonen en testbestellingen fictieve gegevens, een testbetaalsleutel en passende toegang. Een aparte branch of preview-URL zonder aparte database is geen gegevensscheiding. Kopieer geen productiedatabase naar een openbare preview. Als een geautoriseerde gegevenskopie voor een onderzoek nodig is, behandel die als bedrijfsdata en scherm haar overeenkomstig af.

## Back-ups, migraties en herstel

Maak vóór een productiemigratie of grote import een gecontroleerde back-up van de bedoelde D1-database en leg database-ID, tijdstip, broncommit en herstelroute vast. Bewaar dumps, exportbestanden en logs buiten de publiceerbare weboutput en buiten openbare bronbestanden.

De R05-migraties zijn aanvullend:

| Migratie | Doel |
|---|---|
| `0005_multicompany.sql` | Bedrijven, lidmaatschappen, uitnodigingen, private bestandsmetadata/-chunks en bedrijfsgebonden integriteitsregels. Behoudt de oorspronkelijke planning. |
| `0006_billing.sql` | Betaalconfiguratie, pakketten, klanten, bestellingen, abonnementen, facturen en gebeurtenissen. Start zonder ingeschakelde, goedgekeurde verkoopprijzen. |
| `0007_enquiries.sql` | Publieke aanvragen en begrensde ontvangstcapaciteit. |

Pas migraties in volgorde eerst op de previewdatabase toe en controleer daarna gezondheid en gegevens. Pas dezelfde definitieve migraties pas op productie toe na de back-up en omgevingscontrole. De release-publicatiescripts zijn geen automatische migratie- of back-upprocedure.

Voor een volledig herstel zijn bij D1-bestandsopslag ook de bestandschunktabellen nodig. Bij R2 horen de private objecten en hun D1-metadata samen bij het herstelplan. Alleen statische code terugzetten herstelt geen bedrijfsgegevens of betalingen.

De planning bewaart recente immutable commits en schrijft een nieuwe versie met een exacte basisversiecontrole. De huidige retentie omvat acht recente stateversies per bedrijfscontext; dit vervangt geen beheerde back-up. Bij een conflict blijven lokale wijzigingen behouden voor vergelijking. Bij ongeldige chunks kan de leesroute een recente geldige commit teruglezen zonder tijdens de GET de database te herschrijven.

Herstel een probleem gericht: bepaal het getroffen bedrijf, controleer audit en versie, bewaar de huidige toestand en gebruik een passende gecontroleerde herstelroute. Een volledige gedeelde database terugzetten kan ook andere klanten en betaalrecords terugzetten en vraagt daarom een expliciete beoordeling van die gevolgen. Controleer na herstel altijd de bedrijfscontext, projecten, uren, revisies, bestanden en een echte opslag plus herlaadactie.

## Release van app en openbare website

De release bestaat uit **twee afzonderlijke Pages-pakketten uit dezelfde bronversie**:

| Pakket | Doel |
|---|---|
| App | Beschermde planning, bedrijfsbeheer en bedrijfs-/beheer-API's; bronoutput `dist/`. |
| Website | Openbare pagina's en de beperkte publieke API-oppervlakte; bronoutput `dist-website/`. |

Gebruik de release-ingangen `scripts/build-release.mjs` en `scripts/deploy-release.mjs`, via `build:release` en `deploy:release`. Een omgeving (`preview` of `production`) is verplicht. De broncommit wordt vastgelegd; een Git-checkout moet schoon zijn en een expliciet opgegeven commit moet overeenkomen met HEAD. Een bronpakket zonder Git vereist de volledige commitreferentie.

Voor een schone Git-checkout zijn de opdrachten voor preview:

```bash
npm run build:release -- --environment=preview
npm run deploy:release -- --environment=preview
```

Na de afzonderlijke productievoorbereiding gebruik je:

```bash
npm run build:release -- --environment=production
npm run deploy:release -- --environment=production
```

Beide scripts accepteren `--commit=<40-char-sha>` voor de volledige lowercase broncommit. Alleen de build accepteert daarnaast `--verification=<rapport.json>` voor bestaand, exact passend verificatiebewijs. Zonder dat rapport voert de build zelf `npm run verify` uit. Er zijn geen opties `--force`, `--skip-tests` of `--config`.

Het bouwproces voert de verificatie uit of gebruikt een geldig verificatierapport dat exact bij dezelfde bron hoort. De publicatiestap controleert het releasebewijs en de pakketinhoud. Er is geen goedkeuring om tests te omzeilen, een andere commit onder hetzelfde rapport uit te geven of onverwachte configuratie door te drukken.

De releaseartefacten zijn:

- `.release/release-manifest.json`: bronversie, omgeving en pakketgegevens.
- `.release/verification.json` en `.release/verification.log`: bijbehorend verificatiebewijs en log.
- `.release/app` en `.release/website`: afzonderlijke pakketten met ieder een `wrangler.toml`, `functions` en `dist`.

De previewbranch voor deze route is `r05-staging`; de productiebranch is `main`. Controleer vóór uitgifte de daadwerkelijke Pages-projectnamen, hostnames, D1-bindings, secrets, Access-pinning en origins in de omgevingsconfiguratie. `npm run deploy` is in R05 een alias voor dezelfde gecontroleerde publicatiestap en vereist eveneens een expliciete omgeving en passend releasebewijs.

Volgorde voor de beheerder:

1. Leg één definitieve broncommit vast en controleer dat alle bedoelde wijzigingen daarin staan.
2. Controleer de meegeleverde previewconfiguratie met aparte D1-binding, passende Access-toegang en uitgeschakelde productie-indexering/livebetalingen.
3. Pas de migraties gecontroleerd toe op preview en bouw de release voor `preview`.
4. Publiceer beide previewpakketten met het bijbehorende bewijs en controleer de echte gebruikersroute op de uitgegeven versie.
5. Maak de productieback-up, leg de herstelroute vast en controleer de definitieve productieconfiguratie.
6. Pas de goedgekeurde migraties toe, bouw voor `production` en publiceer de bijbehorende app- en websitepakketten.
7. Leg beide deployment-ID's en hostnames vast. Controleer vervolgens inloggen, bedrijfskeuze, opslaan/herladen, uitnodigingsacceptatie, bestandsdownload/export en het contactformulier.
8. Beoordeel livebetaling afzonderlijk zodra de externe accountkoppeling en commerciële inrichting gereed zijn. Een groene testbetaling of geslaagde softwaredeploy bewijst geen livebetaalactivering.

De volledige lokale controle blijft beschikbaar via `npm run verify`. De release-uitkomst hoort aan één exacte commit en de daadwerkelijke uitgegeven artefacten te zijn gekoppeld. Dit document bevat bewust geen vooraf ingevulde PASS- of publicatieverklaring.

## Snel problemen herkennen

| Melding of situatie | Eerst controleren |
|---|---|
| Cloudflare laat een nieuw klantadres niet inloggen | Access-policy en beschikbare inlogmethode; daarna het CWS-lidmaatschap. |
| Bedrijf in afwachting | Activering door platformbeheer of gecontroleerde livebetaalverwerking. |
| Controleer je bedrijfsomgeving | Bedrijf of identiteit is in een ander tabblad gewijzigd; heropen de juiste omgeving. |
| Alleen lezen | De actieve rol en, bij afdelingsplanning, de toegekende afdelingen. |
| Functie niet in het pakket | De modulekeuze voor dit bedrijf. Een bedrijfsrol maakt een ontbrekende module niet beschikbaar. |
| Uitnodigingslink gereed | Link is aangemaakt; automatische mail is niet geconfigureerd of niet bevestigd. |
| Betalen nog niet beschikbaar | Providersecret, HTTPS-origins, webhooksecret, goedgekeurde verkoper/voorwaarden/prijzen en actieve pakketten. |
| Bestand te groot of ruimte vol | D1/R2-limiet en de quota van dit bedrijf. |
| Nog niet opgeslagen / verschil beoordelen | Verbinding of versieconflict; gebruik de lokale herstel- en vergelijkacties voordat je het tabblad sluit. |
| Schema ontbreekt | Migratiestatus van de geselecteerde database; wijzig niet blind een andere omgeving. |

### Brononderdelen voor beheer en onderhoud

De beschreven contracten zijn terug te vinden in [bedrijfscontext](../functions/api/_tenancy.js), [bedrijven](../functions/api/companies.js), [bedrijfsexport en instellingen](../functions/api/company.js), [uitnodigingen](../functions/api/invitations.js), [bestanden](../functions/api/files.js), [betaalconfiguratie](../functions/api/_billing.js), [betaalverwerking](../functions/api/_billing_lifecycle.js), [Access-validatie](../functions/api/_auth.js), [het portaal](../js/portal/portal.js) en [de websitegenerator](../website/generate.mjs). Gebruik daarnaast de tests en het concrete releasebewijs voor de uitgegeven commit.
