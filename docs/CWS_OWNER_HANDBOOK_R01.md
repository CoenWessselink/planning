# CWS Planning — eigenaar en technisch beheer

Een verkorte werkinstructie staat in Platformbeheer → Technische controles → Beheerhandleiding. Het platform toont echte bedrijfsgegevens, automatische begrensde observaties en expliciet door de beheerder bevestigde externe controlerapporten. De bestaande private cron bewaart maximaal eenmaal per kwartier een observatie van databaseschema, vaste openbare bereikbaarheid, betaal- en mailaandachtspunten en de ouderdom van back-up- en herstelrapporten. Aangemelde functies, echte betaalafronding, ontvangst van mail en de inhoud van back-ups worden hierdoor niet automatisch bewezen. Uitblijven van een nieuw monitoringrapport wordt na een uur zichtbaar als te laat; een onbekend onderdeel blijft een aandachtspunt. Er worden geen nieuwe klantmails verzonden door deze controles. Een ontbrekend rapport of ontbrekende providerkoppeling blijft onbekend.

## Dagelijks en wekelijks

1. Open **Platformbeheer → Aandacht vandaag**. Volg nieuwe aanvragen en aflopende proefperiodes op via het juiste bedrijfsdossier. De aandachtlijst wordt bij het openen en bij **Vernieuwen** uit de actuele database opgebouwd; er is geen ongeteste achtergrondalarmdienst aan verbonden.
2. Controleer mislukte live betalingen, achterstallige abonnementen en controles die handmatige beoordeling vereisen. Gebruik **Betalingen** en de betaalprovider voor reconciliatie. Een beheerder kan geen betaling fictief betaald markeren.
3. Controleer mislukte, niet ingestelde en onzekere e-mails in het bedrijfsdossier. Aanbieding aan de mailprovider bewijst geen ontvangst in de inbox. Herstel configuratie of volg de bestaande expliciete herhaalactie; verstuur geen willekeurige duplicaten.
4. Behandel open supporttickets. Gebruik tijdelijke support alleen met toestemming voor een genoemde gebruiker en eventueel een project. Dit is een aparte CWS-weergave van dezelfde toegestane gegevens, geen exact gespiegeld klantenscherm. De klant kan stoppen; standaard is de sessie alleen lezen.
5. Controleer wekelijks bedrijfsopslag en de laatste back-up-, herstel-, release- en monitoringrapporten. Bedrijfsopslag is geen actuele Cloudflare-kostenmeting of providerlimiet.

## Een klant zelfstandig aansluiten

Kies **Bedrijf toevoegen** en doorloop bedrijfsnaam, eigenaar en producttoegang. Controleer de samenvatting en verstuur de eigenaaruitnodiging. Laat de eigenaar via de eigen aanmelding bevestigen dat de juiste omgeving en rol zichtbaar zijn. Controleer gebruikers, proefperiode en betaald abonnement apart. Een proefperiode is geen betaling en een uitnodigingsmail is geen bewijs dat de gebruiker toegang heeft aanvaard.

## Verifieerbare technische controles

Voer een controle echt uit in het daartoe bedoelde technische proces. Controleer het JSON-rapport, bewaar het origineel veilig in de back-up-/releaseopslag en kies **Controlerapport vastleggen**. Het platform bewaart alleen het resultaat, uitvoertijdstip, operator, reden, SHA-256 van het originele bestand en de gevraagde samenvatting. De server voert de externe controle niet opnieuw uit. Het register is onveranderbaar; corrigeer een fout met een nieuw rapport en een heldere reden.

Een geslaagde controle vereist ten minste één uitgevoerde controle en nul fouten. Een geslaagde herstelproef vereist daarnaast een expliciete herstelomvang, nul productieschrijfacties en nul uitgaande verzoeken. Een volledige databaseherstelproef bewijst geen selectief herstel van één bedrijf. Een geslaagde release vereist de exacte broncommit en deployment-ID's van app, website en demo. Het laatste mislukte rapport blijft zichtbaar naast het laatste geslaagde rapport; een later vastgelegde oude controle overschrijft geen recentere uitvoertijd.

## Een herstelproef uitvoeren

