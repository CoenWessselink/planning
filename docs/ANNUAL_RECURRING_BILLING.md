# Jaarlijkse automatische verlenging

## Gedrag en migratie

De planvelden blijven `interval: "month" | "year"` en `paymentType: "recurring" | "oneoff"`. Een automatisch jaarabonnement gebruikt bij Mollie **`interval: "12 months"`**. `1 year` is geen ondersteunde API-waarde. De eerste betaling heeft `sequenceType: "first"`, betaalt de volledige eerste periode en vereist de bestaande expliciete toestemming voor automatische verlenging. Pas na een geverifieerde betaalstatus en een bruikbaar mandaat wordt de automatische reeks aangemaakt. `startDate` is de kalenderdatum waarop de betaalde eerste periode eindigt; de applicatie maakt geen tweede directe betaling aan.

Migratie `0012_annual_recurring.sql` verwijdert de oude maandbeperking door alleen de plantabel opnieuw op te bouwen. Er zijn geen verwijzende foreign keys naar die tabel; foreign-keycontrole blijft ingeschakeld. Bedrijven, gebruikers, orders, betaalpogingen, abonnementen, facturen en bestaande snapshots worden niet herschreven. De nieuwe nullable ordervelden `access_from` en `provider_created_at` krijgen geen historische invulling op basis van aannames.

De migratie zet alleen herkenbare **uitgeschakelde** ingebouwde maand- en jaarplannen op vijf accounts en automatische verlenging: dezelfde ingebouwde ID, naam, periode en oorspronkelijke betaalvorm, standaardmodules en vijf of tien accounts. Zij bewaart bedragen en alle goedkeurings-/activeringsvlaggen. Actieve aanbiedingen, aangepaste accountlimieten/modules en overige plannen blijven intact. Nieuwe plannen zonder opgegeven accountlimiet krijgen vijf accounts. Bestaande bedrijfslimieten worden niet gewijzigd door de migratie.

Historische jaarlijkse `oneoff`-orders blijven eenmalig. Betaalafspraken en de afhandeling van betalingen gebruiken de opgeslagen ordersnapshot. Een nog onbetaalde oude bestelling met een inmiddels gewijzigde catalogus wordt bij hervatten ter beoordeling geweigerd; zij wordt niet stilzwijgend een automatische betaalafspraak.

## Termijnen, incasso en facturen

- Een nieuwe eerste of eenmalige betaling begint op de betaalde datum, of aansluitend op nog aanwezige betaalde toegang. De periode eindigt na één kalendermaand of twaalf kalendermaanden; een ontbrekende dag wordt op het maandeinde begrensd.
- Een terugkerende betaling krijgt haar eigen periode vanaf het geverifieerde aanmaakmoment van die providerbetaling. Die regel is applicatiebeleid, geen door Mollie geleverd factuurperiodeveld. `paidAt` blijft apart de betaaldatum. De toegekende serviceperiode wordt één keer opgeslagen; een late of dubbele callback voegt geen extra jaar toe en verandert geen oude factuur.
- Nieuwe facturen bewaren `accessFrom` en `accessUntil` en tonen die serviceperiode afzonderlijk van de betaaldatum. Bestaande factuursnapshots en hun weergave blijven behouden; ontbrekende historische servicestarts worden niet achteraf ingevuld.
- De volgende incassodatum komt uit Mollies `nextPaymentDate`. Die wordt bij terugkerende betaalmeldingen en expliciete reconciliatie ververst. Zij wordt niet gebruikt om eerder gefactureerde perioden achteraf te verschuiven. Mollie kan deze datum na een geslaagde herpoging wijzigen.
- Bedrag, valuta, bedrijfs-/abonnementsmetadata en het providerinterval moeten overeenkomen met de opgeslagen afspraak. Bij aanmaken/herstel wordt ook de overeengekomen startdatum gecontroleerd. Een concreet afwijkend mandaat of een afwijkende betaalmethode leidt tot beoordeling. De officiële nullable/optionele mandate-responsevelden mogen ontbreken/null zijn; het expliciet aangevraagde mandaat is vooraf op status, methode en scope gecontroleerd.
- De abonnementsaanvraag verstuurt het gecontroleerde `mandateId` zonder `method`. Een echte Mollie-test op 2 december 2026 wees beide velden samen af met HTTP 422: zij sluiten elkaar uit. De verwachte betaalmethode blijft onderdeel van de mandaat- en responsecontrole. Een bestaande mislukte aanvraag krijgt niet stilzwijgend een nieuwe idempotency-key; herstel vereist eerst controle van de providerregistratie.
- Mislukte, verlopen of geannuleerde termijnbetalingen verlengen de toegang niet. Een oude foutmelding mag een nieuwere geslaagde incasso niet overschrijven. Betaalde status kan niet door een oude callback terugvallen.
- Een gedeeltelijke terugbetaling maakt een creditfactuur en behoudt de betaalde termijn. Een herhaalde oude refundmelding verandert daarom geen nieuwere `past_due`-status, opzegging of actieve betaalafspraak.
- Opzeggen stopt de automatische reeks, wist de volgende incassodatum en bewaart de betaalde toegang. Een betaalcallback kan de opzegging niet terugdraaien. Als de aanmaak van de reeks juist tijdens opzeggen wordt geclaimd, wordt geen onbevestigde lokale opzegging als geslaagd getoond; de bestaande controle-/opzeggingsroute moet dan worden herhaald.
- Testbetalingen en testverlengingen geven geen live bedrijfstoegang.

