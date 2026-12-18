# A24 performanceproef

Dit is een expliciet gestarte lokale proef met fictieve gegevens en eigen testbedrijven. De proef maakt geen productieboekingen, verzendt geen e-mail en benadert geen andere oorsprong dan de eigen localhostserver.

Start de meting vanuit een volledige, bevroren bronkopie met dezelfde geïnstalleerde afhankelijkheden:

```
node tests/release/performance/planboard-r10-profile.mjs --port=53184 --cold=20 --warm=21 --saves=10 --commit=VOLLEDIGE_SHA --snapshot=exact-source-archive --out=/absolute/private/a24-local.json
```

Gebruik `--network=delayed --cold=3 --warm=9 --saves=3` voor het afzonderlijke vertraagde profiel: 150 ms toegevoegde latency, 200.000 bytes/s download en 93.750 bytes/s upload. Benoem de kleinere steekproef. `--profile=100` of `--profile=500` beperkt een diagnostische proef tot één dataset. `--cpu=true` voegt een aparte Chrome-profielopname van een warme wissel toe; gebruik die diagnostische run niet als onbeïnvloede eindmeting.

Standaarddataset: 100 medewerkers en 2.000 geldige dagelijkse urenboekingen. Stressdataset: 500 medewerkers en 10.000 boekingen. Iedere medewerker heeft twintig boekingen van 0,25 uur: 5 uur binnen een rooster van 8 uur. Lege standaardmetadata wordt weggelaten; dezelfde beveiligings-, payload- en autorisatiegrenzen blijven gelden.

De proef controleert de volledige opgeslagen en logische aantallen, daadwerkelijke Ctrl+A-selectie over de hele gefilterde inhoud, scroll naar de laatste resource en terug, werkelijke taakbewerking en serverteruglezing. Iedere bewuste bewerking moet precies één serverversie toevoegen en de app moet bevestigd opgeslagen tonen zonder onopgeloste of lopende opslagfout. Slechts gemonteerde DOM-kaarten tellen is geen bewijs dat alle brongegevens beschikbaar zijn.

De eerste bezoeken aan week, maand en dag worden apart en volledig geregistreerd. Pas daarna begint de reeks van 21 wissels tussen daadwerkelijk reeds geladen weergaven. Koude browsercontext, reeds geladen dag/week/maandwissels, zichtbare selectierespons en opslaan na serverbevestiging worden apart gemeten. De browserversie, machine, bronbestandhashes, steekproef, ruwe samples en p50/p95 staan in JSON. De normale eindmeting gebruikt twintig koude starts per dataset, zodat p95 een 95e-percentielrang weergeeft en niet het maximum van een te kleine steekproef. Alle ruwe samples, ook uitschieters, blijven bewaard; de eerdere twaalf-runmeting blijft de nulmeting. Percentielen gebruiken nearest rank; een kleine steekproef geeft geen populatiegarantie.

De voorgestelde doelen uit R10 blijven 100 ms voor selectierespons, 500 ms voor warme wissels en 2 s voor bruikbaar openen op de afgesproken testomgeving. Er is geen apart verzonnen streefgetal voor opslaan. De JSON rapporteert de doelen per dataset en profiel; een meting of bronkopie is geen automatische productie- of gebruikerssnelheidsgarantie. Laat andere browser-, build- en CPU-taken stilstaan tijdens de eindmetingen. Bewaar een mislukte nulmeting en herhaal na een gerichte verbetering.

JSON, screenshots en CPU-profielen blijven buiten public assets. Voeg het rapport met de exacte bronverwijzing toe aan de besloten oplevering.


Een apart `--network=upload-only --profile=500 --cold=1 --warm=1 --saves=1`-diagnoseprofiel laadt de fictieve gegevens eerst normaal en past de genoemde bandbreedte pas toe op de werkelijke bewerking. Het vervangt de normale of volledig vertraagde eindmeting niet.

`--wire=true` registreert via de lokale testserver uitsluitend byteaantallen, HTTP-pad/methode, voltooiing en Content-Encoding. Bij een afgebroken upload wordt het werkelijk ontvangen deel geteld. Responseaantallen zijn de gecodeerde HTTP-bodybytes die Node uitstuurt; geen TCP-/TLS-headeraantallen en geen bewijs van Cloudflare-edgecompressie. Payload, cookies en aanmeldgegevens worden niet gelogd. `delayed` en `upload-only` zetten deze meting automatisch aan. Het JSONL-bewijs blijft buiten public assets.