De kaart **Herstelproef volledige database** heeft een termijn van 90 dagen. De kaart **Herstelproef bedrijf** toont het laatste afzonderlijke resultaat. Een geslaagde bedrijfsproef verschuift de termijn van de volledige database niet. **Opnieuw nodig** betekent dat de controletermijn verstreken is. Bekijk het vorige resultaat en de bronhash in **Controlehistorie en publicaties**. Controleer bij een mislukte oude proef ook de vermelde omvang.

### Alleen de planning van één bedrijf

1. Oefen in een geïsoleerde testomgeving met twee bedrijven en ten minste twee opgeslagen versies. Leg de actuele versie, testgebruikers, rechten, abonnementen, bestanden en het tweede bedrijf vast als vergelijking. Gebruik bij een echt incident uitsluitend het afgesproken doelbedrijf.
2. Open **Bedrijfsdossier → Bedrijfsplanning herstellen**. Controleer naam en dossier. Kies bij de bedoelde versie **Verschillen bekijken**. Vergelijk het versienummer, de oorspronkelijke waarden en de huidige waarden. Download bij een begrensd voorbeeld het verschiloverzicht.
3. Vul de reden in en kies **Actuele planningexport downloaden**. Controleer de bedrijfs-ID, het versienummer en een herkenbare actuele waarde in het bestand. Bewaar de export afgeschermd. Stop bij twijfel over de bedrijfsnaam of de inhoud.
4. Bevestig de download en de vergelijking. Neem de getoonde bevestiging met HERSTEL en de bedrijfsnaam exact over. Kies **Planningherstel uitvoeren**. Bij een tussentijdse wijziging opnieuw vergelijken en een nieuwe export maken.
5. Heropen het dossier. Controleer of een nieuwe versie is ontstaan en of de bedoelde waarden zijn teruggezet. Controleer de gebruiker en de reden in de historie en vergelijk de overige gegevens uit stap 1. Registreer een oefenrapport als **Geselecteerd bedrijf**. Een echte ingreep in productie is geen geïsoleerde oefening.

### Volledige database in een afgeschermde kopie

Werk met de technische beheerder vanuit de gecontroleerde bronversie. Gebruik een vertrouwde SQL-back-up, het bijbehorende vergelijkingsbestand en een nieuwe afgeschermde uitvoermap. De proef maakt lokale kopieën van bedrijfsgegevens. Gebruik geen publicatiemap. In de volgende opdracht verwijzen de omgevingsvariabelen naar deze eigen lokale paden.

```sh
node scripts/verify-backup-restore.mjs --sql "$BACKUP_SQL" --source "$PWD" --manifest "$BACKUP_MANIFEST" --out "$NIEUWE_PROEFMAP"
```

Open `verification.json` in de uitvoermap. Controleer de bronhash, de tabelvergelijking, de tests, eventuele beperkingen, `productionWrites` en `externalRequests`. Bij `FAILED` eerst het gerapporteerde verschil onderzoeken. Bij `PARTIAL_EXTERNAL_STORAGE` de externe bestanden apart controleren en geen volledig herstel aftekenen. Alleen bij een onderbouwde volledige proef met nul fouten, nul productieschrijfacties en nul uitgaande verzoeken het geslaagde rapport vastleggen als **Geïsoleerde volledige database**. Bewaar het bewijs en beveilig de proefbestanden volgens de bedrijfsafspraken.

## Publiceren en terugzetten

Gebruik een schone, vastgezette broncommit en de bestaande releaseprocedure:

