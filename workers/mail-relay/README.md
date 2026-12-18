# Private mail voor CWS Planning

Deze Worker is uitsluitend bereikbaar via de `CWS_MAILER`-servicebinding van de beschermde productie-app en de openbare productie-website. De website gebruikt deze na opslag van contact- en demoaanvragen voor de vaste interne inbox. `workers_dev` en `preview_urls` zijn uitgeschakeld; er zijn geen routes of custom domains. De native Cloudflare Email Service `EMAIL.send`-binding mag alleen versturen vanaf `noreply@cws-planning.com` (naam CWS Planning). Het vaste antwoordadres is `info@cws-planning.nl`. Er zijn geen accountbrede API-tokens, SMTP-wachtwoorden of publiek aanroepbare mailroutes.

De binding heeft geen ontvangerrestrictie. Cloudflare Email Sending moet op het account actief zijn, het verzenddomein moet geverifieerd zijn en het account moet verzending naar klantadressen toestaan. `E_RECIPIENT_PLAN_RESTRICTED` wordt zichtbaar als `not_configured`; een werkende eigen testmail bewijst niet automatisch dat willekeurige klantadressen zijn toegestaan.

## Berichtcontract

`POST /send` accepteert `{recipient, subject, text}`: één gewoon e-mailadres, een onderwerp van maximaal 200 tekens, platte tekst van maximaal 30.000 tekens en een begrensde requestbody van 2 MiB. Voor betaalbevestigingen is één optioneel `invoice: {filename, content}` toegestaan. De naam moet een CWS-factuur- of creditnotanummer zijn; content is begrensde base64 van een PDF. Het product genereert dezelfde PDF als de beveiligde factuurdownload. Willekeurige bijlagen, URLs, afzenders, antwoordadressen, HTML en headers blijven geweigerd.

De relay decodeert de gevalideerde base64 naar een `ArrayBuffer` voordat hij `EMAIL.send` aanroept. Dit bewaart alle PDF-bytes, inclusief nulbytes en waarden boven 127. Een base64string als native bijlagecontent kan als tekst worden verstuurd. Controleer bij een echte proef daarom ook de normaal MIME-gedecodeerde bijlage: deze moet met `%PDF-` beginnen en dezelfde SHA-256 hebben als de beveiligde download, zonder een extra base64decodering.

Een geslaagde native `{messageId}` geeft HTTP 202 met `accepted: true` en `deliveryConfirmed: false`. Dit is provideracceptatie, geen bewijs van inboxontvangst. Onderdrukte ontvangers moeten bij de provider een fout geven; schakel stil negeren daarvan niet in.

Een timeout of ongedocumenteerde provideruitkomst geeft status `sending`. De transportfunctie doet geen automatische retries. De aanroepende bedrijfsactie bewaakt idempotentie. Selfservice-welkomstmails gebruiken een atomische claim in de bestaande bedrijfsinstellingen; die claim wordt bij een onzekere uitkomst niet vrijgegeven. Uitnodigingen blijven aan hun eigen opgeslagen uitnodigings-ID en persoonlijke link gekoppeld. Expliciet opnieuw uitnodigen is een afzonderlijke gebruikersactie.

## Betaal- en factuurbevestiging

Migratie `0019_billing_email_outbox.sql` maakt de tabel `cws_billing_invoice_mail` met een `AFTER INSERT`-trigger op facturen. Alleen nieuw uitgegeven facturen en creditnota's krijgen atomisch een wachtrijrecord. Er is geen historische backfill; opnieuw verwerken van een oude betaling maakt geen mail aan. Elk document heeft maximaal één record.

Na geverifieerde betaling of terugbetaling probeert de app de nieuwe mail direct te versturen. De ontvanger en taal komen uit de onveranderlijke factuursnapshot, niet uit een nieuw formulier of de actuele bedrijfsinstellingen. De Engelstalige mail bevat het juiste factuurnummer, de daadwerkelijke documentbedragen, een PDF-bijlage en een beveiligde statuslink voor die bestelling en dat bedrijf. De mail belooft geen toegangsactivering wanneer die nog beoordeling vereist.

Dezelfde private Worker draait elke vijf minuten een cron. Deze leest maximaal tien verschuldigde **LIVE**-records uit de bestaande productie-D1 en gebruikt dezelfde native verzendfunctie. De cron heeft geen betaalprovidercredentials nodig en schrijft alleen verzendstatus naar de outbox. Een voorwaardelijke update claimt een record voordat de externe verzending begint; gelijktijdige callbacks, handmatige acties en cronruns kunnen zo niet dubbel verzenden.

