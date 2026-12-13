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
2. Bij een materiaal-, machine- of gereedschapsvoorwaarde verwijst `materialReservation` naar `linkId`, `planningResourceId`, `id` van de reservering en de gekozen positieve `version`. Geef aantal en eenheid op. De ondertekende actie `readiness` vergelijkt bedrijf, project, middel, eventuele brontaak, versie, periode in Amsterdamse tijd, hoeveelheid, eenheid en blokkades. De afspraak over de uitvoeringscontrole staat hieronder.
3. Bij een `weld-inspection` bevat `url` de canonieke project- en laslink. Planning vraagt de actuele beoordeling via `POST /api/v1/planning/inspection-readiness`. Alleen een conforme inspectie zonder open bevindingen of herbeoordeling levert een geldige revisie op. Leg de ontvangen `revision` vast als `weldRevision`. De reactie bevat geen rapport, namen van inspecteurs of opmerkingen.
4. De planner kiest `status: ready` per kritieke voorwaarde en `releaseStatus: released` op het werkpakket. Bij vrijgave en wijzigingen van vrijgegeven, begonnen of afgerond werk controleert de server gekoppelde kritieke voorwaarden opnieuw. Ook een scenariovoorbeeld, de bevestiging daarvan en het terugzetten van een gewijzigde vrijgave lopen langs de controle. Terugzetten naar concept maakt het mogelijk een bron te verwijderen. Eén reservering kan één vrijgave dekken.
5. Bij een afwijking bewaart Planning de vorige versie. Na een geslaagde vrijgave worden het controlespoor `planning_release_checked` en de planningsversie samen opgeslagen. De server accepteert alleen antwoorden van maximaal 60 seconden oud en hoogstens 5 seconden in de toekomst.

Dit is een momentcontrole bij een wijziging. Een latere intrekking bij de bron herschrijft eerdere vrijgaven niet automatisch. De drie systemen hebben afzonderlijke databases. Een wijziging na de laatste broncontrole kan daarom pas bij een volgende controle zichtbaar worden.

## Reservering en uitvoeringscontrole

Kies bij een nieuwe of bestaande reservering in **Materiaalplanning** eerst het project en daarna eventueel de **Bronactiviteit in Planning**. Alleen planners en beheerders met Gantt-toegang zien de projecttaken. Een projectwissel wist de keuze. Bij opslaan controleert de server of de gekozen taak nog bij dat project hoort. Fasen, samenvattingen en mijlpalen zijn uitgesloten.

CWS Materiaal onderscheidt de beschikbaarheid van een middel (`resourceStatus`) en de uitvoerbaarheid van een activiteit (`executionStatus`). Het oude veld `status` blijft bij een positieve middelcontrole `incomplete`. Dat veld bewijst op zichzelf geen goedkeuring van de uitvoering.

- Bij een gekoppelde brontaak (`sourceTaskId`) vereist Planning een actuele, volledige beoordeling `ready`. Een ontbrekende of onvolledige beoordeling verhindert vrijgave en start. Beoordeel in CWS Materiaal personeel, tekeningen, werkplek en transport.
- Voor een losse reservering zonder brontaak blijft bevestiging van alleen het middel mogelijk. Als de beoordeling ontbreekt of optionele controles nog openstaan, toont Planning `resource-only` met een verzoek de uitvoering handmatig te controleren.
- Een blokkade, een ontbrekende verplichte controle, een geweigerde controle of een ongeldige bevestiging verhindert ook bij een losse reservering de goedkeuring van een kritieke voorwaarde. Planning toont de bron en een vaste toelichting. Interne bewijsstukken en namen van beoordelaars blijven in CWS Materiaal.
- Bij een verplaatsing van conceptwerk toont het voorbeeld waarschuwingen voor het nieuwe tijdvak. De planner kan een concept verplaatsen en daarna de reservering in CWS Materiaal aanpassen. Bij vrijgegeven werk toetst Planning zowel het voorbeeld als de bevestiging. Een verplaatsing in Planning wijzigt geen reservering in CWS Materiaal.

## Lokale controle

Voer deze opdrachten uit in de Planning-bronmap met testdata.

```sh
node --test tests/release/integration/release-evidence.test.mjs
node tests/release/cross-product/release-evidence.mjs ../CWS-Material
node tests/release/cross-product/release-evidence.mjs ../CWS-Material --with-weld
node tests/release/cross-product/release-evidence.mjs ../CWS-Material --standalone
```

De tweede opdracht gebruikt de echte handlers met twee tijdelijke databases. De proef controleert onder meer een verplichte tekening en de intrekking van de goedkeuring voor de start, zonder wijziging van de reserveringsversie. De vierde opdracht controleert een losse reservering zonder brontaak. De derde vereist daarnaast een lokale FastAPI-testomgeving met een afzonderlijk gegenereerde testsleutel, een testkoppeling van `internal` en `P1`, en het testlid `admin@example.test`. Gebruik `CWS_TEST_WELD_PORT` voor de loopbackpoort en `CWS_TEST_WELD_ID` en `CWS_TEST_WELD_BLOCKED_ID` voor respectievelijk een conforme en een geblokkeerde testlas in hetzelfde project. Geef de koppeling en testsleutel ook aan het Node-proces door via de twee eerder genoemde inspectie-instellingen. Het script stuurt deze controles uitsluitend naar de lokale testserver. Gebruik nooit productiewaarden.
