# Welkomstmail en uitnodigingen — private Cloudflare-binding

## Welkom bij selfserviceaanmelding

Een nieuwe bedrijfsomgeving die de ingelogde gebruiker zelf aanmaakt, krijgt één welkomstmail aan het door Access geverifieerde accountadres. Het vrije contactadres wordt hiervoor nooit gebruikt. De mail volgt de gekozen taal NL, EN of DE en bevestigt uitsluitend dat de bedrijfsomgeving is aangemaakt en de eigenaar als beheerder is gekoppeld. De klant krijgt de volgende stap naar het beschermde portaal om een abonnement en factuurgegevens te controleren. Het bericht is uitdrukkelijk geen betalingsbevestiging. Betaalwebhooks versturen deze mail niet en krijgen geen gewijzigde rechtenlogica.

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

## Runtimeconfiguratie

De productie-release kiest `cloudflare-worker` en bindt uitsluitend de beschermde Pages-app aan `cws-planning-mail`. De private Worker bindt native `EMAIL` met alleen `noreply@cws-planning.com` als toegestane afzender. Preview kiest `none` met een expliciet lege servicelijst; website en demo hebben geen mailbinding. Deze route heeft geen accountbrede API-token of SMTP-wachtwoord nodig. De eerdere Resend- en Cloudflare REST-adapters blijven beschikbaar voor bestaande afzonderlijk geconfigureerde omgevingen.

| Variabele | Gebruik |
|---|---|
| `CWS_MAIL_PROVIDER` | `cloudflare-worker` kiest de private native servicebinding; `none` schakelt verzending uit. Leeg of `resend` behoudt Resend; `cloudflare` kiest de bestaande REST-adapter. Een onbekende waarde schakelt niets in. |
| `CWS_MAILER` | Private servicebinding naar `cws-planning-mail`, uitsluitend op de productie-app. Geen publieke URL of secret. |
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

Deze adapter richt geen mailbox in. Ontvangst op `info@cws-planning.nl`, Email Routing en antwoorden vanuit een mailprogramma blijven afzonderlijke onderdelen. Cloudflare Access-e-mailcodes worden door Access verstuurd; de adapter vervangt die route niet. Het bestaande contactformulier bewaart aanvragen in D1 en verstuurt met deze wijziging geen aanvullende notificaties.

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
