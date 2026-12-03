# Aanvullingen uit Kladblok — 3 december 2026

## Bron en opdracht

Het laatste geopende Kladblok-tabblad op de geautoriseerde desktop heet
“Meer inlogmogelijkheden, google, mail?”. De onderste aanvullingen vragen om:

- een logische, uitgelijnde indeling van de Gantt-knoppen;
- een vormkeuze naast de bestaande taakkleur;
- een nette voorgangerstabel in Taak bewerken;
- omhoog/omlaag verslepen van standaardtaken en een verwijderknop voor fasen en taken;
- een aanpasbare volgorde van templates onder Standaardtaken.

Eerdere aanpassingen voor hogere balken, compacte rijacties links en directe
beheervensters blijven onderdeel van de bestaande werking. Deze wijziging staat
los van de gelijktijdige aanmeld-, taal-, media- en betaalwerkzaamheden.

## Gedrag en gegevens

### Gantt

De werkbalk groepeert project/periode, taakbewerkingen/uitvoer, direct beheer en
weergave. Bestaande acties en hun handlers blijven bereikbaar. De goedgekeurde
blauwe hoofdacties en de compacte taakknoppen links blijven behouden.

Gewone taken kennen `barShape` met `rounded`, `rectangle` of `capsule`.
Ontbrekende of onbekende waarden worden bij weergave als afgerond behandeld.
Normalisatie voegt geen standaardveld toe aan bestaande taken zonder deze
eigenschap. De eigenschap is cosmetisch en verandert geen taaktype, duur, uren,
voorgangers of hiërarchie. Fasen behouden hun fasevorm en mijlpalen hun ruit.
Historische revisies worden niet door een migratie herschreven.

De voorgangerstabel krijgt een eigen sectie over de volle breedte, met aparte
kolommen voor selectie, taak, relatie en verschuiving in werkdagen. Taaknamen
mogen afbreken; invoervelden blijven in hun eigen kolom.

### Standaardtaken en templates

Slepen en omhoog/omlaag-knoppen wijzigen dezelfde opgeslagen arrayvolgorde.
Een fase verplaatst als groep met haar taken. Taken verplaatsen binnen hun fase.
Een templateverplaatsing verandert geen actieve/default-templateverwijzing.

Vóór een structurele bewerking worden oude voorgangerverwijzingen op nummer,
code of naam aan stabiele taak-ID’s gekoppeld. Ook de bestaande impliciete
einde-beginkoppeling wordt vastgelegd. `predecessorExplicit` voorkomt dat een
bewust lege voorganger na verplaatsen automatisch aan de nieuwe vorige rij
wordt gekoppeld. Een niet-eenduidige bron wordt gemeld en kan via de
voorgangerkeuze expliciet worden hersteld.

Verwijderen vraagt in de app een bevestiging met de betrokken fase/taken en
koppelingen. Verwijzingen naar verwijderde taken worden verwijderd. Andere
taakgegevens blijven behouden. Templatebeheer verandert geen bestaande
projectplanning zonder de afzonderlijke actie om toe te passen/genereren.

Bij het genereren worden fase- en taak-ID’s eerst voor het hele model uniek
gemaakt. Ook verschillende bron-ID’s die na normalisatie hetzelfde zouden
worden, houden hun eigen rij en planning. De bestaande planningsengine rekent
de voorgangers vervolgens door. Expliciete templatedatums blijven vaste
voorwaarden; onverenigbare datums of onduidelijke verwijzingen blokkeren het
genereren met een uitleg en laten de opgeslagen planning intact.

## Vormgevingsbronnen

- [Microsoft Project: Format the bar chart of a Gantt Chart view](https://support.microsoft.com/en-us/project/format-the-bar-chart-of-a-gantt-chart-view)
  beschrijft afzonderlijke keuzes voor kleur, vorm, patroon en balkhoogte.
- [DHTMLX Gantt: Task Types](https://docs.dhtmlx.com/gantt/guides/task-types/)
  onderscheidt gewone taken, samenvattende taken en mijlpalen.

De drie aangeboden taakvormen zijn een beperkte ontwerpkeuze. Deze bronnen
bevatten geen gebruikscijfers die een ranglijst van populaire vormen bewijzen.

## Verificatie en vrijgave

Gerichte tests staan in:

- `tests/release/unit/template-order.test.mjs`;
- `tests/release/unit/gantt-bar-shapes.test.mjs`;
- `tests/release/integration/gantt-bar-shape-storage.test.mjs`;
- `tests/release/e2e/gantt-notepad-editing.spec.mjs`;
- `tests/release/e2e/template-notepad-order.spec.mjs`;
- `tests/release/e2e/notepad-shape-print.spec.mjs`.

De bestaande shortcut-, hiërarchie-, opslag- en afdruktests blijven van
toepassing. De browsercontrole maakt ook een echte PDF van het afdrukvoorbeeld.
Een bronbestand of gerichte testuitslag is geen bewijs van een uitgerolde
release. De bewaakte releaseprocedure bindt de volledige `npm run verify`,
bronvingerafdruk, commit en pakketten aan elkaar; Windows- en productiecontrole
worden afzonderlijk vastgelegd.
