# Welkomstmail en uitnodigingen — private Cloudflare-binding

Zie ook [servicemeldingen en expliciete activering](91003-service-mail-r04.md).

## Welkom bij selfserviceaanmelding

Een nieuwe bedrijfsomgeving die de ingelogde gebruiker zelf aanmaakt, krijgt één welkomstmail aan het door Access geverifieerde accountadres. Het vrije contactadres wordt hiervoor nooit gebruikt. De mail is in het Engels en bevestigt uitsluitend dat de bedrijfsomgeving is aangemaakt en de eigenaar als beheerder is gekoppeld. Bij een actieve proefperiode vermeldt de mail de einddatum en opent de klant direct zijn proefomgeving. Daarvoor hoeft geen pakket of betaling te worden gekozen. Bij een bedrijfsomgeving zonder actieve proefperiode blijft de abonnementsroute afzonderlijk. Een aanmaakbevestiging is geen betalingsbevestiging; de bestaande betaalroute heeft haar eigen bevestiging na een geverifieerde betaling.

De bestaande atomische provisioning-batch initialiseert alleen voor nieuwe selfservicebedrijven een interne `_welcomeEmail`-marker in `cws_companies.settings_json`. Er is geen nieuwe tabel, migratie of extra stateful cloudresource. Een conditionele D1-update claimt `pending` → `sending` voordat de maildienst wordt aangeroepen. Alleen de winnaar van die update kan versturen. De oorspronkelijke geverifieerde ontvanger en taal blijven bij een herhaalde aanvraag behouden. De marker wordt niet aan klanten getoond en de bestaande whitelist plus compare-and-swap voor profielupdates behoudt de marker en andere bedrijfsgegevens.

Een herhaald of gelijktijdig verzoek met dezelfde aanvraag-ID verstuurt geen tweede welkomstmail. Bestaande bedrijven zonder marker worden niet achteraf aangeschreven. Ontbreekt de providerbinding vóór de claim, dan blijft de mail onverstuurd en kan een latere hervatting één keer claimen. Na een daadwerkelijke poging blijft de claim bestaan, ook bij providerweigering, configuratiefout of een onzekere uitkomst. Er is geen automatische herkansing. Bij een onderbroken verwerking kan daardoor een mail uitblijven; inspecteer het providerbewijs voordat een afzonderlijke herstelactie wordt overwogen. Een mailfout maakt de reeds geslaagde bedrijfsaanmaak niet ongedaan en activeert nooit een betaald abonnement.

## Uitnodigingen

Medewerkersuitnodigingen, de eerste eigenaar bij **Bedrijf toevoegen** en **Uitnodigingslink vernieuwen** gebruiken dezelfde serveradapter in `functions/api/_mail.js`. De bestaande toegangscontrole, bedrijfsafbakening, opslag van uitsluitend de tokenhash, geldigheid van zeven dagen en eenmalige acceptatie blijven gelden. Een verzonden uitnodiging geeft nog geen bedrijfslidmaatschap.

De server bewaart per uitnodiging de uitkomst en het providerberichtkenmerk. Het portaal toont de uitkomst van de verzending; het bewaart bij hervatten van de bedrijfswizard alleen de bedrijfsgegevens en verzendstatus, nooit de persoonlijke uitnodigingstoken. Een herhaalde aanmaak van de bedrijfswizard met dezelfde aanvraag-ID verstuurt geen tweede mail. Expliciet vernieuwen maakt een nieuwe uitnodiging en trekt de eerdere openstaande uitnodiging in.

| Status | Betekenis |
|---|---|
| `not_configured` | De binding/configuratie ontbreekt of de native provider meldt dat verzending nog niet is ingericht. Geen bevestigde verzending. |
| `sent` | De provider heeft het bericht voor de bedoelde ontvanger geaccepteerd. Dit bewijst geen ontvangst in de inbox. |
| `failed` | De native provider weigert het verzoek. De bestaande REST-adapters gebruiken deze status ook voor een netwerkfout of onvolledige response. De persoonlijke uitnodigingslink blijft beschikbaar. |
| `sending` | Native provideracceptatie is onzeker, bijvoorbeeld na een timeout of een onderbroken antwoord. Niet automatisch opnieuw versturen. |

Bij een netwerkfout kan de uitkomst bij de provider onzeker zijn. De adapter herhaalt geen verzoek automatisch. Controleer de provider voordat u een uitnodiging opnieuw verstuurt. De persoonlijke link kan zo nodig afzonderlijk met de bedoelde ontvanger worden gedeeld.

## Herkenbare revisiemails

Revisiemails noemen het project of bord en het revisienummer in het onderwerp. De tekst vermeldt het bedrijf, de afzender met geverifieerd accountadres, de gekozen revisie, het bedoelde ontvangeradres en de geldigheid. Een bordnaam komt uit de onveranderlijke gepubliceerde bordversie. Een Gantt-projectnaam komt waar beschikbaar uit de gearchiveerde PDF; anders wordt uitsluitend de actuele naam uit hetzelfde bedrijf gelezen. Ontbreekt die, dan blijft het bekende project-ID staan. Een bronbordmomentopname kan ook haar bronversie vermelden. Interne celwaarden, andere projecten en de overige ontvangers gaan niet mee in de mail.

