# Controle bij vrijgave van dagwerk

Een bedrijfsplanner of beheerder kan per kritieke voorwaarde een bron vastleggen. De planner bevestigt zelf de voorwaarde en kiest zelf voor vrijgave. De controle maakt geen reservering, voorraadmutatie, inspectie, uitnodiging of toegangsrecht aan.

## Instellingen

- Gebruik voor CWS Materiaal de bestaande ondertekende koppeling met `CWS_PLANNING_LINK_SECRET`, de bestaande Material-service of de ingestelde `CWS_MATERIAL_ORIGIN`. Beide bedrijven moeten gekoppeld zijn. Koppel ook het project en het middel. De planner heeft in beide apps een actief account nodig.
- Vul voor WeldInspectPro in beide diensten `CWS_PLANNING_INSPECTION_PROJECTS` in. Gebruik een JSON-lijst met één record per gekoppeld Planning-project. Gebruik voor de twee Weld-identificaties canonieke UUID's met kleine letters. Onderstaand voorbeeld is fictief.
- Gebruik voor beide diensten dezelfde afzonderlijke, willekeurig gegenereerde `CWS_PLANNING_INSPECTION_TOKEN` van 32 tot 512 zichtbare ASCII-tekens zonder spaties. Gebruik hiervoor de geheime instellingen van beide diensten. Houd deze waarde gescheiden van andere koppelsleutels.
- Stel in Planning `CWS_PLATFORM_WELD_ORIGIN` in op de HTTPS-oorsprong van de Weld-API, zonder pad of parameters. De browser ontvangt geen sleutel en kan geen bestemmingsadres kiezen.
- De Weld-API vraagt een actief lidmaatschap van dezelfde gebruiker, een geldig bedrijfsabonnement of geldige proefperiode, een reguliere bedrijfsomgeving en een bijpassende projectkoppeling. Een vermelding in een bedrijvenregister verleent geen toegang.

```json
[
  {
    "planningCompanyId": "voorbeeld",
    "planningProjectId": "P1",
    "weldCompanyId": "10000000-0000-4000-8000-000000000001",
    "weldProjectId": "20000000-0000-4000-8000-000000000002"
  }
]
```

Zonder gekoppeld Weld-project blijven bestaande, handmatige lascontroles mogelijk. Een al vastgelegde inspectierevisie vereist wel altijd verificatie. Ontbrekende verbindingen, ongeldige koppelingen en verouderde revisies blokkeren dan vrijgave.

## Verloop

1. Vraag een voorcontrole aan via `POST /api/planning/readiness` met de verwachte bedrijfscontext en `projectId`, `ganttTaskId`, `date`, `startTime`, `endTime` en één `requirement`. De uitkomst `manual` betekent dat er geen automatische bronbevestiging beschikbaar is.
2. Bij een materiaal-, machine- of gereedschapsvoorwaarde verwijst `materialReservation` naar `linkId`, `planningResourceId`, `id` van de reservering en de gekozen positieve `version`. Geef aantal en eenheid op. De ondertekende actie `readiness` vergelijkt bedrijf, project, middel, eventuele brontaak, versie, periode in Amsterdamse tijd, hoeveelheid, eenheid en blokkades. Een positieve uitkomst geldt alleen voor de gecontroleerde reservering. CWS Materiaal kent de algemene werkplek-, tekening- en transportvoorwaarden niet.
3. Bij een `weld-inspection` bevat `url` de canonieke project- en laslink. Planning vraagt de actuele beoordeling via `POST /api/v1/planning/inspection-readiness`. Alleen een conforme inspectie zonder open bevindingen of herbeoordeling levert een geldige revisie op. Leg de ontvangen `revision` vast als `weldRevision`. De reactie bevat geen rapport, namen van inspecteurs of opmerkingen.
4. De planner kiest `status: ready` per kritieke voorwaarde en `releaseStatus: released` op het werkpakket. Bij vrijgave en wijzigingen van vrijgegeven, begonnen of afgerond werk controleert de server gekoppelde kritieke voorwaarden opnieuw. Ook een scenariovoorbeeld, de bevestiging daarvan en het terugzetten van een gewijzigde vrijgave lopen langs de controle. Terugzetten naar concept maakt het mogelijk een bron te verwijderen. Eén reservering kan één vrijgave dekken.
5. Bij een afwijking bewaart Planning de vorige versie. Na een geslaagde vrijgave worden het controlespoor `planning_release_checked` en de planningsversie samen opgeslagen. De server accepteert alleen antwoorden van maximaal 60 seconden oud en hoogstens 5 seconden in de toekomst.

Dit is een momentcontrole bij een wijziging. Een latere intrekking bij de bron herschrijft eerdere vrijgaven niet automatisch. De drie systemen hebben afzonderlijke databases. Een wijziging na de laatste broncontrole kan daarom pas bij een volgende controle zichtbaar worden.

## Lokale controle

Voer deze opdrachten uit in de Planning-bronmap met testdata.

```sh
node --test tests/release/integration/release-evidence.test.mjs
node tests/release/cross-product/release-evidence.mjs ../CWS-Material
node tests/release/cross-product/release-evidence.mjs ../CWS-Material --with-weld
```

De tweede opdracht gebruikt de echte handlers met twee tijdelijke databases. De derde vereist daarnaast een lokale FastAPI-testomgeving met een afzonderlijk gegenereerde testsleutel, een testkoppeling van `internal` en `P1`, en het testlid `admin@example.test`. Gebruik `CWS_TEST_WELD_PORT` voor de loopbackpoort en `CWS_TEST_WELD_ID` en `CWS_TEST_WELD_BLOCKED_ID` voor respectievelijk een conforme en een geblokkeerde testlas in hetzelfde project. Geef de koppeling en testsleutel ook aan het Node-proces door via de twee eerder genoemde inspectie-instellingen. Het script stuurt deze controles uitsluitend naar de lokale testserver. Gebruik nooit productiewaarden.
