# Uitnodigingsmail — Resend en Cloudflare Email Sending

## Gedrag

Medewerkersuitnodigingen, de eerste eigenaar bij **Bedrijf toevoegen** en **Uitnodigingslink vernieuwen** gebruiken dezelfde serveradapter in `functions/api/_mail.js`. De bestaande toegangscontrole, bedrijfsafbakening, opslag van uitsluitend de tokenhash, geldigheid van zeven dagen en eenmalige acceptatie blijven gelden. Een verzonden uitnodiging geeft nog geen bedrijfslidmaatschap.

De server bewaart per uitnodiging de uitkomst en het providerberichtkenmerk. Het portaal toont de uitkomst van de verzending; het bewaart bij hervatten van de bedrijfswizard alleen de bedrijfsgegevens en verzendstatus, nooit de persoonlijke uitnodigingstoken. Een herhaalde aanmaak met dezelfde aanvraag-ID verstuurt geen tweede mail. Expliciet vernieuwen maakt een nieuwe uitnodiging en trekt de eerdere openstaande uitnodiging in.

| Status | Betekenis |
|---|---|
| `not_configured` | Provider/afzenderconfiguratie ontbreekt of is ongeldig. Er wordt geen provider aangeroepen. |
| `sent` | De provider heeft het bericht voor de bedoelde ontvanger geaccepteerd. Dit bewijst geen ontvangst in de inbox. |
| `failed` | De provider weigert het verzoek, er is een netwerkfout of de response bevestigt geen geldige verzending. De persoonlijke link blijft beschikbaar. |

Bij een netwerkfout kan de uitkomst bij de provider onzeker zijn. De adapter herhaalt geen verzoek automatisch. Controleer de provider voordat u een uitnodiging opnieuw verstuurt. De persoonlijke link kan zo nodig afzonderlijk met de bedoelde ontvanger worden gedeeld.

## Runtimeconfiguratie

Configureer afzender en provider op de beschermde Pages-app, afzonderlijk voor preview en productie. API-credentials zijn runtime-secrets; ze horen niet in Git, weboutput of logging. De `.env.example` bevat uitsluitend lege configuratienamen.

| Variabele | Gebruik |
|---|---|
| `CWS_MAIL_PROVIDER` | Leeg of `resend` behoudt de bestaande Resend-route. `cloudflare` kiest expliciet Cloudflare Email Sending REST. Een onbekende waarde schakelt verzending niet in. |
| `CWS_MAIL_FROM` | Geverifieerde afzender, bijvoorbeeld het gewenste `info@cws-planning.nl` of `CWS Planning <info@cws-planning.nl>`. Alleen gebruiken nadat het domein en de afzender werkelijk zijn ingericht. |
| `RESEND_API_KEY` | Resend-secret wanneer Resend is gekozen. |
| `CWS_CLOUDFLARE_EMAIL_ACCOUNT_ID` | Cloudflare-account-ID van 32 hexadecimale tekens wanneer Cloudflare is gekozen. |
| `CWS_CLOUDFLARE_EMAIL_API_TOKEN` | Afzonderlijk Cloudflare API-token met de vereiste Email Sending Write-rechten op dat account. |
| `CWS_APP_URL` / `CWS_APP_ORIGIN` | De beschermde app-origin voor de uitnodigingslink, conform de gecontroleerde releaseconfiguratie. |

Een onvolledige expliciete Cloudflare-configuratie valt niet terug op Resend. Zo kan een onbedoelde provider/accountkoppeling geen uitnodigingen overnemen.

### Resend

De bestaande `POST https://api.resend.com/emails`-route blijft behouden, inclusief `Idempotency-Key` per uitnodigings-ID. Alleen een geslaagde response met een niet-leeg bericht-ID geeft `sent`.

### Cloudflare

De adapter gebruikt uitsluitend het officiële endpoint `POST https://api.cloudflare.com/client/v4/accounts/{account_id}/email/sending/send`, met Bearer-authenticatie. Een benoemde afzender krijgt de REST-vorm `{address, name}`. De Workers-binding gebruikt een andere veldnaam; die wordt hier niet toegepast.

`sent` vereist `success: true`, een niet-leeg `result.message_id` en de bedoelde ontvanger in `result.delivered` of `result.queued`. Een ontvanger in `permanent_bounces` of `suppressed_recipients` wordt niet als succesvol verzonden gemeld. Een HTTP 200 zonder bevestigde ontvanger volstaat niet.

De vaste provider-URL en gevalideerde account-ID voorkomen een vrije bestemming. Redirects worden niet gevolgd, zodat credentials en persoonlijke uitnodigingslinks niet worden doorgestuurd. De adapter neemt geen ongedocumenteerde idempotentiegarantie van de Cloudflare REST API aan.

Cloudflare Email Sending vereist een ingerichte verzenddomain/afzender. Op Workers Free kan uitsluitend naar geverifieerde destination addresses worden verstuurd; verzending naar overige klantadressen vereist Workers Paid volgens de actuele providerdocumentatie. Accountactivering, DNS-verificatie en facturatie worden door deze bronwijziging niet uitgevoerd.

## Afbakening en praktijkcontrole

Deze adapter richt geen mailbox in. Ontvangst op `info@cws-planning.nl`, Email Routing en antwoorden vanuit een mailprogramma blijven afzonderlijke onderdelen. Cloudflare Access-e-mailcodes worden door Access verstuurd; de adapter vervangt die route niet. Het bestaande contactformulier bewaart aanvragen in D1 en verstuurt met deze wijziging geen aanvullende notificaties.

De geautomatiseerde tests gebruiken lokale SQLite/D1-fixtures en gecontroleerde providerantwoorden. Daarmee worden providercontracten, statusregistratie, toegangsgrenzen, idempotente aanmaak, heruitnodiging, tokenhash/acceptatie en de portaaltekst gecontroleerd. Voor een operationele vrijgave is daarnaast een echte geautoriseerde uitnodiging vereist: provideracceptatie, ontvangst in de inbox, juiste HTTPS-apphost, inloggen met het bedoelde adres en éénmalige acceptatie. Leg die bewijslaag afzonderlijk vast.

## Primaire bronnen

Geraadpleegd op 2 december 2026:

- [Cloudflare Email Sending REST API](https://developers.cloudflare.com/email-service/api/send-emails/rest-api/)
- [Cloudflare API: Send an email](https://developers.cloudflare.com/api/resources/email_sending/methods/send/)
- [Cloudflare: named recipients and sender shapes](https://developers.cloudflare.com/email-service/examples/email-sending/recipients/)
- [Cloudflare Email Service pricing and recipient restrictions](https://developers.cloudflare.com/email-service/platform/pricing/)
- [Resend: Send Email](https://resend.com/docs/api-reference/emails/send-email)