Een ontbrekende of mislukte contextcontrole gebeurt vóór de verzendprovider en wordt als bekende fout met de bestaande herkansingsregels geregistreerd. Onzekere provideracceptatie blijft vastgehouden en krijgt hierdoor geen extra poging. Er is geen automatische verzending door het wijzigen van een weergave of resource.

## Runtimeconfiguratie

De productie-release kiest `cloudflare-worker` en bindt de beschermde Pages-app en de openbare productie-website aan `cws-planning-mail`. De private Worker bindt native `EMAIL` met alleen `noreply@cws-planning.com` als toegestane afzender. Preview kiest `none` met een expliciet lege servicelijst; de demo heeft geen mailbinding. Deze route heeft geen accountbrede API-token of SMTP-wachtwoord nodig. De eerdere Resend- en Cloudflare REST-adapters blijven beschikbaar voor bestaande afzonderlijk geconfigureerde omgevingen.

| Variabele | Gebruik |
|---|---|
| `CWS_MAIL_PROVIDER` | `cloudflare-worker` kiest de private native servicebinding; `none` schakelt verzending uit. Leeg of `resend` behoudt Resend; `cloudflare` kiest de bestaande REST-adapter. Een onbekende waarde schakelt niets in. |
| `CWS_MAILER` | Private servicebinding naar `cws-planning-mail`, uitsluitend op de productie-app en de productie-website. Geen publieke URL of secret. |
| `CWS_MAIL_FROM` | Alleen voor de bestaande REST-adapters: een daadwerkelijk geverifieerde afzender. De native Worker gebruikt zijn vaste afzender en negeert deze variabele. |
| `RESEND_API_KEY` | Resend-secret wanneer Resend is gekozen. |
| `CWS_CLOUDFLARE_EMAIL_ACCOUNT_ID` | Cloudflare-account-ID van 32 hexadecimale tekens wanneer Cloudflare is gekozen. |
| `CWS_CLOUDFLARE_EMAIL_API_TOKEN` | Afzonderlijk Cloudflare API-token met de vereiste Email Sending Write-rechten op dat account. |
| `CWS_APP_URL` / `CWS_APP_ORIGIN` | De beschermde app-origin voor de uitnodigingslink, conform de gecontroleerde releaseconfiguratie. |

Een onvolledige expliciete Cloudflare-configuratie valt niet terug op Resend. Zo kan een onbedoelde provider/accountkoppeling geen uitnodigingen overnemen.

### Private native Cloudflare-binding

De server roept `CWS_MAILER.fetch()` aan met uitsluitend één ontvanger, onderwerp en platte tekst. De Worker valideert alle velden en bodylimieten en weigert extra afzenders, ontvangers, headers, HTML en bijlagen. Native verzending gebruikt `EMAIL.send({from:{email,name},to,subject,text})`. Alleen een geldig native `{messageId}` geeft HTTP 202 met `accepted: true` en `deliveryConfirmed: false`. Onderdrukte ontvangers moeten expliciet worden geweigerd; stil negeren daarvan blijft uit.

De Worker heeft geen workers.dev-URL, preview-URL, route of custom domain. Publiceer hem na de volledige releasegate met `scripts/deploy-mail-relay.mjs`, inspecteer de providerconfiguratie en publiceer daarna de reguliere Pages-release. Het script controleert de exacte geverifieerde bron en private configuratie, bouwt droog en registreert de poging duurzaam vóór de cloudwijziging. Zie `workers/mail-relay/README.md` voor volgorde en bewijsgrenzen.

### Resend

De bestaande `POST https://api.resend.com/emails`-route blijft behouden, inclusief `Idempotency-Key` per uitnodigings-ID. Alleen een geslaagde response met een niet-leeg bericht-ID geeft `sent`.

### Bestaande Cloudflare REST-adapter

De adapter gebruikt uitsluitend het officiële endpoint `POST https://api.cloudflare.com/client/v4/accounts/{account_id}/email/sending/send`, met Bearer-authenticatie. Een benoemde afzender krijgt de REST-vorm `{address, name}`. De native Workers-binding gebruikt hierboven bewust `{email, name}`; de beide providercontracten worden niet door elkaar gehaald.

`sent` vereist `success: true`, een niet-leeg `result.message_id` en de bedoelde ontvanger in `result.delivered` of `result.queued`. Een ontvanger in `permanent_bounces` of `suppressed_recipients` wordt niet als succesvol verzonden gemeld. Een HTTP 200 zonder bevestigde ontvanger volstaat niet.

De vaste provider-URL en gevalideerde account-ID voorkomen een vrije bestemming. Redirects worden niet gevolgd, zodat credentials en persoonlijke uitnodigingslinks niet worden doorgestuurd. De adapter neemt geen ongedocumenteerde idempotentiegarantie van de Cloudflare REST API aan.

