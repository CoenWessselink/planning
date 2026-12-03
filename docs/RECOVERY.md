# Herstelprocedure

## 1. Eerst classificeren

Bepaal of het probleem één van deze categorieën is:

- **clientconflict:** een gebruiker heeft een verouderde basisversie en krijgt HTTP 409;
- **tijdelijke bereikbaarheid:** D1 of Access is tijdelijk niet bereikbaar;
- **ongeldige actieve state:** API of clientvalidatie wijst de state af;
- **corrupte chunkset:** checksum of chunkmanifest klopt niet;
- **ongewenste gebruikersactie:** import, demo-reset of leegmaakactie moet worden teruggedraaid;
- **schemafout:** migraties ontbreken of zijn niet volledig toegepast.

Stop bij vermoedelijke datacorruptie eerst nieuwe writes.

## 2. Normaal versieconflict

1. Houd het scherm open. De conflictmelding betekent dat de wijziging nog niet door D1 is bevestigd.
2. Kies **Mijn wijziging opnieuw proberen**. De browser bewaart eerst een aparte lokale herstelkopie, haalt de actuele serverstate op en vergelijkt die met de bevestigde basis en uw huidige wijzigingen.
3. Wijzigingen die niet overlappen worden samengevoegd en opnieuw via de normale versiecontrole opgeslagen. Projecturen worden per project en afdeling vergeleken; afgeleide totalen en Gantt-capaciteit worden opnieuw berekend.
4. Zijn dezelfde gegevens verschillend gewijzigd, dan blijft opslaan geblokkeerd. Open **Verschillen bekijken** voor de oorspronkelijke waarde, uw waarde en de serverwaarde. Verwijderen tegenover wijzigen en onduidelijke lijsten worden eveneens geblokkeerd.
5. Gebruik desgewenst **Lokale wijzigingen downloaden** voor een JSON-bestand. **Serverversie laden** bewaart altijd eerst een afzonderlijke herstelkopie in de browser, ook als alleen uren/status zijn gewijzigd. Lukt het schrijven en teruglezen van die kopie niet, dan wordt niet herladen.
6. Importeer, herstel of wis niet automatisch opnieuw na een versieconflict. Beoordeel zo'n actie eerst opnieuw vanaf de actuele serverversie.

De afzonderlijke herstelkopie gebruikt `tenant:default:cws.conflict-recovery.v1:` met een unieke suffix. Zij bevat de lokale state, de basisversie, de bekende serverversie en het tijdstip. Als de kopie niet naast de gewone snapshots in localStorage past, wordt zij opgeslagen en teruggelezen in IndexedDB (`cws-conflict-recovery-v1`, store `snapshots`, record `{key, raw}`). `storageStatus.conflictBackupStore` vermeldt welke opslag is gebruikt. Gewone boot- en snapshotwrites overschrijven die sleutel niet. Tijdens de asynchrone opslag ingevoerde wijzigingen worden opnieuw meegenomen voordat herladen of samenvoegen is toegestaan. Als beide opslagmethoden falen, blijft het scherm open. Een gedownloade lokale state is een herstelbron; importeer niet blind de volledige oude state over nieuw werk van collega's.

Een andere HTTP 409, zoals `DESTRUCTIVE_CONFIRM_REQUIRED`, is geen versieconflict en start geen samenvoeging. De oorspronkelijke servermelding blijft zichtbaar.

Forceer geen versienummer en wijzig D1-tabellen niet handmatig. De 409 voorkomt juist stil gegevensverlies.

## 3. Tijdelijke storing

De browser bewaart een lokale herstelkopie en markeert wijzigingen als niet gesynchroniseerd. Herstel eerst Access/D1 en gebruik daarna de ingebouwde retry of herlaad de actuele serverstate.

Upload lokale browserdata nooit automatisch naar een lege of afwijkende productieomgeving. Controleer tenant, project, D1-id en versie vóór een expliciete restore.

## 4. Corrupte chunks

De server controleert chunkcount en SHA-256-checksum. Wanneer de actieve commit corrupt is, probeert de readroute de laatste geldige recente commit te lezen zonder de database tijdens de GET te wijzigen.

Daarna:

1. controleer welke versie is teruggelezen;
2. maak een beheerd D1-herstelpunt;
3. controleer de laatste geldige commit en auditregels;
4. schrijf uitsluitend via de normale state-API een expliciet bevestigde herstelstate;
5. controleer checksum, projectaantal en Gantt-regels na reload.

Verwijder geen losse chunks zolang de bijbehorende commits nog nodig kunnen zijn voor herstel.

