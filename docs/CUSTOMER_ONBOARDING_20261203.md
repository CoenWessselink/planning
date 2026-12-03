# CWS Planning — aanmelden, bestellen en toegang

## Klantpad

Een bezoeker kan eerst de afzonderlijke demo aanvragen en een branche kiezen. De demo maakt geen abonnement of productielidmaatschap aan. Vanaf de tarievenpagina gaat de gekozen maand- of jaaroptie mee naar het bedrijfsbeheer. De koopintentie hoort bij de ingelogde identiteit; een ander account mag geen achtergebleven keuze stilzwijgend overnemen.

Een nieuwe klant maakt een eigen bedrijf met lege planning en status `pending`. Een bestaande klant kiest bewust het bedrijf waarvoor hij bevoegd is een abonnement af te sluiten, of kiest expliciet een nieuw bedrijf. Een tariefkeuze mag niet automatisch een extra bedrijf aanmaken. De vijfbedrijvenlimiet wordt zowel vóór de aanvraag als atomisch binnen de aanmaaktransactie gecontroleerd.

Na de bedrijfskeuze blijft het pakket geselecteerd op de betaalpagina. De klant controleert factuurgegevens, btw, voorwaarden en de afzonderlijke toestemming voor herhaalde betaling. Bestaande betaalprofielen en geaccepteerde ordergegevens blijven behouden. Wanneer die ontbreken, zijn de actuele bedrijfsvelden `invoiceEmail`, `vatNumber` en `registrationNumber` de eerste bron, met de oudere veldnamen als fallback.

Nieuwe Mollie-betalingen keren terug naar de beveiligde `/betalen/status/` met het bestel- en bedrijfskenmerk. Een afwijkende huidige bedrijfskeuze vraagt een expliciete keuze voor een eigen bevoegde omgeving. De server bepaalt de betaalstatus; een browserparameter kan nooit betaald verklaren. Oude terugkeerlinks naar het abonnementsoverzicht blijven bruikbaar.

## Toegang en omgeving

Cloudflare Access verifieert de identiteit. De productiepolicy mag uitsluitend de daadwerkelijk ingestelde One-time PIN-, Google- en Passkey-methoden toelaten. Dit geeft toegang tot het aanmeldportaal; D1-lidmaatschap, rol, bedrijfsstatus, pakket en betaalde periode blijven afzonderlijk nodig voor bedrijfsgegevens en planning. Een onbekende identiteit krijgt geen intern bedrijf of platformrechten.

De productie-audience is `c6b45e3bed2ca483b0b56e179b577022a60714466528545d2de8f7c2d49fcba7`. Preview gebruikt `ccbd49b3c205d513542db9f56dded714640ba7252dd120ff60fe42614e645f39` met een afzonderlijke database en interne Access-app. Verplaats de stagingbestemming pas na de passende previewpublicatie; koppel de klantenpolicy uitsluitend aan de productie-app. De gedeelde interne testerpolicy wordt niet verruimd.

## Commerciële vrijgave

De eerdere commerciële vrijgave is `cws-b2b-2026-12-03`, met het maandbedrag €59 en jaarbedrag €599 exclusief 21% btw, vijf accounts per bedrijf en alle modules. Die oorspronkelijke PDF blijft ongewijzigd beschikbaar voor historische verwijzingen. Op verzoek van de eigenaar voegt de juridische vervolgrelease het pakket `cws-b2b-2026-12-03-v2` toe: algemene voorwaarden met dezelfde prijzen, een verwerkersovereenkomst en een exitbijlage. De privacyverklaring is een afzonderlijke informatieverstrekking. De actuele documentversies en controlesommen staan in `website/legal-manifest.json`; de beheerprocedure en openstaande leveranciers- en verzekeringspunten staan in `docs/LEGAL_OPERATIONS_20261203.md`.

Productie beheert `CWS_BILLING_LIVE_ENABLED` als een afzonderlijke Cloudflare-secretbinding met de vereiste waarde `true`. Deze bestaande binding blijft bij publicatie behouden; de release voegt geen gelijknamige gewone TOML-variabele toe. Preview en demo bevatten deze toestemming niet. Checkout blijft daarnaast afhankelijk van de overige vereiste geheime bindings, goedgekeurde en ingeschakelde databaseconfiguratie, voorwaardenversie en een ingeschakeld pakket met geldige prijs. De vrijgavevariabele alleen opent geen verkoop.

De goedgekeurde database-instellingen zijn op 3 december 2026 via de normale platformbeheerpagina vrijgegeven. Verkopersgegevens, tarieven en aangeboden pakketten blijven behouden. Na migratie `0014_legal_and_exit.sql` en publicatie van de juridische documenten wordt uitsluitend de actieve voorwaardenversie via `Betaalinstellingen` en de geautoriseerde instellingen-API gewijzigd naar `cws-b2b-2026-12-03-v2`. Nieuwe bestellingen vereisen een zakelijke bevoegdheidsverklaring, documentakkoord en apart terugkerend betaalakkoord. De server bewaart de volledige aangeboden tekst, versies, controlesommen en het acceptatiemoment per betaalpoging. Bestaande orders krijgen geen achteraf gemaakte acceptatieverklaring. Gebruik geen gefingeerde betaalstatus of handmatige activering als bewijs van een betaling.

## Verificatie en publicatie

De bron bevat gerichte controles voor de volledige koopintentie, factuurgegevens, de terugkeer van de betaalprovider, ondertekende identiteit, bedrijfsscheiding, parallelle aanmeldingen, herhaalde callbacks en afzonderlijke productie-/previewrechten. Een release vereist het bestaande volledige `npm run verify`-bewijs voor exact dezelfde commit en bronvingerafdruk.

Publiceer eerst de juiste previewconfiguratie en controleer de eigen Access-audience. Bewijs een echte providerproef uitsluitend in Mollie TEST en de afzonderlijke testdatabase. TEST mag bewust geen live bedrijfstoegang geven. De live-activeringsregels worden daarnaast met geïsoleerde gecontroleerde fixtures getest; dat is geen uitgevoerde echte bankbetaling.

Leg vóór en na productiepublicatie de release, bindings en gegevensstatus vast. Bewaar de reeds vrijgegeven commerciële database-instellingen tijdens deze publicatie; eventuele afzonderlijke instellingenwijzigingen krijgen een eigen bewijs. Controleer vervolgens het live catalogusantwoord, de echte aangeboden betaalmethoden, nieuwe-klanttoelating en de pagina's. Een werkelijk uitgevoerde livebetaling met daaropvolgende toegang mag alleen worden gerapporteerd nadat Mollie die betaling heeft bevestigd en de bijbehorende bedrijfsrechten daadwerkelijk zijn gecontroleerd.
