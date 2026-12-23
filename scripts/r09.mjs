import fs from 'node:fs'
import path from 'node:path'

// Each example belongs to one guide. Related product pages link back to its worked example.
const routes = {
  steel: ['werkplaatsplanning-staalbouw', 'steel-fabrication-workshop-planning', 'werkstattplanung-stahlbau'],
  site: ['bouwplanning-aannemer', 'construction-scheduling-contractor', 'bauzeitenplan-bauunternehmen'],
  shop: ['productieplanning-machinebouw', 'machine-building-production-planning', 'produktionsplanung-maschinenbau'],
  load: ['capaciteitsplanning-berekenen', 'calculate-capacity-planning', 'kapazitaetsplanung-berechnen'],
  gantt: ['gantt-diagram-maken', 'make-a-gantt-chart', 'gantt-diagramm-erstellen'],
  choose: ['projectplanning-software-kiezen', 'choose-project-planning-software', 'projektplanungssoftware-auswaehlen']
}
const entry = {
  steel: 'voor-wie/staalbouwer/', site: 'voor-wie/aannemer/', shop: 'voor-wie/machinebouwer/',
  load: 'functies/capaciteitsplanning/', gantt: 'functies/modules/gantt/'
}
const related = {steel:'gantt', site:'load', shop:'load', load:'choose', gantt:'site', choose:'steel'}