1. Maak en controleer een actuele productieback-up. Noteer database, tijdstip, SHA-256 en de veilige locatie. Laat productiegegevens niet in een publieke build terechtkomen.
2. Controleer nieuw benodigde migraties. Pas alleen de beoordeelde migraties toe via het bestaande migratieproces; de publicatie voert ze niet stilzwijgend uit. Test herstel vooraf in een geïsoleerde database.
3. Voer **npm run verify** volledig uit. Browser-sharding mag alleen de bestaande isolatie per poort/database gebruiken; de prestatiemeting draait apart na de overige shards. Bewaar het echte verificatierapport en de fingerprint.
4. Bouw app, website en demo uit dezelfde exacte broncommit met de bestaande releasebuilder. Controleer de manifesten en bron-/pakket-hashes. Publiceer in de volgorde demo, app, website via de bestaande release-deployer.
5. Controleer de publieke routes, assets en beveiligingsgrenzen. Controleer de aangemelde kernroute afzonderlijk: een publieke HTTP-controle bewijst geen klantsessie, betaling, mailontvangst of daadwerkelijke import. Leg commit, de drie deployment-ID's en controlerapporten vast.
6. Bij een regressie: bepaal impact en betrek technisch beheer. Gebruik de providerdeploymentgeschiedenis voor een bekende eerdere codeversie. **Een code-rollback zet de database niet terug.** Beoordeel datamigraties, writes sinds de back-up en eventuele compensatie afzonderlijk. Voer nooit een volledige databaserestore uit als vervanging voor selectief bedrijfsherstel zonder expliciete scopebeoordeling.

### Prijscontrole bij publicatie

Vergelijk bij een actieve verkoop de maand- en jaarbedragen op de tarievenpagina met de openbare betaalcatalogus. De productiecontrole in `scripts/review-deployment.mjs` vergelijkt bij een actieve livekassa beide bedragen met de Nederlandse tarievenpagina in de te publiceren versie. De controle vergelijkt ook de valuta, de btw en het totaal. Een afwijking moet worden uitgezocht voordat de vrijgave wordt afgetekend. Deze controle wijzigt geen prijzen, bestellingen of bestaande abonnementen en start geen betaling.

## Onderhoudskalender

| Moment | Controle | Bewijs |
| --- | --- | --- |
| Dagelijks | Aanvragen, proefperiodes, betalingen, mislukte mail, open incidenten/tickets | Actuele aandachtlijst en dossierhistorie |
| Wekelijks | Opslag, back-upcontrole, monitoringrapport, open technische acties | Gedateerd echt rapport, hash en operator |
| Iedere release | Back-up, migratiebeoordeling, volledige verificatie, broncommit, publicatie en nazorg | Verificatie en drie deployment-ID's |
| Ieder kwartaal | Geïsoleerde herstelproef; indien nodig selectief bedrijfsherstel apart | Herstelomvang, controles, nul productiewrites/uitgaande verzoeken |
| Ieder kwartaal | Account-eigendom, tweede beheerder, herstelroutes, technisch contact | Beveiligd bedrijfsaccountregister zonder wachtwoorden |

Deze kalender is een werkinstructie. Er wordt geen voltooide periodieke controle geclaimd voordat een echt rapport bestaat.

## Accountregister en technische terugval

Bewaar in het beveiligde bedrijfsregister voor ieder systeem: organisatie/eigenaar, hoofdbeheerder en tweede beheerder, doel, herstelroute, contract/billing-contact en technisch aanspreekpunt. Registreer **geen wachtwoorden, API-sleutels, tokens of herstelcodes** in tickets, documenten of controlerapporten.

De te controleren systemen zijn Cloudflare (Pages, D1, Access en eventueel R2), GitHub, Mollie, de mailprovider, DNS/domeinregistratie en back-upopslag. Controleer dat toegang vanuit organisatieaccounts hersteld kan worden en niet alleen via één ingelogde pc werkt. De concrete tweede beheerder en technische contactpersoon moeten door de eigenaar worden aangewezen; de software verzint deze personen niet.

## Eigenaarsacceptatie

Laat de eigenaar met deze handleiding een bedrijf vinden, een uitnodiging volgen, een proefperiode beoordelen, betaal- en mailstatus uitleggen, een supporttoestemming stoppen en een echt controlerapport terugvinden. Leg uitgevoerde taken en bevindingen vast. Een automatische test bewijst geen gebruikersonderzoek, onderhoudsuren of schaalbaarheid in een productieorganisatie.

### Overdracht oefenen

Laat de eigenaar en de aangewezen vervanger ieder vanuit een eigen organisatieaccount de bovenstaande routine doorlopen met testgegevens. Laat ze een verlopen of ontbrekende controle herkennen, de factuur en het verbruik vergelijken en de juiste herstelomvang kiezen. Laat de technische achtervang de geïsoleerde databaseproef voordoen en daarna door de vervanger herhalen. Noteer in het beveiligde bedrijfsregister per opdracht de uitvoerder, datum, uitkomst, bewijsplaats en de benodigde hulp. Een rol is pas overgedragen wanneer de betrokken persoon de taak aantoonbaar zelf kan uitvoeren.

