# CWS Planning — Beheer & risicobeheersing

**Interne werkinstructie · 3 december 2026 · versie cws-ops-2026-12-03-v1**

## Beheer & risicobeheersing

Interne werkinstructie bij contractpakket cws-b2b-2026-12-03-v2. Peildatum: 3 december 2026. Deze handleiding voegt geen klantvoorwaarden toe en verklaart niet dat controles, verwijderingen of productie-uitrol al zijn uitgevoerd. De ondernemer blijft verantwoordelijk voor uitvoering en bewijs.

Eigenaar: CWS Projectmanagement & Engineering, eenmanszaak, Veldovenweg 17, 7621 GR Borne; KvK 98090097. Operationeel en privacycontact: info@cws-planning.nl, +31 6 39443938. Wijs bij afwezigheid een bevoegde vervanger aan en leg bereikbaarheid vast.

### Open punt: verzekering en TransIP

De ondernemer heeft op 3 december 2026 aangegeven geen polis voor deze softwaredienst/gegevensverwerking te hebben. De accountdocumenten vo-coen-wesselink-v8 en svo-coen-wesselink-v6 bevatten beide in artikel 11.5 een verzekeringsplicht; zij zijn daarom niet geaccepteerd. Regel passende dekking of een schriftelijk geaccepteerde afwijking en rond de toepasselijke verwerkersafspraak af. Laat tot die tijd geen extra klantprojectgegevens via e-mail aanleveren. Dit document maakt ontbrekende dekking of een ontbrekende leveranciersafspraak niet in orde. [T]

### 1. Houd beleid en dagelijkse uitvoering bij elkaar

| Moment | Verantwoordelijke handeling / bewijs |
| --- | --- |
| Iedere werkdag | Controleer de verzoekenwachtrij, info-mailbox en betaalopvolging. Noteer eigenaar, uiterste datum en volgende actie. Bij een incident direct handelen; een dagelijkse controle verlengt geen wettelijke termijn. |
| Bij iedere klant / bestelling | Controleer zakelijke contractspartij en bevoegde besteller. Bewaar gekozen pakket, prijs, actieve aanvaarding, tijdstip, actor, bedrijfsomgeving, documentversies en hashes. Bewaar het oorspronkelijke bewijs; vul oude aanvaarding niet achteraf fictief aan. |
| Maandelijks | Voer vervallen bewaartermijnen uit; inventariseer losse exports, supportbijlagen en herstelkopieën. Leg aantallen, uitzonderingen, reden, vervolgdatum en uitvoerder vast. Controleer nog openstaande terugbetalingen en providerstoringen. |
| Per kwartaal | Beoordeel beheerdersrechten, apparaten, sleutels en leveranciers. Oefen herstel met afgeschermde gegevens; controleer bedrijfsafscheiding en het opnieuw toepassen van verwijderingen. Bewaar een beknopt testverslag. |
| Bij wijziging / jaarlijks | Herbeoordeel verzekering, aansprakelijkheidsrisico, verwerkingsregister, subverwerkers, locaties en exportformaat. Informeer klanten vooraf volgens hun contract; publiceer een nieuwe versie zonder bestaande versies te overschrijven. |

### 2. Bescherm de onderneming zonder onhoudbare garanties

Behoud het aansprakelijkheidsplafond met de wettelijke uitzonderingen uit de voorwaarden. Geen belofte van foutloosheid, vaste uptime, onbeperkte back-ups, uitsluitend Europese opslag of volledige uitsluiting van aansprakelijkheid. De software ondersteunt planning; constructieve, hijs- en andere veiligheidsbeslissingen blijven professionele controles vragen. De eenmanszaak houdt privé-aansprakelijkheidsrisico. Laat de concrete ICT-/beroeps-, bedrijfs- en cyberdekking, uitsluitingen, limieten en eigen risico schriftelijk beoordelen; sluit geen verzekering af zonder een concrete prijs en opdracht. [K, I]

## Register van verwerkingen

Artikel 30 AVG: dit is de vaste activiteitenbeschrijving. De structurele SaaS-verwerking is niet incidenteel; de uitzondering voor kleine organisaties biedt hier geen vrijstelling. Houd daarnaast een afgeschermde klantenindex bij met naam/contact van iedere verantwoordelijke, tenant-ID, privacycontact, toepasselijke DPA, eventuele vertegenwoordiger/FG, start/einde en afwijkende instructies. Vul die index bij aansluiting in en actualiseer haar bij iedere relevante wijziging. Neem geen klantinhoud of wachtwoorden op. [1, 2]