## Verificatie en uitrolgrens

### Bewuste productie-vrijgave

Productie vereist naast de Mollie- en webhooksleutels een afzonderlijk beheerde Pages-binding `CWS_BILLING_LIVE_ENABLED` met waarde `true`. De bestaande productie-installatie beheert die vlag als `secret_text` bij app en website; de bron-TOMLs nemen haar niet over als gewone variabele. Een release bewaart de binding en verandert het type niet. De aanwezigheid van de binding bewijst niet dat de waarde al in een bestaande deployment geldt: controleer na publicatie ook de runtime en de openbare catalogus. De database moet daarnaast `enabled=1`, `approved=1`, een niet-lege goedgekeurde `terms_version` en ten minste één ingeschakeld plan met een positief bedrag bevatten. Goedkeuring via de instellingen valideert ook de vereiste verkopersgegevens. De voorwaarden `cws-b2b-2026-12-03`, €59 per maand of €599 per jaar exclusief btw en vijf accounts zijn afzonderlijk goedgekeurde commerciële afspraken; een bronrelease wijzigt die opgeslagen bedragen of goedkeuringsvelden niet.

Het exacte releasebeleid weigert een inline livevlag in elke TOML-sectie, zodat een bronpublicatie de beheerde binding niet stilzwijgend vervangt. Preview gebruikt een eigen database, Access-audience en origins en krijgt geen livevlag: ook een per ongeluk gebonden live-sleutel blijft zonder die vlag geblokkeerd. De demo heeft uitsluitend zijn eigen toegangsdatabase en krijgt nooit betaalrechten. De publicatiecontrole moet de productie-secretbindingen en de afwezigheid van een livevlag in preview/demo apart bevestigen; geheimen horen nooit in bron of rapporten. Nieuwe vrijgave of wijziging van deze runtime-instellingen is een afzonderlijke, expliciete beheerhandeling, gevolgd door controle van de werkelijke runtime. Bewaar bij een gewone bronrelease alle bindingen, goedkeuringsvelden en prijsafspraken.

Een echte provider-TEST bewijst checkout, callback, mandaat, automatische reeks en factuur in de afzonderlijke testomgeving. Zij verleent bewust geen live bedrijfstoegang. De live-entitlementregels worden daarnaast met geïsoleerde fixtures gecontroleerd, inclusief afwijzing vóór betaling en toegang uitsluitend tot het betaalde bedrijf. Geen van beide bewijst een werkelijk afgehandelde live betaling: daarvoor is een afzonderlijk geautoriseerde, daadwerkelijk door Mollie bevestigde live betaling nodig. Een productiebestelling mag nooit handmatig op betaald worden gezet als testvervanging.

De gerichte backendtestset is:

```sh
node --test --test-concurrency=1 tests/release/unit/annual-billing-migration.test.mjs tests/release/unit/billing-r05.test.mjs tests/release/integration/billing-r05.test.mjs
```

De migratietests gebruiken de volledige eerdere SQLite-schema's, foreign keys aan, betaalhistorie, bestaande factuur-/creditregels, abonnementen, pogingen, gebruikers en aangepaste plannen. De providerintegratietests gebruiken een lokale Mollie-mock: zij bewijzen verzoeken, dataovergangen en idempotentie, niet dat een werkelijk Mollie-profiel is goedgekeurd of dat een bankincasso is uitgevoerd.

Pas de migratie vóór de nieuwe backendcode toe in de bedoelde database. De migratie activeert geen verkoop. Controleer daarna in de testomgeving een echte eerste betaling, het bijbehorende mandaat, de abonnementresponse met `12 months` en de toekomstige startdatum, een testtermijn, de retour-/webhookroute en de factuur. Verifieer ook het stoppen van de testreeks. Jaarlijkse bankverwerking en automatische retries zijn niet versneld bewezen door deze lokale tests.

De officiële documentatie maakt `failed` definitief. De retryfixture gebruikt daarom een aparte betaling na een definitief mislukte betaling; dezelfde betaling kan wel van `pending` naar `paid` gaan. De precieze provider-ID-/tijdstempelankering bij iedere automatische retry wordt niet volledig beschreven. Voor die operationele controle zijn echte providerresponses vóór en na een retry nodig. Er is geen nieuwe cronjob of fictieve providerverificatie toegevoegd; Mollie voert de geplande incasso's uit en roept de bestaande webhook aan.

## Officiële bronnen, gecontroleerd 2 december 2026

- [Create subscription](https://docs.mollie.com/reference/create-subscription): toegestane intervallen, startdatum, mandaat, metadata en webhook.
- [Recurring payments](https://docs.mollie.com/docs/recurring-payments): eerste betaling, toestemming, abonnementen, retries en ontbreken van afzonderlijke statuswebhooks voor abonnementen.
- [Get subscription](https://docs.mollie.com/reference/get-subscription): providerinterval, startdatum, nullable methode/mandaat en volgende incassodatum.
- [Get payment](https://docs.mollie.com/reference/get-payment): betekenis van `createdAt` en `paidAt`.
- [Handling payment status](https://docs.mollie.com/docs/handling-payment-status): definitieve betaalstatussen.
- [Cancel subscription](https://docs.mollie.com/reference/cancel-subscription): beëindigen van de automatische reeks.
