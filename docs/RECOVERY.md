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