| Activiteit en rol | Betrokkenen / gegevens / handelingen | Doel, grondslag, ontvangers en termijn |
| --- | --- | --- |
| C1 · CWS verantwoordelijke — Contact en demo | Aanvragers en zakelijke contactpersonen: naam, bedrijf, e-mail, onderwerp en bericht; ontvangen, beantwoorden en registreren. | Aanvraag afhandelen: overeenkomst/voorbereiding waar betrokkene partij is, anders noodzakelijk gerechtvaardigd zakelijk belang. Cloudflare en TransIP. Maximaal 12 maanden na laatste inhoudelijke afhandeling, tenzij noodzakelijk klantdossier. |
| C2 · CWS verantwoordelijke — Contract en betaling | Bestellers, ondernemers en factuurcontacten: adres, zakelijke identificatie, bestel- en betaalstatus, factuur, contractbewijs; bestellen, factureren en verantwoorden. | Uitvoering overeenkomst, fiscale plicht en bewijs van afspraken. Cloudflare; Mollie als eigen verantwoordelijke voor betaaldiensten; TransIP voor correspondentie; bevoegde adviseurs waar nodig. Fiscale basisadministratie in beginsel 7 jaar. |
| C3 · CWS verantwoordelijke — Eigen toegang en beveiliging | Gebruikers en beheerders: e-mail, basisidentiteit, rol, IP-/verzoekgegevens en relevante gebeurtenissen; verifiëren, autoriseren, voorkomen en onderzoeken van misbruik. | Noodzakelijk gerechtvaardigd belang bij veilige dienstverlening en wettelijke plichten waar van toepassing. Cloudflare; Google alleen bij gekozen Google-login voor diens eigen identiteitstaak. Bewaar alleen zolang noodzakelijk; toets providertermijnen en concrete incidentbehoefte. |
| C4 · Gemengde rol — Support en exit | Contactpersonen en gebruikers: verzoek, bevoegdheid, diagnose, uitvoering en beperkt bewijs; ondersteunen, exporteren, afrekenen en verwijderen. | Eigen administratie: overeenkomst/wettelijke plicht en noodzakelijk bewijs. Klantinhoud: gedocumenteerde opdracht (P1). Cloudflare/TransIP. Gewone gesloten support uiterlijk na 2 jaar beoordelen; onnodige projectkopieën eerder wissen. |
| P1 · CWS verwerker — Bedrijfsplanning per klant | Gebruikers, personeel, ingehuurde krachten en ingevoerde zakelijke contacten: namen, zakelijke contactgegevens, rollen, taken, uren, niet-medische afwezigheid, projectdocumenten en audit; opslaan, tonen, wijzigen, delen, herstellen en exporteren. | In opdracht van de klant voor planning en beheer. Cloudflare; TransIP uitsluitend als zulke gegevens in correspondentie komen, na regeling van de verwerkersafspraak. Tijdens dienst en afwikkeling; daarna wissen volgens blad 3. Geen eigen advertentie- of algemene AI-trainingsdoeleinden. |

### Internationale verwerking en beveiliging

Cloudflare, Inc. heeft een wereldwijd netwerk, waaronder EER en Verenigde Staten; de primaire D1-database draaide op de peildatum in West-Europa zonder EU-jurisdictievergrendeling. Bewaar de toepasselijke DPA, subverwerkers-/landenlijst en doorgiftegrondslag (toepasselijk adequaatheidsbesluit of standaardcontractbepalingen met benodigde aanvullende beoordeling). Leg concrete landen en wijzigingen in het leveranciersregister vast. Google en Mollie hebben eigen verantwoordelijkheden. Er is geen EU-only-toezegging. [K, 4]

Algemene maatregelen: TLS; ondertekende Cloudflare Access-identiteit; controles per bedrijfsomgeving en rol; beperkte beheer-/supporttoegang; geheimhouding; gecontroleerde wijzigingen, herstel en verwijdering; afgeschermde apparaten en sleutels. De actuele D1 Free Time Travel-termijn is 7 dagen en de applicatie bewaart maximaal 8 automatische planningversies; beide zijn geen onbeperkt archief of RPO/RTO-garantie. Verifieer deze feiten opnieuw na een plan- of techniekwijziging. [K, 5]

## Overstap, afrekening & verwijderen

Werk vanuit het afzonderlijke export-/overstap-/verwijderingsverzoek. Een exportdownload, opzegging of statuswijziging voert zelf geen migratie of vernietiging uit. Controleer de geautoriseerde klantbeheerder en juiste bedrijfsomgeving; bescherm bij tegenstrijdige instructies de gegevens totdat bevoegdheid is vastgesteld. [K, 3]

