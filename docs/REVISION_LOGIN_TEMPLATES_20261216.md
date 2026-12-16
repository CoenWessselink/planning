# CWS Planning — revisielinks, inlogiconen en Gantt-templates

Datum: 16 december 2026 (Europe/Amsterdam).
Bron: `CoenWessselink/planning`, basis `d02327313284a603515415badf301db63de8a156`.
Werkbranch: `codex/revision-login-gantt-library`.
Status: GEBOUWD; gerichte lokale functionele controles geslaagd. Niet gepubliceerd.

## Probleem en gedrag

- Productie-revisiemails verwezen rechtstreeks naar `app.cws-planning.com/revisie/`. Zonder sessie geeft die host het Cloudflare Access-scherm terug.
- De publieke inlogroute accepteerde revisies en werkpakketten niet als terugkeerbestemming; deze vielen terug naar beheer.
- Gantt schreef een dropdownkeuze naar `UI.chosenTemplate`, maar las die bij het opnieuw tekenen niet terug.
- Vanuit de standaardtakenbibliotheek ontbrak een actie om de template naar het open Gantt-project terug te geven.

## Implementatie

Productielinks voor Gantt- en planbordrevisies, uitnodigingen, werkpakketten, bedrijfsbeheer en betaalstatus gaan via de publieke CWS-inlogpagina. De oorspronkelijke interne route staat in `#cws-open?next=...`. De fragmentgegevens gaan niet mee in het publieke HTTP-verzoek; ook de metadata-aanvraag voor inlogmethoden gebruikt voor deze links alleen het pad. De accountsite ontvangt alleen een willekeurige, tijdelijke nonce. Na terugkeer wordt de opgeslagen bestemming eenmaal gebruikt. Preview- en lokale testlinks blijven in hun eigen omgeving.

De bestaande servercontroles op identiteit, bedrijf, ontvanger, actuele rechten en vervaldatum blijven actief. De allowlist voor navigatie verleent geen toegang. De mailrenderer behoudt de actieknop en controleert het label tegen de bedoelde interne route. Ook gekopieerde uitnodigings- en werkpakketlinks krijgen dezelfde ingang.

De vier CWS-inlogkeuzes hebben lokale SVG-symbolen: passkey, e-mail, Google in de merkkleuren en code. De gewijzigde websitebestanden en scripts gebruiken een nieuwe cacheversie.

Gantt heeft een zichtbare knop **Template kiezen**, met zoeken, bedrijfstakfilter, fase-/taakvoorbeeld en toepassen. Bestaande projecttaken vervangen vraagt eerst bevestiging. Annuleren importeert geen catalogustemplate en verandert geen planning. De gekozen dropdown blijft behouden tijdens opnieuw tekenen, is projectgebonden en wordt na succesvol toepassen bij het project opgeslagen. Het standaardtakenvenster en de bibliotheek geven een selectie terug naar hetzelfde Gantt-project. Optionele fasewaarden worden alleen bij de nieuwe kopie gebruikt.

De bibliotheek omvat 73 templates in 12 bedrijfstakken. De 20 extra gedetailleerde templates omvatten staalbouw van engineering tot montage, werkplaatsproductie, montage van een bedrijfshal, trap/leuning, verzinken/coaten, ankerplan, renovatie/versterking, kwaliteitsdossier, woningbouw, dak/gevel, betonwerk, praktijkverbouwing, vier onderhoudsprocessen en vier engineeringprocessen. Zonder ingevulde uren wordt geen capaciteit gereserveerd.

## Controlebewijs

- JavaScript-/HTML-syntaxcontrole en statische beveiligingscontrole: geslaagd.
- Statische build en dist-verificatie: geslaagd.
- 10 gerichte browserproeven: geslaagd. Inclusief vier inlogmethoden, NL/EN/DE-schermen, 320–1280 px inlogopmaak, revisie-/uitnodigings-/werkpakket-/beheer-/betaalroutes, nonce-terugkeer, ongeldige/verlopen bestemmingen en geblokkeerde browseropslag.
- Gantt-proeven omvatten voorbeeld, annuleren zonder wijzigingen, toepassen uit catalogus, herladen, dropdownbehoud na opnieuw tekenen en selectie via de standaardtakenbibliotheek met eigen fase-uren.
- 178 gerichte integratiecontroles op mail, revisies, uitnodigingen, werkpakketten en betaling: geslaagd, met lokale providerfixtures; geen echte berichten of betalingen verstuurd.
- 21 statische/runtimecontroles: geslaagd, inclusief JWT-validatie in workerd.
- Volledige eerste unitrun: 583/584 geslaagd. De enige fout is de bestaande verwachting van een Engelse homepagezin in `website-seo.test.mjs:327`. Dezelfde test faalt op de ongewijzigde basiscommit; dit is afzonderlijk bevestigd.
- Gerichte eindrun inclusief mail-, authenticatie-, catalogus- en websiteversietests: 40/41 geslaagd; dezelfde bestaande homepageverwachting is de enige fout.
- Volledige cataloguscontrole via de browser: 2/2 geslaagd. Alle 73 templates geactiveerd, bij afzonderlijke projecten geselecteerd, gegenereerd, opgeslagen en na herladen inclusief afhankelijkheden gecontroleerd; optionele fasewaarden afzonderlijk beproefd.

## Publicatie en grenzen

Geen databasemigratie vereist. Publiceer eerst de website met ondersteuning voor `#cws-open`, vervolgens de private mail-Worker (renderer en wachtrijproducenten), daarna de app/API en de bijbehorende demobuild. Controleer de echte gedeployde bronversies per doel. Alleen de app of alleen de website publiceren levert de mailwijziging niet volledig op.

Niet bewezen: publicatie, werkelijke ontvangst van een nieuwe revisiemail en de volledige echte providerlogin tot een gedeelde revisie. De browserproeven gebruiken geïsoleerde accountfixtures. Reeds bezorgde mails worden niet aangepast; hun oude rechtstreekse link kan het oude Access-scherm blijven tonen. Er is geen Access-policy of klantrecht gewijzigd.

Publicatietoegang via de cloudbrowser werd automatisch geweigerd omdat deze beurt geen expliciet publicatieverzoek bevatte. Geen alternatieve route voor deze geweigerde dashboardactie gebruikt. De remote-pc was offline. Broncode en lokale controles worden los hiervan afgerond; voor live publicatie is eerst expliciete toestemming nodig.
