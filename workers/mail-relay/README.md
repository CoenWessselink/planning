# Private mail voor CWS Planning

Deze Worker is uitsluitend bereikbaar via de `CWS_MAILER`-servicebinding van de beschermde productie-app en de openbare productie-website. De website gebruikt deze uitsluitend na opslag van contact- en demoaanvragen voor de vaste interne inbox. `workers_dev` en `preview_urls` zijn uitgeschakeld; er zijn geen routes of custom domains. De native `EMAIL`-binding mag alleen versturen vanaf `noreply@cws-planning.com`. Er zijn geen accountbrede API-tokens, SMTP-wachtwoorden of publiek aanroepbare mailroutes.

`POST /send` accepteert alleen `{recipient, subject, text}`: één gewoon e-mailadres, een onderwerp van maximaal 200 tekens, platte tekst van maximaal 30.000 tekens en een begrensde requestbody. Extra velden, afzenders, HTML, headers en bijlagen worden geweigerd. Een geslaagde native `{messageId}` geeft HTTP 202 met `accepted: true` en `deliveryConfirmed: false`. Dit is provideracceptatie, geen bewijs van inboxontvangst. Onderdrukte ontvangers moeten bij de provider een fout geven; schakel stil negeren daarvan niet in.

Een timeout of ongedocumenteerde provideruitkomst geeft status `sending`. De Worker doet geen automatische retries. De aanroepende bedrijfsactie bewaakt idempotentie. Selfservice-welkomstmails gebruiken een atomische claim in de bestaande bedrijfsinstellingen; die claim wordt bij een onzekere uitkomst niet vrijgegeven. Uitnodigingen blijven aan hun eigen opgeslagen uitnodigings-ID en persoonlijke link gekoppeld. Expliciet opnieuw uitnodigen is een afzonderlijke gebruikersactie.

## Publicatie

1. Activeer Email Sending voor `cws-planning.com` en controleer `Enabled` plus `DNSConfigured` en de afzenderrestrictie. Ontvangst/mailboxen en Access-codes zijn afzonderlijk.
2. Gebruik de volledige bestaande releasegate: schone exacte commit, `npm run verify`, `build-release.mjs` en onveranderde bronfingerprint.
3. Draai `node scripts/deploy-mail-relay.mjs --environment=production --commit=<exacte-sha>`. Dit valideert de private configuratie, bouwt droog en schrijft een eenmalig pogingbewijs vóór de providerwijziging. Bij een onderbroken poging eerst de provider inspecteren; het pogingbestand niet verwijderen om blind opnieuw te proberen.
4. Controleer bij de provider de exacte Worker, sender binding, uitgeschakelde workers.dev/preview-URL's en lege routes/domains. Publiceer daarna de reguliere Pages-release. Productie krijgt `CWS_MAIL_PROVIDER=cloudflare-worker` plus de servicebinding; preview krijgt `none` en een expliciet lege servicelijst. De productie-website krijgt dezelfde private binding voor interne aanvraagmeldingen. De demo en alle previews krijgen geen mailbinding.

De automatische controles gebruiken uitsluitend geïsoleerde providerfixtures; deployment verstuurt geen mail. Een echte, expliciet geautoriseerde praktijktest blijft afzonderlijk bewijs voor provideracceptatie, inboxontvangst en de beschermde loginbestemming.

## Primaire bronnen

Geraadpleegd op 4 december 2026:

- [Email Service Workers API](https://developers.cloudflare.com/email-service/api/send-emails/workers-api/)
- [Email send bindings en afzenderrestricties](https://developers.cloudflare.com/email-service/configuration/send-bindings/)
- [Pages service bindings](https://developers.cloudflare.com/pages/functions/bindings/#service-bindings)
- [Workers.dev uitschakelen](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/#disabling-workersdev)
- [Preview-URL's uitschakelen](https://developers.cloudflare.com/workers/versions-and-deployments/version-urls/#from-wrangler-config)
- [D1 JSON-query's en updates](https://developers.cloudflare.com/d1/sql-api/query-json/)