| Stap | Uitvoering en vast te leggen bewijs |
| --- | --- |
| 1 · Ontvangst | Registreer verzoektype, ontvangst, klant, bevoegdheid, scope, verantwoordelijke en datum. Bevestig procedure en termijnen. Start een voldoende duidelijk bevoegd overstapverzoek zonder extra contractuele wachttijd. Stel noodzakelijke vragen direct. |
| 2 · Termijnen | Normaal maximaal 30 kalenderdagen voor de overgang. Technisch aantoonbaar onmogelijk: binnen 14 werkdagen gemotiveerd melden met alternatief van maximaal 7 maanden. Verwerk een tijdig verzoek van de klant om een eenmalige verlenging. De interne status waiting_customer schort een wettelijke klok niet vanzelf op. |
| 3 · Overdracht | Spreek een periode zonder wijzigingen af. Laat een bevoegde beheerder de volledige cws-company-export-v2 JSON en alle oorspronkelijke bestanden downloaden. Controleer exportComplete, aantallen, waar aanwezig bytes/SHA-256, leesbaarheid en ontvangst. De stream is geen atomaire momentopname. Los concrete onvolledigheid op vóór afronding. |
| 4 · Einde en geld | Leg daadwerkelijke succesvolle overdracht en effectieve einddatum vast. Stop automatische verlenging bij Mollie en lokaal; controleer ook al ontstane betalingen. Bij echte Data Act-beëindiging: betaal ongebruikte vooruitbetaalde tijd evenredig terug, inclusief passende btw-correctie. Standaardexport/vereiste bijstand kost € 0. Gewone opzegging houdt de betaalde einddatum en kent op zichzelf geen proratarefund. |
| 5 · Providerstoring | Verschuif de werkelijke einddatum niet doordat annulering bij Mollie faalt. Leg storing, concrete vervolgactie en eigenaar vast in providerFollowup, zet hercontrole uit en corrigeer onterechte nieuwe afschrijvingen. Markeer billingReviewed pas na inhoudelijke controle. De verzoekstatus voltooit geen betaling. |
| 6 · Opvragen | Bevestig minstens 30 kalenderdagen opvraagmogelijkheid na het einde; verkort die niet door late administratie. Controleer retrievalUntil. Ook na gewone afloop geldt minstens 30 dagen; leg dit apart vast als de software geen automatische klok zet. Alleen een geverifieerd uitdrukkelijk verzoek kan eerdere vernietiging rechtvaardigen. |
| 7 · Verwijderen | Na vervallen opvraagtermijn en gecontroleerde afronding: inventariseer, toets bewaarplicht, voer tenantgerichte verwijdering uit en controleer het resultaat. Bevestig wat is gewist en welke beperkte uitzondering nog blijft, met grondslag en einddatum. Een delete-verzoek krijgt pas completed als de beschreven handeling werkelijk is uitgevoerd. |

### Verwijderinventaris en bewaarschema

Inventariseer actieve D1-tabellen, documentchunks en eventueel gebruikte objectopslag, planningversies, gebruikers-/uitnodigingsmetadata, eigen audit/support, e-mailbijlagen, exportbestanden, lokale browserkopieën onder CWS-beheer en losse SQL-/herstel-/oefenkopieën, waaronder bestaande C:\Temp-mappen. Maak eerst een afgebakende inventaris met aantallen en uitzonderingen; gebruik geen ongecontroleerde algemene wisopdracht. Vernietig niet voortijdig kopieën die nog nodig zijn voor de afgesproken overdracht.

Actieve klantdata en losse CWS-kopieën verdwijnen na de afwikkeling. Afgeschermde providerherstelkopieën verdwijnen door rotatie uiterlijk binnen 30 dagen na actieve verwijdering; controleer de feitelijke afloop (D1 Free: 7 dagen). Voer eerdere verwijderingen opnieuw uit na herstel. Bewaar minimaal noodzakelijk uitvoeringsbewijs, zonder gewiste projectinhoud te archiveren. Contact: maximaal 12 maanden; gewone gesloten support: beoordeling uiterlijk 2 jaar; fiscale basisadministratie: in beginsel 7 jaar. De fiscale plicht rechtvaardigt geen 7 jaar opslag van alle planning. [K, 5, 6]

## Incidenten, rechten & bewijs

### Direct handelen bij een beveiligingsincident

Leg ontdekking en kennisname met tijdzone vast. Beperk toegang en schade gericht, stel relevante logs veilig en noteer feiten, getroffen bedrijven, gegevenscategorieën, vermoedelijke omvang, gevolgen en maatregelen. Verspreid geen onnodige klantinhoud in onderzoekstickets. Schakel passende technische hulp in; contacteer verzekeraar uitsluitend als er daadwerkelijk dekking is.

