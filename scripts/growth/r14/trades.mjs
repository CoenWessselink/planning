import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

// Localised text is ordered NL, EN, DE. Use the same example key as the four tools.
const sections = ['functies/praktijkvoorbeelden', 'en/functies/worked-examples', 'de/functies/praxisbeispiele'];
const destinations = {
  staalbouwer: ['Planning voor staalbouwers', 'Steel fabrication scheduling', 'Planung im Stahlbau'],
  aannemer: ['Bouwplanning voor aannemers', 'Construction planning for contractors', 'Bauablaufplanung für Bauunternehmen'],
  installateur: ['Planning voor installateurs', 'Scheduling for installation contractors', 'Planung für Installationsbetriebe'],
  projectontwikkelaar: ['Planning voor projectontwikkelaars', 'Scheduling for property developers', 'Planung in der Projektentwicklung'],
  machinebouwer: ['Productieplanning voor machinebouwers', 'Production scheduling for machine builders', 'Produktionsplanung im Maschinenbau'],
  interieurbouwer: ['Planning voor interieurbouwers', 'Scheduling for interior fit-out teams', 'Planung im Innenausbau'],
  prefab: ['Planning voor prefab en houtskeletbouw', 'Planning for prefab and timber construction', 'Planung im Fertigbau und Holzrahmenbau'],
  'dak-gevel': ['Planning voor dak- en gevelbedrijven', 'Roofing and façade scheduling', 'Planung im Dach- und Fassadenbau'],
  infra: ['Planning voor infra en GWW', 'Civil engineering and infrastructure scheduling', 'Planung im Tief- und Infrastrukturbau'],
  engineering: ['Capaciteitsplanning voor ingenieursbureaus', 'Capacity planning for engineering teams', 'Kapazitätsplanung für Ingenieurbüros'],
  onderhoud: ['Planning voor onderhoud en renovatie', 'Maintenance and renovation scheduling', 'Planung für Instandhaltung und Sanierung'],
  'productie-montage': ['Planning voor productie en montage', 'Scheduling production and installation', 'Planung für Fertigung und Montage'],
};