## 5. Herstel na import of reset

De client maakt vóór grote beheeracties een lokale recovery snapshot. Daarnaast horen productiewijzigingen vooraf te worden afgedekt met een beheerd D1-herstelpunt of gecontroleerde export.

Herstelvolgorde:

1. bepaal het exacte tijdstip en de actor via `audit_log`;
2. exporteer de huidige afwijkende toestand voor onderzoek;
3. selecteer de laatste bekende goede snapshot of D1-versie;
4. gebruik de admin-import/restoreflow met expliciete bevestiging;
5. controleer projectaantal, projecturen, Gantt-rijen, capaciteit en revisies;
6. laat een tweede beheerder de herstelde planning beoordelen.

## 6. Schemaherstel

Bij `D1_MIGRATION_REQUIRED`:

```bash
npm run db:migrate:remote
```

Voer dit pas uit nadat de database-id en omgeving zijn gecontroleerd en een herstelpunt is gemaakt. Gewone API-requests mogen geen tabellen maken, hernoemen of verwijderen.

## 7. Acceptatie na herstel

- `/api/health`: `schemaOk: true`;
- shell: `mode = api`, `stateSource = remote-d1`;
- stateversie is niet lager dan de gekozen herstelversie;
- project `order` en `byId` zijn consistent;
- geen verweesde Gantt-projecten of voorgangers;
- geen uren op niet-werkbare dagen;
- revisies en auditregels zijn leesbaar;
- testsave en reload slagen;
- gelijktijdige stale save resulteert in HTTP 409;
- viewer kan niet schrijven;
- laatste actieve admin blijft beschermd.

## 8. Volledige SQL-back-up afzonderlijk terugzetten en toetsen

De herstelknop in de app zet planninggegevens terug naar een bewaarde versie. Een complete databaseback-up omvat daarnaast gebruikers, bedrijfsrechten, documenten, facturatiegegevens, revisies en de auditgeschiedenis. Bewaar ook de exacte broncommit en de configuratie van app, website en demo. De demo heeft een eigen database.

`scripts/verify-backup-restore.mjs` zet een SQL-export uitsluitend terug in een **nieuwe lokale map**. Het script maakt geen netwerkverbinding en schrijft nooit naar productie. Het weigert een reeds bestaande uitvoermap. Het originele SQL-bestand wordt voor en na de proef met SHA-256 vergeleken.

```powershell
node --max-old-space-size=4096 scripts/verify-backup-restore.mjs `
  --sql "C:/CWS_Backups/Planning/backup/production.sql" `
  --manifest "C:/CWS_Backups/Planning/backup/production-manifest.json" `
  --source "C:/CWS-Releases/definitieve-bron" `
  --out "C:/CWS_Backups/Planning/backup/nieuwe-herstelcontrole"
```

Gebruik Node 22.13 of hoger met `node:sqlite`. De bronmap bevat de complete, beoordeelde release inclusief `tests/release/helpers`. `--manifest` is optioneel: zonder dat bestand wordt de interne consistentie van de export getoetst, maar niet de gelijkheid met de bron op het moment van export. Het manifest bevat de bron-database-ID, het schema, de AUTOINCREMENT-tellers en voor **iedere** applicatietabel de kolommen, het aantal rijen en een SHA-256 over de geordende waarden; alleen aantallen vergelijken is onvoldoende. Neem een consistente bronopname en export, en verklaar eventuele tussentijdse wijzigingen expliciet.

De proef omvat:

- SQL-import, SQLite-integriteit en foreign keys;
- alle tabelinhouden en het volledige schema tegenover het manifest;
- actieve en bewaarde planningversies inclusief chunks, bytes en checksums;
- leesbaarheid van alle opgeslagen revisies en de bytes/checksums van D1-documenten;
- de echte herstel-API op een afzonderlijke kopie: verschillen opvragen, verplichte actuele export, exacte bevestiging, terugzetten en weigeren van een herhaalde/verouderde aanvraag;
- behoud van gebruikers, bestanden, abonnementen en overige tabellen bij planningherstel;
- herkenning van een opzettelijk beschadigde actieve chunk en teruglezen van de vorige geldige versie, zonder schrijfactie tijdens het lezen.

`verification.json` bevat resultaten en grenzen. `restored.sqlite` is de onveranderde herstelbasis; de herstel- en beschadigingsproeven gebruiken eigen kopieën. Staat `cws_files` leeg, dan is er geen productie-documentpayload getest. Voor R2-documenten zijn ook de afzonderlijke objecten nodig: een SQL-export bevat daarvan alleen de verwijzingen. Het script meldt die ontbrekende bewijslaag expliciet.