## Providergebruik en kosten

1. Kies **Providergegevens vastleggen**. Selecteer de dienst en neem de account- of resourcenaam letterlijk over. Gebruik een herkenbare bestandsnaam zonder persoons- of betaalgegevens. Leg het meetmoment vast en vul alleen vastgestelde waarden in. Bij aantallen hoort de werkelijke meetperiode.
2. Kies voor een factuur de bron **Providerfactuur**, de juiste valuta, het bedrag in centen en de omvang. Gebruik bij kalenderdagen de optie **Inclusieve factuurdatums**. Controleer bedrag, periode en bron voor het bevestigen. Het register bewaart de bestandsnaam en hash en de ingevoerde gegevens. Het bronbestand blijft lokaal.
3. Kies **Vernieuwen** en vervolgens **Provideroverzicht downloaden**. Het JSON-bestand bevat de meest recente waarden per meetreeks binnen de laatste 100 handmatige of gecontroleerde rapporten en de laatste automatische meting. Het laat vrije toelichtingen, naam van het bronbestand en e-mailadres van de beheerder weg. Bewaar het bestand intern.
4. Vergelijk `service`, `resource`, `measurementPeriod`, `cost` en `reportSha256` met de bron. Een onbekend bedrag verschijnt als `null`. Nul cent is een uitdrukkelijk geregistreerd bedrag. Controleer overlappende perioden, correctiefacturen en dubbele bronnen afzonderlijk. Tel account- en resourcebedragen niet op. Bij een afwijking de verklaring en juiste bron vastleggen voordat je de vergelijking afrondt.


Platformbeheer toont apart gedateerde providergegevens. De beheerder kan echte meetwaarden en factuurbedragen vastleggen met de bronhash en de expliciete account- of resourceomvang. Het bronbestand blijft lokaal. Lege waarden blijven onbekend; een betaald Workers-plan is geen bewijs van een werkelijk maandbedrag. Aantallen zoals requests vereisen hun meetperiode. Nieuwe metingen vervangen geen historische bronbewijzen. De technische Cloudflare-sessie kon D1-metadata en Workers-limieten lezen; de billing-API gaf op 18 december 2026 HTTP 403. Die API-beperking blijft feitelijk. Daarna is via de veilig ingelogde Cloudflare Billing-weergave de betaalde factuur **IN-93935760** voor **Workers Paid, USD 5,00** gecontroleerd. De provider noemt de serviceperiode **11 december 2026 tot en met 10 januari 2027**; dit zijn inclusieve providerdatums, zonder aangetoond exact begintijdstip of eindtijdstip. Het is een accountfactuur. Hieruit worden geen kosten per klantbedrijf of kalendermaand afgeleid. Kies bij het vastleggen van een factuur met alleen kalenderdatums expliciet **Inclusieve factuurdatums** en neem de eerste en laatste datum letterlijk over. **Exact UTC** blijft de standaard voor bronnen die werkelijke tijdstippen vermelden; de app zet kalenderdatums niet automatisch om in zulke tijdstippen.

Het gecontroleerde PDF-bronbestand telt **55.190 bytes**, met SHA-256 `4b009a8097fdb7da8c93c73633b139f2cbb541a3e07e302119365a981af61b67`. De PDF en persoonsgegevens worden niet in de broncode opgenomen; de hash identificeert het afzonderlijk beveiligd bewaarde bewijs. Er is geen API-sleutel of ruimere machtiging in de app opgeslagen. Deze factuurcontrole bewijst geen R04-publicatie of menselijke eigenaarsacceptatie; die staan nog open.

De private cron legt ook de actuele D1-databasegrootte vast wanneer Cloudflare die als `size_after` teruggeeft. Dit is de volledige genoemde database, niet het opslaggebruik van één bedrijf. Deze meting gebruikt de bestaande databasebinding en bewaart geen providercredentials. Providerfacturen en accountbreed verbruik worden apart met hun echte periode en bron vastgelegd.
