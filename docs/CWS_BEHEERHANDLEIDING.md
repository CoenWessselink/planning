# CWS Planning — dagelijkse beheerhandleiding

Peildatum: 17 december 2026. Deze handleiding hoort bij de uitvoeringsbranch `codex/maak-compleet-20261217`. De nieuwe kalenderkiezer, het vereenvoudigde instellingenoverzicht, de uitgebreide supportkaart en importberekeningen zijn nog geen bevestigde productiepublicatie. Controleer voor gebruik de werkelijk gedeployde commit. Oudere R05/R06-handleidingen zijn historische verslagen; oude meldingen over nog niet ingerichte betalingen of mail zijn geen actuele accountcontrole.

## Begin op de juiste plaats

| Taak | Plaats | Benodigde rol |
| --- | --- | --- |
| Dagelijks werk, projecten, Gantt en Planbord | [CWS Planning](https://app.cws-planning.com/app/) | Bedrijfslid met passende module- en projectrechten |
| Eigen bedrijf, deelnemers, abonnement en support | [Bedrijfsbeheer](https://app.cws-planning.com/beheer/) | Bedrijfslid; gevoelige bedrijfsacties alleen beheerder |
| Bedrijven en centrale klantdossiers | Bedrijfsbeheer → Platformbeheer | Expliciet aangewezen platformbeheerder |
| Openbare site, demo en prijzen | [CWS Planning website](https://www.cws-planning.com/) | Openbaar |
| Broncode en testresultaten | [Planning-repository](https://github.com/CoenWessselink/planning) | Repositorytoegang |

Een medewerker/resource is geen gebruikersaccount. Een medewerker aan werk toewijzen verstuurt geen uitnodiging en verleent geen toegang. Platformbeheer, het beheer van één bedrijf en beperkte projectdeelname hebben verschillende bevoegdheden.

## De korte dagelijkse ronde

1. Controleer nieuwe aanvragen en onbeantwoorde supportvragen. Open bij iedere vraag het juiste bedrijfsdossier; controleer bedrijfsnaam en contactadres.
2. Controleer proefperioden die bijna verlopen, verlopen toegang en gemelde betaalproblemen. Behandel proefduur en betaald abonnement afzonderlijk.
3. Controleer de werkelijke verzendstatus bij meldingen over ontbrekende mails. Kijk naar ontvanger, project/bord, tijdstip en reden; voorkom dubbel aanbieden.
4. Controleer meldingen over opslaan of conflicten. Laat een gebruiker met een opslagfout zijn eigen concept behouden. Een browserherlaad is geen herstelbewijs.
5. Leg de uitkomst van een beheerhandeling kort vast in het dossier of supportticket. Deel geen wachtwoorden, toegangstokens of persoonlijke uitnodigingslinks in openbare notities.

Dit is een werkvolgorde, geen automatische bewaking. Het huidige platform verzamelt niet vanzelf alle providerincidenten, kosten, back-upresultaten en publicatiebewijzen op één scherm. Een ontbrekende controle betekent onbekend; een leeg meldingenvak bewijst geen gezonde dienst.

## Nieuw bedrijf of gratis proefperiode

De klant kan zelf via **14 dagen gratis proberen** een bedrijf maken. Een actieve proefperiode opent de eigen planning zonder verplichte voorafgaande betaling. Tijdens de eerste inrichting kan de klant Excel importeren, een branchevoorbeeld kiezen of leeg beginnen. Een afgebroken import blokkeert het bedrijf niet.

Voor een bedrijf dat je vanuit Platformbeheer toevoegt geldt: de eerste beheerder krijgt pas toegang na het accepteren van zijn persoonlijke uitnodiging. Controleer de weergegeven mailuitkomst. Een aangemaakte uitnodigingslink bewijst geen verzonden of ontvangen mail.

Controleer in het dossier:

- bedrijfsnaam, contact en bedoelde eerste beheerder;
- bedrijfstatus, modules en gebruikerslimiet;
- afzonderlijke begin-/einddatum van de proefperiode;
- daadwerkelijk geaccepteerde deelnemers en eventuele nog openstaande uitnodiging.

Bij een onderbroken aanmelding hervat je de bestaande route. Maak niet opnieuw hetzelfde bedrijf aan om een betaal- of mailprobleem op te lossen.

## Proefperiode verlengen en betaald doorgaan

Een bevoegde platformbeheerder beheert de afzonderlijke proefperiode bij **Toegang en pakket beheren**. De datumvelden in dit beheervenster zijn expliciet **UTC**. Zet een Nederlandse afspraak naar UTC om voordat je deze invoert; de zomer-/wintertijd maakt het verschil niet altijd één uur. Noteer de reden en de afgesproken einddatum in het dossier.

Een proefverlenging registreert geen betaling en wijzigt geen bestaande facturen. Laat een klant voor betaald doorgaan de bestaande abonnementsroute gebruiken, zodat projecten, instellingen en deelnemers behouden blijven. Een gekozen betaalmethode, geopende Mollie-pagina of terugkeer naar CWS bewijst geen geslaagde betaling. De serverbevestigde betaalstatus bepaalt de financiële verwerking en toegang.

Bij een afwijking vergelijk je bedrijf, bestelling, bedrag/valuta, betaalpoging en actuele providerstatus. Gebruik bestaande historische pogingen als bewijs; start geen nieuwe echte betaling alleen om de fout te onderzoeken. Een verkeerd ingestelde bedrijfstatus is geen vervanging voor het afhandelen van een openstaande betaling.

## Uitnodiging of mail komt niet aan

1. Open het juiste bedrijfs-/projectdossier en controleer het exacte adres, afzender, bedrijf en project/bord.
2. Lees de beschikbare verzendstatus. **Klaargezet**, **aangeboden/verstuurd**, **afgeleverd indien bekend** en **mislukt** betekenen verschillende dingen. Afgeleverd bewijst geen inboxplaatsing.
3. Vraag de ontvanger om Inbox en Ongewenst te controleren. Bij een structureel probleem zijn de echte ontvangen headers en het verzenddienstlog nodig om SPF/DKIM/DMARC-uitlijning te beoordelen.
4. Bied alleen opnieuw aan via de bewuste daarvoor bedoelde actie, nadat je hebt vastgesteld wat de vorige poging deed. Deel een persoonlijke link alleen met de bedoelde ontvanger.
5. Bij een onbekende uitkomst na aanbieden niet blind opnieuw versturen: controleer eerst de provideruitkomst om dubbele uitnodigingen te voorkomen.

Tekst, projectnaam en actie blijven leesbaar wanneer de ontvanger afbeeldingen blokkeert. De automatische weergave van een logo wordt mede bepaald door de mailclient en kan niet door CWS worden gegarandeerd.

## Tijdelijk meekijken

De bedrijfsbeheerder opent **Support → Tijdelijke supporttoegang**, geeft een reden en kiest een beperkte geldigheidsduur. De bevestiging hoort bij de genoemde bedrijfsomgeving. Daarna kan de platformbeheerder vanuit het betreffende dossier een alleen-lezen-supportsessie starten.

- Eén supportsessie duurt maximaal 30 minuten en nooit langer dan de toestemming.
- In de supportkaart ziet de bedrijfsbeheerder de behandelaar, het bedrijf, de reden, begin-/eindtijd en de bekende status. **Supportstatus vernieuwen** haalt de actuele serverstatus op.
- **Meekijken stoppen** of **Toestemming intrekken** beëindigt de toegang aan de serverkant; een al geopend tabblad krijgt daarna geen nieuwe toegestane gegevens of writes.
- De supportgebruiker ziet een duidelijke alleen-lezenbalk en kan de sessie zelf beëindigen.
- De sessie toont dezelfde bedrijfsgegevens als een lezer. Zij volgt niet automatisch het scherm, muis of de exacte huidige selectie van een andere gebruiker.

Dit mechanisme geeft geen bevoegdheid om namens de gebruiker te wijzigen. Voor het werkelijk volgen van een specifieke gebruiker of beperkte projectcontext is aanvullende uitgewerkte functionaliteit nodig; een bedrijfssessie niet als die functie presenteren.

## Kalenders, capaciteit en uren

Gebruik **Instellingen → Kalenders** voor bedrijf, afdeling, medewerker, middel of machine. Dubbelklik op een afdeling/resource opent de eigenschappen met de bijbehorende kalenderknop.

1. Kies de juiste afdeling of resource.
2. Controleer de vaste weekdagen en uren.
3. Voeg afwijkende dag of periode toe en bekijk het concept.
4. Sla op en controleer de bevestigde opslagstatus.
5. Controleer de uitkomst in Capaciteit en Planbord op de betreffende periode.

Een bedrijfssluiting gaat vóór afdeling en individu. Afdelingsuren zijn totale mensuren en worden niet nog eens met het aantal medewerkers vermenigvuldigd. Kalenderwijzigingen wijzigen geen taakbehoefte of bestaande boekingsuren automatisch. De server kan een wijziging afwijzen die reeds vrijgegeven inzet ongeldig maakt; los het concrete conflict op.

Beschikbare uren, benodigde uren en verschil blijven afzonderlijke waarden. Totalen van projecten/afdelingen zijn neutraal; de afzonderlijke rij Verschil toont tekort/ruimte. Mensuren en machine-uren zijn verschillende eenheden.

## Uren en duur importeren

Kies in **Slim importeren** het importdoel Projecttaken en controleer de veldkoppelingen. Een bron met Aantal personen, Uren per persoon per werkdag en Duur kan bijvoorbeeld 3 × 8 × 2 = 48 mensuren voorstellen. Kies bewust de dagtelling en bevestig de berekening. Bij kalenderdagen kan het aantal werkbare dagen kleiner zijn: een vrijdag plus zaterdag is twee kalenderdagen maar bij een gewone werkweek één werkdag. Een bekend brontotaal dat hiermee botst wordt niet stil vervangen.

Met één start- of einddatum en een bevestigde duur kan de andere datum worden voorgesteld. De werkdagoptie volgt de bedrijfskalender; de opgegeven datum wordt niet stil van een gesloten dag verschoven. Nul dagen vraagt bevestiging als mijlpaal en kan geen positieve benodigde werkuren verbergen. Zonder datum blijft het werk ongepland; aantallen worden niet automatisch echte medewerkers, resources of boekingen.

Een bewaard profiel kan de veldkoppeling en betekenis van uren/dagen onthouden. Bij een andere bronstructuur geldt het niet automatisch. Gewijzigde bronwaarden vragen opnieuw bevestiging van de afgeleide waarden. De laatste oude/nieuwe preview en bevestigde opslag blijven bepalend. Visuele kleur-/datumrasters, ingewikkelde onderbrekingen en andere onbegrepen indelingen blijven afzonderlijke controlepunten; importeer ze niet door onbekende kolommen ongemerkt weg te laten.

## Opslag, herstellen en een fout onderzoeken

**Opgeslagen** hoort bij bevestigde opslag. Bij **Opslaan mislukt** of een versieconflict: behoud eerst het lokale concept, lees de fout en vergelijk met de actuele serverversie. Voorkom dat twee planners elkaars werk stil overschrijven.

Gebruik voor een gewone vergissing eerst de bestaande **Ongedaan maken**-/herstelactie. Voor terugzetten naar een oudere planningversie: open de herstelroute, controleer bedrijf en versie, bekijk verschillen en maak de gevraagde export. Herstel opnieuw beoordelen wanneer ondertussen iemand heeft opgeslagen.

De bedrijfsexport is niet hetzelfde als een complete database-/bestandsback-up. Een volledige gedeelde database terugzetten kan ook andere bedrijven en recente betalingen/rechten raken. Het gedocumenteerde herstelscript test daarom eerst op een nieuw, geïsoleerd doel. Volg [RECOVERY.md](RECOVERY.md); dat document onderscheidt planningsversies, volledige SQL, bestandsinhoud en infrastructuurherstel.

Leg bij een melding vast: tijdzone/tijdstip, bedrijfs-ID, project/bord, zichtbare foutcode, laatste bevestigde versie en een korte herhaalbare handeling. Een screenshot mag geen persoonlijke toegangstoken of gevoelige klantinhoud onnodig verspreiden.

## Publicatie en terugval

De huidige GitHub-controle voor de uitvoeringsbranch voert modellen, echte lokale API-contracten, Workers-runtime, syntax/beveiliging, build en browsers uit. Zij gebruikt testgegevens en publiceert niets. Bewaar commit, bronboom, testlog en rapport bij elkaar. Een geslaagde CI-run is nog geen bewijs voor de externe login-, mail-, betaal- of productieherstelroute.

De bestaande releasehulpmiddelen zijn:

```bash
npm run verify
node scripts/build-release.mjs --help
node scripts/deploy-release.mjs --help
```

Een echte release gebruikt de volledige gecontroleerde commit en kiest expliciet **preview** of **production**. `build-release.mjs --verify` maakt het verifieerbare pakket; `deploy-release.mjs` weigert een gewijzigd pakket of afwijkend verificatiebewijs. Deze scripts behandelen app, demo en website samen; ze voeren geen databasemigratie uit. Raadpleeg de vaste doelconfiguratie in het script en controleer de werkelijk geretourneerde host/deployment.

Vóór publicatie horen een actuele gecontroleerde back-up en een bekende vorige deployment bij het releasebewijs. Controleer na publicatie werkelijke versie, login/retour, openbare routes, geselecteerde kernhandelingen en foutlogs. Een vorige appversie terugzetten herstelt geen databasewijzigingen; herstel recente gebruikerswrites niet ongemerkt naar een oud exportmoment.

## Accounts en eigenaarschap

| Dienst | Wat moet beschikbaar blijven | Waar beheren |
| --- | --- | --- |
| GitHub | Eigenaarschap repository, bron en Actions-/releasebewijs | GitHub-account/organisatie |
| Cloudflare | Account, Pages, D1, toegangsvoorziening, domeinkoppeling en actuele bindings/secret-namen | Eigen Cloudflare-account |
| Mollie | Goedgekeurd profiel, betaalstatussen, webhooks en facturatiecontrole | Eigen Mollie-account |
| Domeinen en mail | Domeineigendom, DNS-delegatie, mailboxen en herstelcontact | Eigen registrar/mailaccount |
| Mailverzending | Gevalideerd verzenddomein, afzender en verzendresultaten | Werkelijke gekoppelde verzenddienst |
| Externe CWS-producten | Apart productaccount, bron, hosting en rechten | Eigen Material-/WeldInspectPro-omgeving |

Bewaar wachtwoorden, geheime sleutels en herstelcodes in een eigen geschikte wachtwoordkluis. Een document met alleen secret-namen is geen herstelbare kopie van de geheime waarden. Zorg dat beheer niet afhankelijk is van één remote-pc of één chatsessie.

De CWS-documentlimiet per bedrijf is geen Cloudflare-accountlimiet en geen optelsom van alle broncode, historie en databaseopslag. Controleer werkelijk verbruik/kosten bij de gebruikte providerdiensten en beoordeel interne klantlimieten apart. Dit document bevat geen onbevestigde providerquota of kostenbedragen.

## Onderhoud en eigenaarsproef

Bekijk regelmatig mislukte mails, betalingen, opslag-/API-fouten en toegangsmeldingen. Controleer bij releases beveiligingsupdates en test de relevante kernroutes. Oefen herstel periodiek buiten productie en leg datum, bronversie en resultaat vast. Verifieer dat databestanden, documentinhoud, configuratie en benodigde toegangen herstelbaar zijn; alleen een groene health-URL is daarvoor onvoldoende.

Toets met een afzonderlijk testbedrijf of je zonder technische hulp een bedrijf kunt vinden, proefdatum begrijpen, uitnodigingsstatus beoordelen, support intrekken, kalenderuitzondering opslaan, export maken en een verschil-/herstelvoorstel beoordelen. Voer geen echte betaling of productiedatabaseterugzet uit als oefening. Noteer waar hulp nodig blijft.

Dagelijks klantbeheer kan grotendeels zelfstandig via deze schermen. Volledig zelfstandig technisch onderhoud, continuïteit bij afwezigheid en onbeperkte schaal zijn hiermee niet bewezen. Houd een bereikbare technische achtervang en een actueel account-/hersteloverzicht beschikbaar.