- `pending`: nieuw document; nog niet aangeboden.
- `sent`: provider heeft het bericht geaccepteerd. Geen inboxontvangstbewijs.
- `failed` / `not_configured`: aantoonbare afwijzing of ontbrekende inrichting. Automatische retry na 5 minuten, 15 minuten, 1 uur, 6 uur en daarna dagelijks; geen klantbezoek vereist. Een bevoegde bedrijfs- of platformbeheerder kan eerder opnieuw proberen.
- `sending`: verzending gestart, uitkomst mogelijk onzeker. Geen automatische of gewone handmatige retry. Dit omvat een crash vóór de antwoordregistratie. Controleer het providerbericht en de outboxclaim voordat eventueel gericht herstel wordt uitgevoerd; zet deze status niet blind terug.
- `test_blocked`: testmail standaard geblokkeerd. Alleen een exact met het opgeslagen factuuradres overeenkomende `CWS_BILLING_TEST_MAIL_RECIPIENT` in een afgescheiden, expliciet toegestane testomgeving kan verzending toestaan. Deze waarde wordt niet in productiebron/config ingesteld. De productiecron behandelt nooit TEST-documenten.
- Bestaande facturen zonder outboxrecord: `not_scheduled` in beheer; uitsluitend PDF-download, geen terugwerkende mailactie.

Mailproblemen veranderen geen geverifieerde betaaldstatus, abonnement of toegangsrechten. De betaal- en platformbeheerpagina tonen de verzendstatus en uitsluitend bij een veilige bekende fout de knop voor een nieuwe poging. Beide API-routes controleren beheerrechten, origin en het juiste bedrijf. Mailaanvragen kunnen de opgeslagen ontvanger niet overschrijven.

## Automatische serviceberichten

Pas migratie 0035_service_mail.sql toe na 0034, vóór de nieuwe Worker en de nieuwe beheeromgeving. De registratie bevestigt de einddatum van een nieuwe proefperiode in het welkomstbericht. De enige aanvullende wachtrij is standaard uitgeschakeld. Volg [de activering en afmelding](../../docs/91003-service-mail-r04.md) per database. De bestaande factuurmail blijft de betalingsbevestiging.

De cron controleert per ronde ten hoogste vijf serviceberichten. Een providerlimiet of ontbrekende configuratie leidt tot maximaal drie nieuwe pogingen na 5, 30 en 120 minuten. Bij onzekere acceptatie blijft de status op sending staan. Controleer het resultaat bij de aanbieder voordat u herstel overweegt.

Controleer bij vrijgave ook het openbare mailbeeld via `scripts/review-deployment.mjs`. Het beeld moet op de website HTTP 200 geven met `image/png`, exact de geteste bytes en alleen voor dit bestand de waarde `cross-origin` voor `Cross-Origin-Resource-Policy`.

## Revisiemails

Vanaf migratie `0029_revision_mail_outbox.sql` bewaart een deelactie met `sendEmail:true` de eerste verzendpoging in hetzelfde record als de persoonlijke revisielink. De app probeert direct te versturen. De bestaande vijfminutencron verwerkt maximaal tien verschuldigde revisiemails per ronde. Elke poging controleert de bevoegdheid van de oorspronkelijke verzender en ontvanger, de bedrijfsstatus, het Gantt-abonnement en de geldigheid van de deellink.

Planbordrevisies gebruiken vanaf migratie 0032 dezelfde private verzenddienst. Na expliciete keuze voor e-mail staan maximaal tien verschuldigde persoonlijke berichten per vijfminutenronde klaar. De verzending gebruikt de vastgelegde ontvanger en controleert diens actuele toegang. Handmatig gedeelde en oudere links krijgen geen bericht. Een bevestigde afwijzing volgt dezelfde wachttijden als de Gantt-revisiemails. Een onzekere uitkomst blijft vastgehouden.

Bij een vastgestelde afwijzing of ontbrekende mailinrichting volgen maximaal vijf automatische herpogingen binnen de geldigheid van de link, na 5 minuten, 15 minuten, 1 uur, 6 uur en 24 uur. De oorspronkelijke verzender kan een afwijzing ook handmatig opnieuw aanbieden via `POST /api/revision-deliveries` met `action:"retryEmail"`, de opgeslagen `id` en de laatst gelezen `mailAttempts`. De server gebruikt het opgeslagen adres. Het aantal pogingen en de eerstvolgende geplande poging staan in `mailAttempts` en `nextMailAttemptAt`. Een time-out na mogelijke acceptatie blijft op `sending` zonder volgende poging totdat de providerstatus is uitgezocht. Een persoonlijke ontvangstbevestiging blijft een afzonderlijke actie van de ontvanger.

