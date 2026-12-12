# 91002 • Functionaliteit R05 • 12 december 2026

De ontwikkelversie draait op testgegevens. Productie is niet gewijzigd. De score 9,7 is niet vastgesteld.

| Onderdeel | Aangetoond of gebouwd | Afbakening en open controle |
|---|---|---|
| 1. Basis | Back-ups op 860c7738 en eb103e50 voor Planning, 9664e150 en 04ca0717 voor Material. De integratie bevat de latere wijzigingen van 91001. | De productiebranches stonden bij aanvang op b5c6a1ad en 99031a46. De actieve uitrol is niet vergeleken met die hashes. |
| 2. Gantt | Een selectiekader over twee gekoppelde taken verplaatst ze één werkdag. Een derde taak blijft staan. Uren, duur en relatie blijven intact. Undo en redo herstellen beide taken. De eerdere prestatietest met 100 en 300 taken slaagde. | Geen gemeten prestatiegrens voor grotere klantmodellen. |
| 3. Capaciteit | Daguren, periodeoptellingen, kalender, afdrukken en scheiding Live/A/B getest. De nachtploeg wijzigt het projectbudget niet. | Prognose en feitelijke bezetting nog met een volledige klantkalender vergelijken. |
| 4. Projectcockpit | Documenten, revisies en projectgebonden lasinspectie gecontroleerd. | Automatische terugmelding van gewijzigde WeldInspectPro-status is nog open. |
| 5. Dagplanning | Per dag en ploeg boeken, verplaatsen, voorraad splitsen en echte uren opslaan. Datumsegmenten blijven tijdens toetsenbordinvoer behouden. | Op Windows Chrome getest. |
| 6. Planborden | Tijdlijn, lijst, klassieke week en kalender gebruiken de bestaande planning. De vrije bedrijfsborden bewaren keuzelijsten, hoogtes en kolomgroepen. | Groepen sorteren en labelen regels. Geen inklapbare boom. Het vrije bord houdt de bestaande grens van 5.000 regels en 256 kolommen. |
| 7. Bediening | Ctrl-klik selecteert losse cellen. Sleep over cellen voor een bereik, rechtsonder om te vullen en aan de rand om te verplaatsen. Verplaatsen van cellen verandert geen echte inzet. Rechtsklik voor verbergen, uitlijning, lettertype en keuzelijst met een verticale streep als scheidingsteken. | Slepen met de muis is uitgeschakeld bij verborgen regels, filters en samenvoegingen voor mutaties. Keuzelijsten bieden suggesties bij dubbelklik. |
| 8. Personeel | Functie, competenties, aanvraag, voorkeur, inhuur, percentage, reis, omstellen, overwerk, transport en productievolgorde zijn bewerkbaar. Opnieuw openen behoudt uren en voorkeur zonder onbedoelde toewijzing. | Specificatie binnen de bestaande uren. Geen automatische boeking, externe aanvraag of zelfstandige goedkeuringsroute. Herhaalreeksen en automatische productievolgorde niet afgetekend. |
| 9. Material | Magazijn, inkoopvoorstellen, prognoses, uitgifte, retour, sets, projectlijsten en vervangingsadvies. Zie Material R05. | Geen automatische inkoop, fysieke overplaatsing of tellingcorrectie. |
| 10. Vrijgave | Zes sectorprofielen. Neem ook criteria over van een andere activiteit uit hetzelfde project. Elke overgenomen eis begint onbevestigd. Kritieke tekorten verhinderen vrijgave en uitvoering. Certificaten volgen de werkdatum. | De planner controleert handmatige voorwaarden. Geen automatische verificatie bij een externe keuringsinstantie. |
| 11. Rechten | Gasttoegang, intrekking, afdelingsrechten, gelijktijdige wijzigingen en versies getest. | Geen test met echte externe ontvangers. |
| 12. Revisies | Bevroren Gantt, bron-PDF, ontvangstbevestiging, weigering en herverzending getest met lokale gegevens. | Bezorging bij externe mailproviders en alle vergelijkingsvarianten blijven open. |
| 13. Sjablonen | 53 sjablonen in 12 sectoren gecontroleerd op unieke identificatie en afhankelijkheden. Zes sectorprojecten gegenereerd en herladen. 13 bordkeuzes inclusief leeg en vrij. | Zes sectorproeven dekken niet elke combinatie. |
| 14. Instellingen | Persoonlijke indeling, versieconflict en herladen in tweede browser getest. Planning en Material hebben dezelfde projectzoekcomponent. | Gelijkwaardige bediening in WeldInspectPro niet opnieuw geverifieerd. |
| 15. Controle | Zie hieronder en de versiegebonden tests. | Volledige productieacceptatie staat open. |

## Testbasis

Windows Chrome, Node 24, lokale SQLite, fictieve projecten. De brede eerdere run gaf 216 van 222. Zes medewerkerstests gebruikten de verkeerde poort. De test leidt de oorsprong nu af uit de ingestelde basis-URL. De gerichte herhaling met medewerkerstests slaagde met 43 van 43. Na de samenvoeging van de datumwijziging van 91001 slaagden 71 browserproeven. Na de personeelsuitbreiding slaagden 531 unittests, 408 integratietests, 13 statische tests en 15 gerichte browserproeven. De reeksen overlappen en worden niet opgeteld.

Herhalen met de bestaande lokale testomgeving en Playwright. Gebruik de bestanden gantt-selection-91002, board-gestures-91002, readiness-91002 en staff-plan-91002 onder tests/release/e2e. Er zijn geen nieuwe omgevingsvariabelen of tabellen nodig voor 91002. De bestaande migraties van de integratiebranch blijven nodig. Geen productie-uitrol uitgevoerd.

[Bedrijfsplanbord](bedrijfsplanbord.png) · [Vrijgave](vrijgave.png) · [Personeel](personeel.png)
