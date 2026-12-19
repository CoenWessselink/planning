# Taakmeldingen en gericht noemen

Bij een opgeslagen taak staat onder Reacties de keuze Deelnemer noemen. Kies bestaande deelnemers die deze taak mogen zien, schrijf een reactie en plaats die bewust. De reactie toont de gekozen deelnemers met @ en gebruikt de aangemelde afzender. Alleen tekst met een @ typen selecteert geen ontvanger.

Onder Meldingsregels kiest een planner een gebeurtenis/kolom en ontvangers. Het kanaal is **melding in CWS**. Status, datum, uren, mensen, middelen en opmerking zijn beschikbaar. Opslaan activeert de regel voor toekomstige relevante wijzigingen. Inschakelen of inhoudelijk wijzigen begint opnieuw vanaf dat moment. Uitschakelen stopt de regel en verbergt de afgeleide meldingen van die regel.

De gekozen deelnemer opent Meldingen bovenaan CWS. Een taakmelding kan als gelezen worden gemarkeerd of de huidige taak openen. Een melding verleent geen aanvullende rechten. Een taak die niet meer toegankelijk is levert geen zichtbare melding op. Projectgasten en meekijksessies krijgen deze bedrijfsfunctie niet. Een kijker kan eigen meldingen lezen maar geen regels maken of reacties plaatsen.

Dit kanaal verstuurt geen e-mail. Er zijn geen regels voor klanten vooraf ingesteld; openen, scrollen, een regel bekijken en een niet-relevante wijziging leveren geen bericht op. Overlappende regels leveren per ontvanger, taak, veld en wijzigingsgebeurtenis maximaal één melding op. Herhaald aanbieden van dezelfde reactie maakt geen dubbele vermelding.

Het scherm toont maximaal 100 recente taakmeldingen, afgeleid van maximaal 1.000 recente wijzigings-/reactiegebeurtenissen binnen het bedrijf. Het is geen volledig afleverarchief. De huidige taakrechten worden telkens opnieuw gecontroleerd; oude waarden uit de audit worden niet aan de ontvanger teruggestuurd. Regels en hun auditregistratie worden atomair opgeslagen. Leesmarkeringen zijn gebonden aan bedrijf en ontvanger.

Installatie vereist migratie `0042_activity_notifications.sql` vóór publicatie van de API. Dit voegt uitsluitend regelinstellingen en leesmarkeringen toe. Het verandert geen boekingen, toegangsrechten of mailinstellingen.

Bewijs: `tests/release/integration/activity-notifications-r04.test.mjs` controleert API, idempotentie, dubbele regels, versies, atomaire foutafhandeling en bedrijfs-/afdelingsgrenzen. `tests/release/e2e/activity-notifications-r04.spec.mjs` doorloopt de echte bediening in NL/EN/DE, inclusief mobiele ontvanger en het openen van een alleen-lezen taak.

## Overdracht en taakmeldingen

Kies bij een activiteit de volgende afdeling. Na afronding toont de werkplaatsmonitor de taak en de ontvangende afdeling. De ontvangende afdeling ziet het signaal binnen de gekozen periode en filters. De oorspronkelijke boeking blijft bij de uitvoerende afdeling en telt daar één keer mee. De planner legt voorgangers apart vast en geeft elke volgende taak zelf vrij. Bij een certificaateis controleert het signaal de geldigheid voor iedere medewerker op de geplande datum.

De keuze voor een vermelding wordt na een geslaagde reactie gewist. Kies bij een volgende reactie opnieuw wie een melding krijgt. Een kijker ziet de eigen berichten en krijgt geen lijst met deelnemers of meldingsregels. Een planner kan een regel uitschakelen als een ontvanger is vertrokken. Bij opnieuw inschakelen worden de rechten opnieuw gecontroleerd.

De tests `activity-handoff-r07.test.mjs` en `activity-handoff-r07.spec.mjs` doorlopen werkvoorbereiding, productie, conservering en montage met fictieve gegevens. De inspectie in deze keten is handmatig bevestigd. De afzonderlijke broncontroles gebruiken gesimuleerde externe antwoorden. Praktijkacceptatie door het team en productiecontrole staan apart.