const examples = [
  {
    lang: 'nl', prefix: '/', folder: 'praktijkgids',
    alt: 'Gantt van Hal Noord met samenstellen, liggers lassen en maatcontrole',
    enlarge: 'Open de planning op volledige grootte',
    more: 'Volgend praktijkvoorbeeld',
    steel: ['Hoeveel werk zit er in Hal Noord?',
      'De productiefase in de afbeelding vraagt 12 uur. De drie taken eronder verdelen die uren over samenstellen (4 uur), lassen (6 uur) en maatcontrole (2 uur). Als u ook de fase bij de taken optelt, begroot u 24 uur en telt u het werk dubbel.',
      'Stel dat de liggers vrijdag op transport moeten. Reserveer de laatste twee uur voor maatcontrole en plan het laden pas na vrijgave. Controleer wie de maatvoering overneemt als de lasser uitloopt.'],
    site: ['Eén kraan voor twee bouwdelen',
      'De gevelploeg heeft de kraan dinsdag van 08.00 tot 12.00 uur nodig. Voor de trappen staat hij van 10.00 tot 14.00 uur geboekt. Er zijn acht kraanuren gevraagd en toch overlappen de ploegen twee uur.',
      'Reserveer voor de trappen bijvoorbeeld 13.00 tot 17.00 uur als een uur omstellen voldoende is. Stem ook de nieuwe aankomsttijd af met de transporteur.'],
    shop: ['Past de tweede serie nog op de freesbank?',
      'Voor acht onderdelen van elk 45 minuten heeft u zes machine-uren nodig. Met 30 minuten instellen duurt de eerste serie 6,5 uur. In een dienst van acht uur rest nog 1,5 uur.',
      'Een tweede serie van twee stuks vraagt opnieuw 30 minuten instellen en 90 minuten frezen. Er ontbreekt een halfuur. Reserveer de volgende dienst of deel de serie op als het proces dat toelaat.'],
    load: ['Van 120 betaalde uren naar 88 inzetbare uren',
      'Drie monteurs werken ieder 40 uur. Trek 16 uur verlof, 4 uur overleg per persoon en 4 uur onderhoud voor één monteur af. Dan blijven 120 − 16 − 12 − 4 = 88 uur over.',
      'Vragen twee projecten 54 en 42 uur, dan komen er 8 uur tekort. Verplaats een taak van 8 uur naar de volgende week en controleer ook daar de beschikbare capaciteit.'],
    gantt: ['Wat verschuift als de levering later komt?',
      'Een levering op maandag wordt twee werkdagen later verwacht. De montage begint de werkdag na ontvangst en duurt twee volle werkdagen. De keuring volgt de eerstvolgende werkdag.',
      'Bij ontvangst op woensdag loopt de montage van donderdag tot en met vrijdag. Zonder weekendwerk verhuist de keuring van donderdag naar maandag. Controleer ook of de inspecteur dan beschikbaar is.'],
    choose: ['Hoe vergelijkt u twee planningspakketten?',
      'Gebruik in beide demo’s dezelfde drie taken en 72 beschikbare ploeguren uit de oefening onderaan. Laat een collega eerst het tekort aanwijzen en daarna één taak verplaatsen.',
      'Noteer per pakket waar u het nieuwe urensaldo ziet, wie de wijziging ontvangt en of u de vorige planning kunt terugvinden. Herhaal de proef met een collega die alleen mag meekijken.']
  },
  {
    lang: 'en', prefix: '/en/', folder: 'field-guide',
    alt: 'North Hall Gantt chart showing steel fit-up, beam welding and dimensional checks',
    enlarge: 'Open the full-size Gantt chart',
    more: 'Next worked example',
    steel: ['How many hours does North Hall need?',
      'The production row in the screenshot totals 12 hours. The three tasks account for all of them. Fit-up takes 4 hours, welding 6 and dimensional checks 2. Adding the production row to the three tasks would double the estimate to 24 hours.',
      'If the beams ship on Friday, reserve the final two working hours before release for dimensional checks. Confirm who can carry out those checks if welding runs late.'],
    site: ['Two crews need the same crane',
      'The cladding crew needs the crane on Tuesday from 8 am to noon. The stair crew has booked it from 10 am to 2 pm. The bookings add up to eight hours but overlap by two hours.',
      'If repositioning takes an hour, move the stair lift to 1–5 pm and agree on a new arrival time with the haulier.'],
    shop: ['Can the mill handle a second batch?',
      'Eight parts at 45 minutes each take six machine hours. A 30-minute setup brings the first batch to 6.5 hours. That leaves 1.5 hours in an eight-hour shift.',
      'Two more parts with a new setup require two hours. The job runs 30 minutes over. Book the next shift or split the batch if the process allows.'],
    load: ['From 120 paid hours to 88 available hours',
      'Three installers work 40 hours each. Allow 16 hours of leave, four meeting hours per person and four hours of maintenance for one installer. That leaves 120 − 16 − 12 − 4 = 88 hours.',
      'Two jobs require 54 and 42 hours, leaving an eight-hour shortfall. Move an eight-hour task to next week and check that week’s workload too.'],
    gantt: ['What moves when a delivery slips?',
      'A Monday delivery slips by two working days. Installation starts on the working day after delivery and takes two full days. Inspection follows on the next working day.',
      'With a Wednesday delivery, installation runs Thursday and Friday. On a Monday-to-Friday schedule the inspection moves from Thursday to Monday. Confirm that the inspector can attend.'],
    choose: ['How do you compare two scheduling tools?',
      'Use the same three tasks and 72 available crew hours from the exercise below in both demos. Ask a colleague to identify the shortfall and move one task.',
      'Record where you can see the new balance, who receives the change and how you can retrieve the previous schedule. Repeat the test with a read-only user.']
  },
  {
    lang: 'de', prefix: '/de/', folder: 'praxiswissen',
    alt: 'Gantt-Diagramm für Halle Nord mit Fügen, Trägerschweißen und Maßkontrolle',
    enlarge: 'Gantt-Diagramm in voller Größe öffnen',
    more: 'Nächstes Praxisbeispiel',
    steel: ['Wie viele Stunden erfordert Halle Nord?',
      'Die Fertigung umfasst im gezeigten Plan 12 Stunden. Davon entfallen 4 Stunden auf das Fügen, 6 auf das Schweißen der Träger und 2 auf die Maßkontrolle. Wer die Summe der Phase zu den Einzelaufgaben addiert, setzt versehentlich 24 Stunden an.',
      'Sollen die Träger am Freitag versandt werden, reservieren Sie die letzten zwei Arbeitsstunden vor der Freigabe für die Maßkontrolle. Klären Sie vorab, wer die Prüfung bei einer Verzögerung übernehmen kann.'],
    site: ['Zwei Kolonnen brauchen denselben Kran',
      'Das Fassadenteam benötigt den Kran am Dienstag von 8 bis 12 Uhr, das Treppenbauteam von 10 bis 14 Uhr. Die Buchungen ergeben acht Stunden, überschneiden sich aber um zwei Stunden.',
      'Reicht eine Stunde zum Umrüsten aus, können Sie den Treppeneinbau auf 13 bis 17 Uhr verlegen. Stimmen Sie die Anlieferung mit der Spedition ab.'],
    shop: ['Passt die zweite Serie noch auf die Fräsmaschine?',
      'Acht Teile mit jeweils 45 Minuten Bearbeitungszeit belegen die Maschine sechs Stunden. Mit 30 Minuten Rüstzeit dauert die erste Serie 6,5 Stunden. Von der Achtstundenschicht bleiben 1,5 Stunden übrig.',
      'Für zwei weitere Teile mit erneutem Rüsten benötigen Sie zwei Stunden. Es fehlt eine halbe Stunde. Planen Sie die nächste Schicht ein oder teilen Sie die Serie, sofern der Prozess das zulässt.'],
    load: ['Von 120 bezahlten zu 88 verfügbaren Stunden',
      'Drei Monteure arbeiten jeweils 40 Stunden. Ziehen Sie 16 Stunden Urlaub, vier Stunden Besprechung pro Person und vier Stunden Wartung für einen Monteur ab. Es bleiben 120 − 16 − 12 − 4 = 88 Stunden.',
      'Zwei Aufträge benötigen 54 und 42 Stunden. Es fehlen acht Stunden. Verschieben Sie eine achtstündige Aufgabe in die Folgewoche und prüfen Sie auch dort die Auslastung.'],
    gantt: ['Was passiert bei Lieferverzug?',
      'Eine für Montag vorgesehene Lieferung verschiebt sich um zwei Arbeitstage. Die Montage beginnt am nächsten Arbeitstag nach der Lieferung und dauert zwei volle Tage. Am darauffolgenden Arbeitstag ist die Abnahme vorgesehen.',
      'Bei einer Lieferung am Mittwoch wird am Donnerstag und Freitag montiert. Ohne Wochenendarbeit verschiebt sich die Abnahme von Donnerstag auf Montag. Klären Sie, ob der Prüfer dann verfügbar ist.'],
    choose: ['Wie vergleichen Sie zwei Planungsprogramme?',
      'Verwenden Sie in beiden Demos die drei Aufgaben und die 72 verfügbaren Arbeitsstunden aus der Übung unten. Lassen Sie einen Kollegen den Engpass bestimmen und eine Aufgabe verschieben.',
      'Notieren Sie, wo der neue Stundensaldo erscheint, wer die Änderung erhält und wie Sie den früheren Plan aufrufen. Wiederholen Sie den Test mit einem Benutzer, der nur Leserechte hat.']
  }
]

