# Praktijkcontrole op een lokale back-upkopie

`scripts/review-production-copy.mjs` controleert alle negentien modules met een afzonderlijke kopie van een bestaande SQLite-back-up. Het script gebruikt uitsluitend een lokale server op `127.0.0.1`. Het voert geen productie-API-aanvragen uit.

## Vereisten en uitvoeren op Windows

- Een definitieve bronmap met geïnstalleerde Playwright-dependencies en een **bestaande actuele `dist`**. Het script bouwt niets en vergelijkt de gebruikte statische bestanden met de bron. Een ontbrekende of verouderde build stopt de controle.
- Node met `node:sqlite` en `StatementSync.iterate` — gebruik de Node-versie van de releasecontrole, minimaal Node 22.13.
- Een consistente, gesloten SQLite-back-up met bestaande `d1_migrations` of `_cws_migrations`. Een niet-lege WAL-/journal-sidecar wordt geweigerd.
- Het volledige pad naar een geïnstalleerde Chrome- of Chromium-binary. Het script downloadt geen browser en gebruikt een nieuw tijdelijk browserprofiel.

Voorbeeld in PowerShell; pas de bronmap en het Chrome-pad aan de daadwerkelijke locaties aan:

```powershell
node C:/CWS-Releases/R06/source/scripts/review-production-copy.mjs `
  --source C:/CWS-Releases/R06/source `
  --backup C:/CWS-Releases/R06/backups/restore-check-r06.sqlite `
  --chrome "C:/Program Files/Google/Chrome/Application/chrome.exe" `
  --out C:/CWS-Releases/R06/review-production-copy `
  --screenshots
```

De uitvoermap moet nieuw zijn. Zonder `--out` wordt een unieke map onder `source/tmp/production-copy-review/` gebruikt. Zonder `--screenshots` worden geen afbeeldingen geschreven. `--port` is optioneel; standaard kiest het script een vrije loopbackpoort. `--timeout-ms` begrenst iedere modulecontrole en staat standaard op 90 seconden. Start dit pas na andere builds/serverproeven in dezelfde bronmap.

## Bescherming en uitkomst

Het doel is altijd een nieuw `review-production-*.sqlite`-profiel onder `.local-d1`. De kopie wordt exclusief aangemaakt; bestaande bestanden worden niet overschreven of gereset. De oorspronkelijke back-up wordt alleen gelezen en vóór/na met SHA-256 vergeleken. Toegepaste migraties worden uit de Cloudflare-migratiehistorie overgenomen voordat de lokale server nieuwe migraties uitvoert. Onbekende migraties, gaten in de historie of ontbrekende historie stoppen de controle.

De bestaande lokale beheeridentiteit wordt via de lokale bypass-header gebruikt. Het account moet al actief aanwezig zijn; het script maakt geen gebruiker aan en verandert geen rol. Alle externe browseraanvragen worden geblokkeerd. Ook alle browsermethoden behalve GET, HEAD en OPTIONS worden vóór verzending geblokkeerd en geteld. Er wordt uitsluitend naar modulepagina's genavigeerd; geen bewerk-, herstel-, reset- of verzendknop wordt bediend.

`review.json` bevat laadtijden, de gebruikte actieve stateversie, aantallen projecten, console-/paginafouten, geweigerde mutatiepogingen en fingerprints van state, chunks, commits, revisies, gebruikers en andere beschermde tabellen. De vergelijkingen onderscheiden migratiebehoud, exacte gelijkheid na browsergebruik en inhoudelijke gelijkheid zonder het veld `last_seen_at`.

**`GET /api/identity` kan op de lokale kopie `last_seen_at` bijwerken.** Dit wordt transparant gerapporteerd als `activityTimestampOnly`; het script wist of normaliseert dat veld niet om een vergelijking te laten slagen. Elke wijziging aan overige beschermde gegevens geeft een mislukte controle. Een afwijkende geladen stateversie of terugval naar een andere gegevensbron wordt eveneens gemeld.

Het rapport en de console bevatten geen klantnamen, planningsrecords, querywaarden of ruwe foutmeldingen. Consolefouten worden geteld met hooguit een statisch bronpad en regelnummers. Eventuele screenshots bevatten wel de gekopieerde bedrijfsgegevens: ze blijven uitsluitend in de gekozen lokale uitvoermap en worden nergens geüpload. Serverstop verloopt via IPC naar de bestaande shutdownhandler; een noodzakelijke geforceerde stop wordt als afwijking vastgelegd.

Dit is een laad- en leescontrole op productieschaal. Het bewijst geen bewerkingen, afdrukkwaliteit, echte Cloudflare-identiteitsproviders, externe R2-bestanden, e-mailaflevering of betalingen. De back-upkopie en het rapport blijven na afloop beschikbaar voor lokale inspectie. Het script bevat geen opruimactie die gegevens verwijdert.

## Status bij oplevering

Het script is syntactisch gecontroleerd. De praktijkrun op de Windows-back-up moet na de definitieve commit worden uitgevoerd; zonder die run is er nog geen bewijs voor de laadtijden of modulewerking met deze productiekopie.
