# Gedeelde materiaalplanning

`/materiaalplanning/` opent vanuit de knop **CWS Materiaal** in Afdelingsplanning. De pagina gebruikt `GET/POST /api/material-planning`; die route leest en wijzigt de canonical reserveringen in CWS Materiaal. Planning bewaart alleen de verbindings- en mappingmetadata. Voorraad, uitgifte, retour, partijcontrole en de reserveringsversie blijven van Materiaal.

## Activering

Een beheerder met hetzelfde actieve e-mailadres in beide bedrijfsomgevingen maakt in Materiaal onder **Integraties** een eenmalige code. De code is 15 minuten geldig. In Planning voert die de code in en koppelt vervolgens de juiste bestaande projecten en middelen. Er zijn geen automatische klant-, project- of middeltoewijzingen. Gebruikers hebben een actief account en passende rechten in beide programma’s nodig.

Gekoppelde middelen krijgen geen onafhankelijke lokale resourceboekingen meer. De bestaande `PUT /api/state`-route bewaakt deze grens atomisch. Een middel met toekomstige lokale boekingen kan pas gekoppeld worden nadat die inzet bewust is overgezet. Een onzekere netwerkuitslag bij het koppelen houdt de lokale blokkade in stand totdat de koppeling opnieuw is gecontroleerd.

## Configuratie

De **app** is Pages-project `planning`, host `https://planning-cop.pages.dev`. `cws-planning` is de aparte publieke website. Zet uitsluitend op de app en CWS Materiaal dezelfde nieuwe dedicated runtime-secret `CWS_PLANNING_LINK_SECRET` van minimaal 32 tekens. Bewaar geen waarde in broncode, browseropslag of database.

`CWS_MATERIAL_ORIGIN = "https://www.cws-material.nl"` staat expliciet onder de default en production vars van `wrangler.toml`. De releasevalidator controleert deze instelling. De website en demo krijgen deze koppelconfiguratie niet. De preview van de app op `r05-staging.planning-cop.pages.dev` gebruikt uitsluitend `https://upgrade-910-integration-r01.cws-materiaal.pages.dev`. Een ontbrekend of afwijkend Material-adres in deze omgeving blokkeert de koppeling. Beide testsites hebben een eigen gedeelde testwaarde voor `CWS_PLANNING_LINK_SECRET` nodig. Gebruik hiervoor nooit de productiewaarde. De beheerder moet zich ook bij Material kunnen aanmelden om de koppelcode te genereren. De bestaande private mailbindingen en inboxinstellingen zijn behouden.

Pas Planning-migratie `0018_material_planning_link.sql` toe na de bestaande migraties; `0017_inbox_notifications.sql` blijft behouden. De Material release moet ook zijn planner- en koppelmigraties en `POST /api/planning-link/remote` bevatten. Een ingestelde key alleen koppelt geen bedrijven.

## Verificatie

```bash
node --test tests/release/integration/material-planning-link.test.mjs tests/release/integration/dayplanning-state.test.mjs
node --test tests/release/integration/inbox-notifications.test.mjs tests/release/unit/private-mail-worker.test.mjs tests/release/unit/release-pipeline-r05.test.mjs
npm run lint:syntax
npm run build
```

De Material-bron bevat daarnaast `audit/planning-link-chain.mjs` en `audit/planning-link-browser.py`. Beide nemen deze Planning-bronmap als argument en gebruiken echte API-handlers op geïsoleerde lokale bedrijven. De ketentest controleert onder meer stabiele reserverings-ID’s, versieconflicten, voorraad, idempotentie, bevestiging en intrekking. De browsercheck doorloopt ook de formulierinvoer en desktop/mobiele weergave in Nederlands, Engels en Duits.

Koppel het definitieve releasebewijs aan de commitidentiteiten van beide repositories. Een lokale test is geen bewezen live klantkoppeling. Het volledige contract staat in de Material-bron onder `docs/PLANNING_LINK.md`.