// Each example keeps its existing tasks, hours, capacity check and tool links.
// The specialist trades below share a related branch with an existing landing page.
const examples = {
  staalbouwer: {
    tip: [
      'Noteer per montagedeel het tekeningnummer en de vrijgegeven revisie. Komt één tekening later binnen? Controleer met de werkplaats of de eerste vracht nog compleet kan vertrekken.',
      'Record the drawing number and approved revision for each erection section. If a drawing is late, ask the workshop whether the first load can still leave with all its parts.',
      'Halten Sie Zeichnungsnummer und freigegebenen Änderungsstand je Montageabschnitt fest. Klären Sie bei einer verspäteten Zeichnung mit der Werkstatt, ob die erste Lieferung trotzdem vollständig abfahren kann.',
    ],
  },
  aannemer: {
    tip: [
      'Maak per werkvak één persoon verantwoordelijk voor de overdracht van ruwbouw naar afbouw. Spreek af wie de onderaannemer belt als een ruimte op de afgesproken ochtend nog niet beschikbaar is.',
      'Name one person to hand each area over from the structural crew to the fit-out team. Agree who will call the subcontractor if a room is unavailable on the scheduled morning.',
      'Benennen Sie für jeden Abschnitt eine Person, die den Rohbau an das Ausbauteam übergibt. Legen Sie fest, wer den Nachunternehmer anruft, wenn ein Raum am vereinbarten Morgen noch belegt ist.',
    ],
  },
  installateur: {
    tip: [
      'Zet per plafondvak de laatste controle van leidingen en kabelwegen naast het moment waarop de afbouwer het plafond wil sluiten. Reserveer vooraf tijd om eventuele restpunten af te handelen.',
      'For each ceiling bay, compare the final pipework and cable tray inspection with the planned ceiling closure. Allow time to resolve any outstanding items before the fit-out team returns.',
      'Vergleichen Sie je Deckenfeld den letzten Prüftermin für Leitungen und Kabeltrassen mit dem geplanten Schließen der Decke. Planen Sie Zeit für mögliche Nacharbeiten ein.',
    ],
  },
  projectontwikkelaar: {
    tip: [
      'Werk terug vanaf de overdracht aan de aannemer. Noteer voor elk ontwerpbesluit wie akkoord geeft en wanneer de tekenaar de uitkomst uiterlijk nodig heeft.',
      'Work back from handover to the contractor. For each design decision, record who signs it off and the latest date the drafter needs the answer.',
      'Planen Sie vom Übergabetermin an das Bauunternehmen aus rückwärts. Erfassen Sie für jede Entwurfsentscheidung, wer zustimmt und bis wann das Zeichenteam die Entscheidung benötigt.',
    ],
  },
  machinebouwer: {
    tip: [
      'Koppel een ontbrekend onderdeel aan de eerste assemblagestap die erop wacht. Controleer of de testopstelling dan nog beschikbaar is wanneer de module klaar is.',
      'Identify the first assembly step that needs the missing part. Check whether the test rig will still be available when the module is ready.',
      'Ordnen Sie das fehlende Teil dem ersten davon abhängigen Montageschritt zu. Prüfen Sie, ob der Prüfstand bei Fertigstellung des Moduls noch frei ist.',
    ],
  },
  interieurbouwer: {
    tip: [
      'Splits de balie in het binnenwerk en de zichtdelen. Vraag de werkplaats welke onderdelen al gemaakt kunnen worden zolang de opdrachtgever de kleur nog kiest.',
      'Separate the desk carcass from its visible panels. Ask the workshop which parts it can make while the client is still choosing the finish.',
      'Trennen Sie den Korpus des Empfangstresens von den Sichtflächen. Fragen Sie die Werkstatt, welche Teile sie vor der endgültigen Farbwahl bereits fertigen kann.',
    ],
  },
  prefab: {
    tip: [
      'Vermeld het elementnummer op de productieplanning én de loslijst. Controleer bij een korter montagevenster welke elementen als eerste op de bouwplaats nodig zijn en of de vervoerder die volgorde kan aanhouden.',
      'Use the same element ID on the production schedule and unloading list. If the erection window shrinks, check which elements the site needs first and confirm that sequence with the haulier.',
      'Verwenden Sie im Produktionsplan und auf der Entladeliste dieselbe Elementnummer. Klären Sie bei einem kürzeren Montagefenster, welche Elemente zuerst benötigt werden und ob die Spedition diese Reihenfolge einhalten kann.',
    ],
  },
  'dak-gevel': {
    tip: [
      'Houd de vrijgave van de onderconstructie per gevelvak bij. Als één vak uitloopt, controleer dan welke aansluitingen met het dak ook van dat vak afhangen.',
      'Track approval of the supporting structure by façade bay. When one bay slips, check which roof junctions also depend on its completion.',
      'Halten Sie die Freigabe der Unterkonstruktion je Fassadenfeld fest. Prüfen Sie bei einem Verzug, welche Dachanschlüsse ebenfalls von diesem Feld abhängen.',
    ],
  },
  infra: {
    tip: [
      'Teken de aanvoerroute voor elk werkvak in op de terreinplattegrond. Controleer bij een andere volgorde of leveranciers de volgende ploeg nog kunnen bereiken.',
      'Mark the delivery route to each work area on the site plan. If the sequence changes, check whether suppliers can still reach the next crew.',
      'Markieren Sie im Lageplan die Zufahrt zu jedem Bauabschnitt. Prüfen Sie bei geänderter Reihenfolge, ob die Lieferanten die nächste Kolonne noch erreichen können.',
    ],
  },
  engineering: {
    tip: [
      'Boek de uren van de controleur apart voor beide tekenpakketten. Vraagt het eerste pakket een extra revisie, controleer dan of het tweede nog op de afgesproken dag kan worden nagekeken.',
      'Reserve review time for each drawing package separately. If the first needs another revision, check whether the reviewer can still assess the second on the agreed day.',
      'Reservieren Sie für beide Zeichnungspakete getrennte Prüfzeiten. Prüfen Sie bei einer weiteren Überarbeitung des ersten Pakets, ob das zweite noch am vereinbarten Tag geprüft werden kann.',
    ],
  },
  onderhoud: {
    tip: [
      'Zet de toegangstijden van de bedrijfsruimte naast de inzet van de onderhoudsploeg. Laat de locatiebeheerder een nieuw tijdvak bevestigen als een spoedklus dezelfde mensen vraagt.',
      'Compare site access hours with the maintenance roster. If an urgent job needs the same crew, confirm a new access window with the site manager.',
      'Vergleichen Sie die Zutrittszeiten zum Betriebsbereich mit dem Einsatzplan des Wartungsteams. Lassen Sie bei einem dringenden Paralleleinsatz einen neuen Zugangstermin bestätigen.',
    ],
  },
  'productie-montage': {
    tip: [
      'Leg vast op welke dag het bordes de werkplaats kan verlaten en op welke dag de montageploeg het nodig heeft. Spreek bij uitstel af wie de opslagruimte en de nieuwe rit regelt.',
      'Record when the platform can leave the workshop and when the installation crew needs it. If fitting is postponed, agree who will arrange storage and rebook transport.',
      'Halten Sie fest, wann die Plattform die Werkstatt verlassen kann und wann das Montageteam sie benötigt. Klären Sie bei einer Verschiebung, wer die Zwischenlagerung und den neuen Transport organisiert.',
    ],
  },
  renovatie: {
    branch: 'onderhoud',
    lead: [
      'Een kantoorverdieping wordt verbouwd terwijl een deel van het personeel doorwerkt. Welke kamers zijn op tijd vrij voor de renovatieploeg en wanneer kan de afbouw beginnen?',
      'Part of an office floor stays in use during renovation. Which rooms will be available to the renovation crew, and when can the fit-out team start?',
      'Ein Teil der Büroetage bleibt während der Sanierung in Betrieb. Welche Räume stehen dem Sanierungsteam rechtzeitig zur Verfügung und wann kann der Ausbau beginnen?',
    ],
    tip: [
      'Noteer per kamer twee afspraken met de gebruiker. Wanneer is de kamer leeg en wanneer kan het meubilair terug? Vergelijk die periode met de tijd voor uitvoering, controle en herstel.',
      'Agree two dates with the occupants of each room, one for clearing it and one for moving furniture back. Compare that window with the time needed for the work, inspection and any corrections.',
      'Vereinbaren Sie je Raum zwei Termine mit den Nutzern. Wann ist der Raum leer und wann können die Möbel zurück? Vergleichen Sie die verfügbare Zeit mit dem Aufwand für Ausführung, Kontrolle und Nacharbeiten.',
    ],
  },
  'timmer-houtbouw': {
    branch: 'prefab',
    lead: [
      'De werkplaats maakt houten wand- en dakelementen. Eén maat ontbreekt nog op de tekening. Welke onderdelen kan de ploeg al zagen en samenstellen zonder die maat?',
      'The workshop is making timber wall and roof panels. One dimension is still missing from the drawing. Which parts can the crew cut and assemble without it?',
      'Die Werkstatt fertigt Wand- und Dachelemente aus Holz. In der Zeichnung fehlt noch ein Maß. Welche Teile kann das Team bereits zuschneiden und zusammenbauen?',
    ],
    tip: [
      'Markeer op de zaaglijst welke onderdelen van de openstaande maat afhangen. Controleer bij de vrijgave of alle delen voor het eerste te plaatsen element bij elkaar liggen.',
      'Flag the parts on the cutting list that depend on the missing dimension. At release, check that the parts for the first panel to be installed are together.',
      'Kennzeichnen Sie in der Zuschnittliste die Teile, die vom offenen Maß abhängen. Prüfen Sie bei der Freigabe, ob alle Teile für das erste zu montierende Element bereitliegen.',
    ],
  },
  betonbouw: {
    branch: 'aannemer',
    lead: [
      'Voor een betonvloer moeten bekisting, stort en afwerking op elkaar aansluiten. Wat betekent een later stortmoment voor de inzet van de ploeg en de overdracht van de vloer?',
      'Formwork, pouring and finishing must line up for a concrete slab. How does a later pour affect crew bookings and handover of the slab?',
      'Bei einer Betonplatte müssen Schalung, Betonage und Oberflächenbearbeitung zusammenpassen. Wie wirkt sich eine spätere Betonage auf den Personaleinsatz und die Übergabe aus?',
    ],
    tip: [
      'Zet de controle vóór de stort en de latere vrijgave van de vloer als twee aparte momenten in je planning. Stem de wachttijd en de voorwaarden voor vervolgwerk af met de verantwoordelijke voor het betonwerk.',
      'Schedule the pre-pour check and the later release of the slab as separate milestones. Confirm waiting times and the conditions for follow-on work with the person responsible for the concrete work.',
      'Planen Sie die Prüfung vor der Betonage und die spätere Freigabe der Platte als getrennte Termine. Klären Sie Wartezeiten und Voraussetzungen für Folgearbeiten mit der zuständigen Fachperson.',
    ],
  },
  metselwerk: {
    branch: 'aannemer',
    lead: [
      'Bij een aanbouw is één gevelvak later klaar voor de metselaars. Kan de ploeg aan een andere gevel beginnen en zijn daar de juiste stenen beschikbaar?',
      'One wall of an extension will be ready for the bricklayers later than planned. Can the crew start on another wall with the bricks available there?',
      'Ein Wandabschnitt eines Anbaus steht der Maurerkolonne später zur Verfügung. Kann sie an einer anderen Wand beginnen und sind die passenden Steine dort verfügbar?',
    ],
    tip: [
      'Zet per gevelvak het benodigde type steen, de leverdag en de geplande start naast elkaar. Controleer na een wisseling van werkvak ook de afspraak voor het aansluitende voegwerk.',
      'List the brick type, delivery date and planned start for each wall. If the crew changes walls, check any follow-on booking for pointing as well.',
      'Erfassen Sie je Wandabschnitt die Steinsorte, den Liefertag und den geplanten Beginn. Prüfen Sie nach einem Wechsel auch den Termin für nachfolgende Verfugungsarbeiten.',
    ],
  },
  afbouw: {
    branch: 'aannemer',
    lead: [
      'Drie ruimten zijn aan de beurt voor de afbouw. In één ruimte moet de installatie boven het plafond nog worden gecontroleerd. Waar kan de stukadoor of tegelzetter al terecht?',
      'Three rooms are due for fit-out. Services above one ceiling still need inspection. Where can the plasterer or tiler start in the meantime?',
      'Drei Räume stehen zum Ausbau an. In einem Raum müssen die Installationen über der Decke noch geprüft werden. Wo können das Putz- oder das Fliesenteam bereits anfangen?',
    ],
    tip: [
      'Geef elke ruimte een eigen regel met de vrijgave door de installateur en de afspraak met de afbouwer. Bevestig per ruimte welke wand of welk plafond dicht mag.',
      'Give each room a row showing sign-off by the installer and the fit-out booking. Confirm which walls or ceilings can be closed in each room.',
      'Notieren Sie je Raum in einer eigenen Zeile die Freigabe durch den Installationsbetrieb und den Ausbautermin. Klären Sie, welche Wände oder Decken geschlossen werden dürfen.',
    ],
  },
  schilderwerk: {
    branch: 'onderhoud',
    lead: [
      'Een gerenoveerde werkruimte krijgt een nieuwe afwerking. De ondergrond is later klaar dan verwacht. Welke voorbereiding kan de schilder al doen en wanneer kan de ruimte terug naar de gebruiker?',
      'A renovated work area needs repainting, but the surfaces are ready later than expected. What preparation can the painter carry out and when can occupants return?',
      'In einem sanierten Arbeitsbereich steht der Anstrich an. Der Untergrund ist später bereit als geplant. Was kann das Malerteam vorbereiten und wann ist die Übergabe möglich?',
    ],
    tip: [
      'Houd arbeidsuren en droogtijd apart. Controleer de opgegeven droogtijd voor het gekozen product en de omstandigheden ter plaatse voordat je de volgende laag of de eindcontrole inplant.',
      'Track labour and drying time separately. Check the specified drying time for the product and the conditions on site before booking the next coat or final inspection.',
      'Erfassen Sie Arbeitsstunden und Trocknungszeit getrennt. Prüfen Sie vor der Terminierung des nächsten Anstrichs oder der Abschlusskontrolle die Produktangaben und die Bedingungen vor Ort.',
    ],
  },
  grondwerk: {
    branch: 'infra',
    lead: [
      'Vrachtwagens kunnen het bouwterrein maar een deel van de week bereiken. Hoe stem je het grondwerk, de afvoer en het aanvullen af op de beschikbare ritten?',
      'Lorries can access this building site for only part of the week. How can the crew coordinate excavation, haulage and backfilling with the available trips?',
      'Lastwagen erreichen das Baufeld nur an bestimmten Wochentagen. Wie lassen sich Aushub, Abtransport und Verfüllung mit den möglichen Fahrten abstimmen?',
    ],
    tip: [
      'Vergelijk de eerste en laatste mogelijke rit met de inzet van de graafmachine. Vraag de vervoerder hoeveel ritten binnen dat tijdvak passen, inclusief laden, lossen en terugrijden.',
      'Compare the first and last possible trips with the excavator booking. Ask the haulier how many trips fit the access window, allowing for loading, unloading and the return journey.',
      'Vergleichen Sie die erste und letzte mögliche Fahrt mit der Einsatzzeit des Baggers. Fragen Sie die Spedition, wie viele Fahrten einschließlich Beladung, Entladung und Rückfahrt in das Zeitfenster passen.',
    ],
  },
  sloopwerk: {
    branch: 'aannemer',
    lead: [
      'Bij een verbouwing wordt een deel van het gebouw selectief gestript. Eén zone wacht nog op formele vrijgave. Wat betekent dat voor de inzet van de sloopploeg en de afvoer?',
      'A renovation requires a selective strip-out. One zone still awaits formal clearance. What does that mean for the strip-out crew and waste collections?',
      'Bei einem Umbau ist ein selektiver Rückbau vorgesehen. Für eine Zone steht die formelle Freigabe noch aus. Was bedeutet das für die Einsatzplanung und den Abtransport?',
    ],
    tip: [
      'Leg per zone vast wie de vrijgave bevestigt en wie de ruimte daarna overneemt. Controleer bij uitstel of het gereserveerde ophaalmoment voor de containers nog past bij het vrijgegeven werk.',
      'Record who confirms clearance for each zone and who takes it over afterwards. If clearance is delayed, check whether the booked skip collection still fits the authorised scope of work.',
      'Halten Sie je Zone fest, wer die Freigabe bestätigt und wer den Bereich anschließend übernimmt. Prüfen Sie bei Verzögerungen, ob die geplante Containerabholung noch zu den freigegebenen Arbeiten passt.',
    ],
  },
  restauratie: {
    branch: 'onderhoud',
    lead: [
      'Bij het herstel van een bestaand gebouw beoordeelt de opdrachtgever eerst een proefvlak. Welke werkzaamheden wachten op dat besluit en hoe lang blijft de herstelploeg gereserveerd?',
      'The client reviews a sample area before repairs proceed on an existing building. Which tasks depend on that decision and how long is the repair crew booked for?',
      'Bei der Instandsetzung eines Gebäudes beurteilt der Auftraggeber zunächst eine Musterfläche. Welche Arbeiten hängen davon ab und wie lange ist das Team dafür eingeplant?',
    ],
    tip: [
      'Plan de beoordeling van het proefvlak samen met de beslisser. Spreek ook een tweede beoordelingsmoment af voor het geval een aanpassing nodig is en koppel de vervolgafspraak aan de goedgekeurde uitvoering.',
      'Book the sample review with the decision maker. Agree a second review slot in case changes are needed and tie the follow-on booking to approval of the finish.',
      'Vereinbaren Sie den Prüftermin für die Musterfläche mit der entscheidungsbefugten Person. Halten Sie einen zweiten Termin für mögliche Änderungen frei und machen Sie den Folgeeinsatz von der Freigabe abhängig.',
    ],
  },
  isolatie: {
    branch: 'dak-gevel',
    lead: [
      'Twee bouwdelen krijgen isolatie. Een aansluitdetail verandert nadat de ploeg is ingepland. Welk bouwdeel kan volgens de vrijgegeven tekeningen verder en waar is eerst een nieuw detail nodig?',
      'Two sections of a building need insulation. A junction detail changes after the crew has been booked. Where can the crew keep working from the approved drawings and where does it need a revision?',
      'Zwei Gebäudeteile werden gedämmt. Nach der Einsatzplanung ändert sich ein Anschlussdetail. Wo gelten die freigegebenen Zeichnungen weiter und wo wird zuerst ein neues Detail benötigt?',
    ],
    tip: [
      'Markeer op de werkbonnen welke aansluitingen dezelfde detailtekening gebruiken. Controleer vóór de nieuwe inzet of de uitvoerder en de ploeg allebei de vrijgegeven revisie hebben.',
      'Identify every junction that uses the same detail drawing. Before the crew returns, check that the site supervisor and installers both have the approved revision.',
      'Kennzeichnen Sie alle Anschlüsse, für die dieselbe Detailzeichnung gilt. Prüfen Sie vor dem nächsten Einsatz, ob Bauleitung und Montageteam den freigegebenen Änderungsstand haben.',
    ],
  },
  kozijnen: {
    branch: 'dak-gevel',
    lead: [
      'De kozijnen voor een bedrijfsruimte komen later binnen. Welke gevolgen heeft dat voor de gereserveerde montageploeg, de glaslevering en de eindcontrole?',
      'Window frames for a commercial space will arrive late. How does the delay affect the fitting crew, glass delivery and final inspection?',
      'Die Fensterrahmen für einen Betriebsraum treffen später ein. Wie wirkt sich das auf das Montageteam, die Glaslieferung und die Endkontrolle aus?',
    ],
    tip: [
      'Gebruik per gevelopening hetzelfde nummer op de meetstaat, de leverlijst en de montageplanning. Zo zie je bij een deellevering voor welke openingen kozijn én glas beschikbaar zijn.',
      'Use the same opening ID on the survey sheet, delivery list and installation schedule. For a partial delivery, check which openings have both the frame and glazing available.',
      'Verwenden Sie im Aufmaß, auf der Lieferliste und im Montageplan je Öffnung dieselbe Nummer. So erkennen Sie bei einer Teillieferung, für welche Öffnungen Rahmen und Glas vorhanden sind.',
    ],
  },
  'bestrating-terrein': {
    branch: 'infra',
    lead: [
      'Op een binnenterrein moet een route langer openblijven voor andere bedrijven. In welke volgorde kan de straatploeg de onderbouw en de bestrating per werkvak afronden?',
      'A courtyard route must stay open longer for other trades. In what order can the crew complete the base and paving in each section?',
      'Eine Zufahrt im Innenhof muss für andere Gewerke länger offen bleiben. In welcher Reihenfolge kann die Kolonne Unterbau und Pflasterung je Abschnitt fertigstellen?',
    ],
    tip: [
      'Spreek met de laatste leverancier af wanneer de route vrijkomt. Plan vervolgens een apart overdrachtsmoment voor het laatste vak, zodat de straatploeg weet wanneer dat werk kan beginnen.',
      'Confirm when the last supplier will clear the route. Schedule a separate handover for the final section so the paving crew knows when it can start there.',
      'Klären Sie mit dem letzten Lieferanten, wann die Zufahrt frei wird. Vereinbaren Sie eine eigene Übergabe für den letzten Abschnitt, damit die Pflasterkolonne ihren Einsatz planen kann.',
    ],
  },
};