Als verwerker: meld een datalek onverwijld aan de bevoegde klantcontacten; wacht niet tot het hele onderzoek gereed is en lever ontbrekende informatie na. De klant beslist over eigen meldingen aan AP en betrokkenen; CWS helpt en neemt wettelijke verantwoordelijkheid niet over met een algemene clausule. Als CWS zelf verantwoordelijke is: beoordeel melding zonder onredelijke vertraging en zo mogelijk uiterlijk 72 uur na kennisname, tenzij een risico voor rechten en vrijheden onwaarschijnlijk is. Bij waarschijnlijk hoog risico moeten betrokkenen onverwijld worden geïnformeerd, behoudens een toepasselijke wettelijke uitzondering. Documenteer ook de onderbouwing van niet-melden. [1, 7]

### Privacyverzoeken en afhandeling

Registreer ontvangst, identiteit, rol, scope, eigenaar en deadline. Gebruik een proportionele bevoegdheidscontrole; vraag niet standaard om een volledig identiteitsbewijs. Eigen AVG-verzoeken krijgen in beginsel binnen één kalendermaand een reactie; een wettelijke verlenging wordt binnen die eerste maand gemotiveerd meegedeeld. De interne 28-dagentermijn voor een delete-verzoek is een werkdoel, geen vervanging van de kalendermaand. Stuur verzoeken over klantinhoud zonder onnodige vertraging aan de klant door en handel op diens rechtmatige instructie. [1, K]

### Bewijs dat de afspraken worden uitgevoerd

Bewaar per zaak een beperkt log: verzoek-ID, bedrijf, bevoegde opdrachtgever, ontvangst/kennisname, feiten, gekozen grondslag, verantwoordelijke, uiterste datums, communicatie, betaalcorrecties, controles en uitkomst. Maak iedere uitzondering tijdelijk en toetsbaar. Houd klantenindex, leveranciersregister, verwerkingsregister, incidentregister en verwijderkalender afgeschermd. Een handleiding zonder toegewezen eigenaar en bijgehouden klok is geen uitgevoerde procedure.

### Bronnen en vastgelegde uitgangspunten

[K] Contractpakket cws-b2b-2026-12-03-v2: voorwaarden, verwerkersovereenkomst, privacyverklaring en gegevens-/overstapafspraken van 3 december 2026. Technische referentie: functions/api/company.js, data-requests.js en _legal_documents.js; vastgestelde configuratie op de peildatum. Deze handleiding bevat geen verklaring van afgeronde productievalidatie.

[T] Door de beheerder gelezen TransIP-accountdocumenten vo-coen-wesselink-v8 (9 pagina’s) en svo-coen-wesselink-v6 (8 pagina’s), beide artikel 11.5; ondernemersantwoord van 3 december 2026. Nog niet geaccepteerd. Cloudflare Self-Serve DPA is via de standaardvoorwaarden opgenomen; dit maakt TransIP-afspraken niet automatisch geldig.

[1] AVG, met name artikelen 12, 28, 30, 32–34: https://eur-lex.europa.eu/eli/reg/2016/679/2016-05-04?locale=nl

[2] AP, verantwoordingsplicht/verwerkingsregister: https://autoriteitpersoonsgegevens.nl/nl/onderwerpen/algemene-informatie-avg/verantwoordingsplicht

[3] Dataverordening (EU) 2023/2854, hoofdstuk VI: https://eur-lex.europa.eu/eli/reg/2023/2854/oj?locale=nl

[4] Cloudflare DPA en subverwerkers: https://www.cloudflare.com/cloudflare-customer-dpa/ · https://www.cloudflare.com/gdpr/subprocessors/

[5] D1 Time Travel en locaties: https://developers.cloudflare.com/d1/reference/time-travel/ · https://developers.cloudflare.com/d1/configuration/data-location/

[6] Belastingdienst, administratie bewaren: https://www.belastingdienst.nl/wps/wcm/connect/bldcontentnl/belastingdienst/zakelijk/btw/administratie_bijhouden/administratie_bewaren/

[7] AP, datalek melden: https://autoriteitpersoonsgegevens.nl/themas/beveiliging/datalekken/zo-meldt-u-een-datalek

[I] KVK, eenmanszaak: https://www.kvk.nl/starten/de-eenmanszaak/ · Ondernemersplein, beroepsaansprakelijkheid: https://ondernemersplein.overheid.nl/bedrijfsvoering/verzekeringen/verzekering-beroepsaansprakelijkheid/
