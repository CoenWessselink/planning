# CWS Planning • Iconen R05

De wijziging is gebaseerd op main 77f4c17. De applicatie en demo draaiden bij aanvang op 8ff2a5b. De herstelpunten backup/r05-main-20261216 en backup/r05-live-20261216 staan in Git. Beide versies zijn uit een lokale Git-bundel teruggelezen en vergeleken op basis van hun volledige bronboom. De back-up omvat de code en de versiegeschiedenis. Er zijn geen klantgegevens gekopieerd, configuratiewaarden gewijzigd of databasemigraties toegevoegd.

De gedeelde pictogrammen in js/core/icons-r03.js gebruiken lokaal opgenomen Lucide-lijniconen met de licentie bij de bron. Hoofdmenu, Projecten, Gantt, Capaciteit, Planbord, urenvenster en Instellingen delen de bediening. De projectgeschiedenis blijft afzonderlijk bereikbaar naast de appgeschiedenis. Revisies heeft een directe knop en een menu voor aanvullende acties. Via Meer zijn op telefoons de secundaire planbordacties bereikbaar. Bij tabellen blijven de bestaande actieknoppen, tekstlabels en toetsenbordbediening behouden.

## Controle en uitrol

Voer de Playwright-tests in tests/release/e2e uit met de lokale testserver. De controles in icons-r05.spec.mjs behandelen de zichtbaarheid van acties, revisies, uren, de navigatie en de vier mobiele tijdschalen. De test voor stamtabellen volgt op mobiel de route via Meer. Bouw app en demo met npm run build en npm run build:demo. Gebruik de bestaande afzonderlijke Cloudflare-projecten en instellingen voor de app en de demo. De publieke marketingsite heeft geen wijzigingen nodig.

Bij terugdraaien van alleen deze wijziging de R05-commit terugdraaien bovenop de actuele branch en de twee app-builds opnieuw verifiëren. Voor een directe rollback zijn de eerdere Cloudflare-deployments 7f073617 (app) en bf72dcfe (demo) beschikbaar zolang die door Cloudflare worden bewaard. Controleer eerst of er intussen andere releases zijn gepubliceerd.