const escapeText = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

export function enrichTrades(out) {
  const updates = new Map();
  for (const [i, section] of sections.entries()) {
    const dir = path.join(out, section);
    const prefix = i === 0 ? '/' : '/' + section.split('/')[0] + '/';
    const seen = new Set();
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const file = path.join(dir, entry.name, 'index.html');
      const html = fs.readFileSync(file, 'utf8');
      // Key off the tool deep link, which is stable across translated slugs.
      const id = html.match(/href="[^"]*#voorbeeld=([a-z-]+)"/)?.[1];
      if (!id || !Object.hasOwn(examples, id)) continue;
      assert(!seen.has(id), 'Duplicate example ' + id + ' in ' + dir);
      seen.add(id);
      const { branch = id, lead, tip } = examples[id];
      const href = prefix + 'voor-wie/' + branch + '/';
      assert(fs.existsSync(path.join(out, href.slice(1), 'index.html')), 'Missing branch ' + href);
      const intro = html.match(/<p class="lead">([^<]+)<\/p>/)?.[1];
      assert(intro, 'Missing lead in ' + file);
      const marker = '<p data-r14-trade="' + id + '">';
      const old = html.includes(marker)
        ? html.match(/<p data-r14-trade="[^"]+">.*?<\/p>/)?.[0]
        : '<p>' + intro + '</p>';
      assert(old && html.split(old).length === 2, 'Expected one project introduction in ' + file);
      const link = '<a href="' + href + '">' + escapeText(destinations[branch][i]) + '</a>';
      const enriched = html.replace(old, marker + escapeText(tip[i]) + ' ' + link + '</p>');
      updates.set(file, lead ? enriched.replace('<p class="lead">' + intro + '</p>',
        '<p class="lead">' + escapeText(lead[i]) + '</p>') : enriched);
    }
    assert.equal(seen.size, Object.keys(examples).length, 'Incomplete practice section ' + dir);
  }
  for (const [file, html] of updates) fs.writeFileSync(file, html);
  console.log('R14: ' + updates.size + ' localised examples with trade tips and branch links.');
}