Een lokale SQL-herstelproef bewijst geen volledige herbouw van Cloudflare. Voer voor die bewijslaag daarnaast een import uit naar een nieuw, losstaand D1-testdatabase-ID, vergelijk het schema en alle tabelhashes, en controleer de app met de definitieve broncommit op een kopie. Verbind de tijdelijke testdatabase nooit aan de productie-app. Bewaar de export en het testbewijs voordat de tijdelijke database wordt verwijderd.

Geheime Cloudflare-variabelen zijn via de configuratie-API niet terug te lezen. Een overzicht met hun namen vervangt geen herstelbare geheime waarden. Rapporteer volledig infrastructuurherstel daarom afzonderlijk van geslaagd gegevensherstel; verifieer de beschikbaarheid van de oorspronkelijke geheimen of een gecontroleerde heruitgifteroute voor een nieuwe omgeving. Dit geldt ook voor de identiteitproviderconfiguratie en externe e-mail- en betaalverbindingen.

### Grote bestaande waarden terugzetten naar een nieuwe D1-testdatabase

Een export kan technisch geldig zijn en lokaal goed terugzetten, terwijl `wrangler d1 execute --file` faalt met `statement too long: SQLITE_TOOBIG`. D1 begrenst de SQL-tekst per statement op 100.000 bytes. Een grote tekstwaarde kan dat overschrijden wanneer zij als SQL-literal in de export staat. Gebruik dan de parameterroute: de SQL blijft kort en de oorspronkelijke waarden worden afzonderlijk gebonden. De limieten voor waarde- en rijgrootte blijven gelden. Zie [D1-limieten](https://developers.cloudflare.com/d1/platform/limits/) en [D1-query-API](https://developers.cloudflare.com/api/resources/d1/subresources/database/methods/query/).

`scripts/restore-d1-backup.mjs` is uitsluitend voor een nieuw, leeg hersteldoel met een naam die begint met `cws-backup-drill-`. Het script weigert de bron-ID uit het manifest, de bekende productie-ID's, een afwijkende naam/ID uit de Cloudflare-metadata en ieder doel dat al applicatieobjecten bevat. De bron is de reeds gecontroleerde SQLite-kopie; het volledige bronmanifest moet overeenkomen voordat een cloudwrite wordt uitgevoerd.

Maak eerst een aparte D1-database zonder appbinding. Configureer `CWS_RESTORE_API_TOKEN` alleen in het onderhoudsproces; print of archiveer de waarde niet. Voer vervolgens uit met de werkelijk aangemaakte account- en database-ID:

```powershell
node --max-old-space-size=4096 scripts/restore-d1-backup.mjs `
  --backup "C:/CWS_Backups/Planning/backup/herstelcontrole/restored.sqlite" `
  --manifest "C:/CWS_Backups/Planning/backup/production-manifest.json" `
  --account "ACCOUNT_ID" `
  --target-id "NIEUWE_TESTDATABASE_UUID" `
  --target-name "cws-backup-drill-PROEFNAAM" `
  --out "C:/CWS_Backups/Planning/backup/nieuwe-cloudcontrole"
```

De tabelstructuur wordt in de volgorde van foreign keys opgebouwd. Rijen gaan in begrensde batches met gebonden parameters; indexes en triggers worden daarna hersteld zodat historische imports geen extra audit- of quotamutaties veroorzaken. Ook de AUTOINCREMENT-tellers blijven behouden. De eindcontrole leest **alle** tabellen terug, vergelijkt rijaantallen en SHA-256, vergelijkt het schema en de tellers, voert de door D1 ondersteunde `PRAGMA quick_check` en `foreign_key_check` uit en controleert dat de lokale bronkopie niet gewijzigd is.

Bij een fout stopt het script. Het doet geen automatische retry van een mogelijk al uitgevoerde schrijfactie en wist geen gedeeltelijk doel. Onderzoek het foutbewijs en gebruik voor een nieuwe poging een nieuw leeg doel. Verwijder alleen de expliciet voor de proef aangemaakte testdatabase nadat het bewijs is veiliggesteld. Er wordt nooit automatisch een app omgebonden of een productieomgeving teruggezet.

Met `--verify-only` voert de cloudtool uitsluitend de lees- en vergelijkingsstappen uit op hetzelfde geïsoleerde doel. Gebruik dit als het laden al voltooid is en alleen de eindcontrole onderbroken werd; de optie hervat of herhaalt geen writes. De overige doel- en broncontroles blijven actief.