Vroegere deelacties en links die uitsluitend zijn gekopieerd, krijgen bij migratie geen verzending ingepland.

## Publicatie

1. Controleer Cloudflare Email Sending voor `cws-planning.com`: domein `Enabled` en `DNSConfigured`, toegestaan accountplan voor externe ontvangers, bindingafzender uitsluitend `noreply@cws-planning.com`, antwoordadres `info@cws-planning.nl`. Ontvangst/mailboxen en Access-codes zijn afzonderlijk.
2. Gebruik de volledige bestaande releasegate: schone exacte commit, `npm run verify`, `build-release.mjs` en onveranderde bronfingerprint.
3. Pas de migraties t/m `0032_planboard_revision_mail.sql` toe op de bedoelde databases **vóór** de nieuwe app en mail-Worker. De migratie plant geen bestaande facturen in. Inspecteer de outbox zonder klantinhoud af te drukken; na migratie kunnen nieuwe betalingen wel nieuwe records toevoegen.
4. Draai `node scripts/deploy-mail-relay.mjs --environment=production --commit=<exacte-sha>`. Dit valideert de private configuratie, exacte gedeelde bronmodules, productie-D1, apporigin en 5-minutencron, bouwt droog en schrijft een eenmalig pogingbewijs vóór de providerwijziging. Bij een onderbroken poging eerst de provider inspecteren; het pogingbestand niet verwijderen om blind opnieuw te proberen. Publicatie start zelf geen testmail, maar de cron kan daarna nieuwe LIVE-facturen verwerken.
5. Controleer bij de provider de exacte Worker, sender binding, productie-D1, cron en uitgeschakelde openbare routes. Publiceer daarna de reguliere Pages-release. Productie houdt `CWS_MAIL_PROVIDER=cloudflare-worker` plus de servicebinding; preview houdt `none` en een expliciet lege servicelijst. De demo en alle previews krijgen geen mailbinding of cron.
6. Voer uitsluitend een expliciet geautoriseerde test naar het eigen testadres uit, controleer echte inboxontvangst, afzender/antwoordadres, bijgevoegde PDF en beveiligde loginbestemming. Controleer vervolgens de ene outboxclaim en het providerbericht. Geen echte betaling, klantmail of historische backfill voor de test.

Bij een rollback blijven de additieve migratie en bestaande claims behouden. Stop zo nodig eerst de cron bij de provider. Het verwijderen van de outbox zou idempotentie verliezen en is geen rollbackstap. Een oude Pages-versie kan naast de additieve schemawijziging blijven draaien; nieuwe facturen blijven dan ingepland voor de actieve cron.

## Primaire bronnen

Geraadpleegd op 5 december 2026:

- [Email Service Workers API: replyTo, attachments en messageId](https://developers.cloudflare.com/email-service/api/send-emails/workers-api/)
- [Binaire PDF-bijlagen via ArrayBuffer](https://developers.cloudflare.com/email-service/examples/email-sending/email-attachments/)
- [Email send bindings en afzender-/ontvangerrestricties](https://developers.cloudflare.com/email-service/configuration/send-bindings/)
- [Email Service REST API](https://developers.cloudflare.com/api/resources/email_sending/methods/send/)
- [Resend API voor bestaande optionele transportconfiguraties](https://resend.com/docs/api-reference/emails/send-email)
- [Pages service bindings](https://developers.cloudflare.com/pages/functions/bindings/#service-bindings)
- [Workers cron triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/)
- [Workers.dev uitschakelen](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/#disabling-workersdev)
- [Preview-URL's uitschakelen](https://developers.cloudflare.com/workers/versions-and-deployments/version-urls/#from-wrangler-config)

## Bound operational observations

The existing private scheduled handler also records at most one immutable observation per fifteen-minute bucket. It checks the schema, four fixed anonymous public URLs without following redirects, aggregate live payment/mail attention counts and backup/restore report age. It does not send new notifications, inspect authenticated customer screens, complete payments or claim inbox delivery. D1 size_after metadata is recorded separately when the provider supplies it; unknown costs remain unknown. The existing production-only DB binding is reused; no new route or provider credential is introduced. Tests leave this disabled unless CWS_MONITOR_ENABLED is explicitly true; the verified production TOML pins it true.

The deploy script traverses all literal relative ESM dependencies and verifies every copied file against the source manifest. This includes publication-time and delivery-time workboard authorization helpers. A packaged-worker import test guards against missing transitive dependencies.