export function applyR09(dir) {
  const robotsFile = path.join(dir,'robots.txt')
  const rules = fs.readFileSync(robotsFile,'utf8')
  if (!rules.includes('Disallow: /cdn-cgi/l/email-protection')) {
    fs.writeFileSync(robotsFile,rules.replace(/^(Disallow: \/api\/)(\r?\n)/m,'$1$2Disallow: /cdn-cgi/l/email-protection$2'))
  }
  const file = url => path.join(dir, url, 'index.html')
  const read = url => fs.readFileSync(file(url), 'utf8')
  const write = (url, html) => fs.writeFileSync(file(url), html)
  for (const [i, copy] of examples.entries()) {
    const root = copy.prefix + 'functies/' + copy.folder + '/'
    const guide = key => root + routes[key][i] + '/'
    const asset = '/assets/website/planning-gantt-' + copy.lang
    for (const suffix of ['-840.webp', '.webp']) fs.accessSync(path.join(dir, asset + suffix))
    for (const child of fs.readdirSync(path.join(dir,root), {withFileTypes:true})) {
      if (!child.isDirectory()) continue
      const url = root + child.name + '/'
      if (!fs.existsSync(file(url))) continue
      const html = read(url)
      // The originals are 1680 × 800. Reserve the real aspect ratio before lazy loading.
      const responsive = html.replace(/<img [^>]*src="(\/assets\/website\/planning-gantt-(?:nl|de|en)\.webp(?:\?[^"]*)?)"[^>]*>/g, (_,src) => {
        if (!src.startsWith(asset + '.webp')) throw Error('Unexpected image language ' + url)
        const small = src.replace('.webp','-840.webp')
        return '<img width="840" height="400" style="display:block;width:100%;height:auto" loading="lazy" decoding="async" src="' + small + '" srcset="' + small + ' 840w, ' + src + ' 1680w" sizes="(max-width: 760px) 90vw, 320px" alt="' + copy.alt + '">'
      })
      if (responsive !== html) write(url, responsive)
    }
    for (const key of Object.keys(routes)) {
      const url = guide(key)
      const html = read(url)
      const [heading, first, second] = copy[key]
      const next = related[key]
      const small = html.match(/src="(\/assets\/website\/planning-gantt-[a-z]+-840\.webp(?:\?[^"]*)?)"/)?.[1] || asset+'-840.webp'
      const large = small.replace('-840.webp','.webp')
      const illustration = key === 'steel' ? '<figure style="margin:1rem 0"><a href="' + large + '"><img width="840" height="400" loading="lazy" decoding="async" style="display:block;width:100%;height:auto" src="' + small + '" srcset="' + small + ' 840w, ' + large + ' 1680w" sizes="(max-width: 760px) 90vw, 680px" alt="' + copy.alt + '">' + copy.enlarge + '</a></figure>' : ''
      const section = '<section id="r09" style="scroll-margin-top:7rem;overflow-wrap:anywhere"><h2>' + heading + '</h2>' + illustration + '<p>' + first + '</p><p>' + second + '</p><p>' + copy.more + ' · <a href="' + guide(next) + '#r09">' + copy[next][0] + '</a></p></section>'
      if (html.includes('id="r09"') || !html.includes('<section id="steps">') || !html.includes('<a href="#steps">')) throw Error('Unexpected guide markup ' + url)
      let updated = html.replace('<section id="steps">',section + '<section id="steps">').replace('<a href="#steps">','<a href="#r09">' + heading + '</a><a href="#steps">')
      if (key === 'steel') {
        const anchor = ['Bekijk de productieplanning voor staalbouw', 'Explore steel fabrication scheduling', 'Produktionsplanung im Stahlbau ansehen'][i]
        updated = updated.replace(/(<p><a class="" href="(?:\/(?:en|de))?\/voor-wie\/staalbouwer\/">)[^<]+<\/a>/,'$1' + anchor + '</a>')
      }
      write(url, updated)
      if (entry[key]) {
        const source = copy.prefix + entry[key]
        const page = read(source)
        if (!page.includes('</main>') || page.includes('id="r09-link"')) throw Error('Unexpected entry markup ' + source)
        const link = '<p id="r09-link" style="max-width:68ch;margin:1.5rem auto;padding:1rem;overflow-wrap:anywhere"><a style="text-decoration:underline" href="' + url + '#r09">' + heading + '</a></p>'
        write(source,page.replace('</main>',link + '</main>'))
      }
    }
  }
}