Cloudflare Email Sending vereist een ingerichte verzenddomain/afzender. Op Workers Free kan uitsluitend naar geverifieerde destination addresses worden verstuurd; verzending naar overige klantadressen vereist Workers Paid volgens de actuele providerdocumentatie. Accountactivering, DNS-verificatie en facturatie worden door deze bronwijziging niet uitgevoerd.

## Afbakening en praktijkcontrole

Deze adapter richt geen mailbox in. Ontvangst op `info@cws-planning.nl`, Email Routing en antwoorden vanuit een mailprogramma blijven afzonderlijke onderdelen. Cloudflare Access-e-mailcodes worden door Access verstuurd; de adapter vervangt die route niet. Contact-, demo- en supportaanvragen blijven in D1 bewaard en krijgen de hieronder beschreven interne notificatie.

De geautomatiseerde tests gebruiken lokale SQLite/D1-fixtures en gecontroleerde providerantwoorden. Daarmee worden providercontracten, statusregistratie, toegangsgrenzen, idempotente aanmaak, heruitnodiging, tokenhash/acceptatie en de portaaltekst gecontroleerd. Voor een operationele vrijgave is daarnaast een echte geautoriseerde uitnodiging vereist: provideracceptatie, ontvangst in de inbox, juiste HTTPS-apphost, inloggen met het bedoelde adres en éénmalige acceptatie. Leg die bewijslaag afzonderlijk vast.

## Primaire bronnen

Geraadpleegd op 2 en 4 december 2026:

- [Cloudflare Email Service Workers API](https://developers.cloudflare.com/email-service/api/send-emails/workers-api/)
- [Cloudflare send bindings](https://developers.cloudflare.com/email-service/configuration/send-bindings/)
- [D1 JSON-query’s en updates](https://developers.cloudflare.com/d1/sql-api/query-json/)
- [Cloudflare Email Sending REST API](https://developers.cloudflare.com/email-service/api/send-emails/rest-api/)
- [Cloudflare API: Send an email](https://developers.cloudflare.com/api/resources/email_sending/methods/send/)
- [Cloudflare: named recipients and sender shapes](https://developers.cloudflare.com/email-service/examples/email-sending/recipients/)
- [Cloudflare Email Service pricing and recipient restrictions](https://developers.cloudflare.com/email-service/platform/pricing/)
- [Resend: Send Email](https://resend.com/docs/api-reference/emails/send-email)

## Interne contact-, demo- en supportmeldingen

Nieuwe contactaanvragen, demoaanvragen, supporttickets en klantreacties op supporttickets gaan naar `CWS_INBOX_EMAIL` (productie: `info@cws-planning.nl`). De ontvanger komt uitsluitend uit serverconfiguratie en wordt in de notificatie opgeslagen; invoervelden zoals `to` en `from` hebben hier geen invloed op. Bestaande welkom-/uitnodigingsmails blijven naar hun eigen bedoelde klant of medewerker gaan. De interne melding is in het Engels; de ingediende tekst blijft behouden. Interne notities en antwoorden van de platformbeheerder sturen geen extra interne mail.

Migratie `0017_inbox_notifications.sql` voegt uitsluitend de ontvangstdienstregistratie toe. Pas deze additieve migratie vóór de nieuwe code toe op productie en de afzonderlijke stagingdatabase en controleer kolommen en primaire sleutel. Geen runtime-DDL. De aanvraag/ticket/reactie en de nieuwe notificatie worden in één D1-batch opgeslagen. De nieuwe tabel bevat referenties en verzendmetadata; de inhoud blijft in de bestaande brontabellen.

Na commit wordt de melding via `waitUntil` aangeboden, zodat de providerwachttijd de ontvangstpagina niet ophoudt. Een atomische `pending` → `sending`-claim laat per opgeslagen gebeurtenis maximaal één providerpoging toe. Bij onderbroken verzending of statusopslag blijft de claim bestaan. Een ontbrekende provider vóór de claim laat de melding `pending`; een latere hervatting van dezelfde demoaanvraag kan die eenmaal versturen. Er is geen automatische achtergrondherhaling of ongevraagde verzending van oude aanvragen. Providerproblemen veranderen de bestaande succesvolle ontvangstresponse niet. API-acceptatie bewijst geen inboxbezorging.

De bestaande demoaanvraag hergebruikt bij herhalen hetzelfde aanvraag-ID en kan daardoor geen tweede melding veroorzaken. Contact- en supportaanmaak bewaren bij een afzonderlijk herhaald POST-verzoek nog steeds een nieuwe aanvraag/ticket, zoals voorheen; de garantie geldt per opgeslagen gebeurtenis. Preview gebruikt `none` plus een lege servicelijst en verstuurt geen interne berichten. De openbare route-allowlist blijft exact behouden; er komt geen publiek mailendpoint bij.
