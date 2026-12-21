// The public exercise uses the sector names and project fixtures from the website.
// It never boots the app, exchanges a demo grant or writes to a company.
import { escapeHTML as esc } from './i18n.mjs';

const copy = {
  nl: {
    jump: 'Probeer de planning zonder aanmelding',
    eyebrow: 'Zelf proberen · zonder account', title: 'Op welke dag past de klus?',
    intro: 'Maandag heeft de ploeg te veel werk. Kies een andere dag voor de taak van 8 uur. Per dag zijn er 16 uur beschikbaar.',
    sector: 'Branche', unit: 'u', days: ['Maandag', 'Dinsdag', 'Woensdag', 'Donderdag', 'Vrijdag'],
    short: ['Ma', 'Di', 'Wo', 'Do', 'Vr'], booked: 'Ingepland', moved: 'Uw taak', limit: 'Dagcapaciteit',
    over: 'uur te veel', free: 'uur vrij', full: 'Precies vol', reset: 'Opnieuw', save: 'Revisie maken',
    received: 'Wat de ploeg ziet', note: 'Fictieve gegevens. Wijzigingen blijven in dit voorbeeld.',
    request: 'Volledige demo aanvragen',
    guide: [
      ['Projectcockpit', 'Open de planning, documenten en revisies vanuit hetzelfde project. Zo blijft de juiste projectversie in beeld.'],
      ['Revisies delen', 'Deel een selectie met uw ploeg. Wijzigt u daarna de planning, dan blijft de gedeelde versie intact. Probeer het door een andere dag te kiezen en een revisie te maken.'],
      ['Planbord en dagplanning', 'Open Dagplanning via Capaciteit. Bekijk de inzet per project op de tijdlijn, in een lijst, per week of op de kalender. Voor vrij in te richten bedrijfsplanborden gelden aparte toegangsrechten.']
    ]
  },
  en: {
    jump: 'Try scheduling without signing up',
    eyebrow: 'Try it now · no account needed', title: 'Which day has room for this job?',
    intro: 'The team is overbooked on Monday. Pick another day for the 8-hour task. The team has 16 hours available each day.',
    sector: 'Industry', unit: 'h', days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
    short: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], booked: 'Scheduled', moved: 'Your task', limit: 'Daily capacity',
    over: 'hours over capacity', free: 'hours available', full: 'Fully booked', reset: 'Reset', save: 'Create revision',
    received: 'What the team sees', note: 'Sample data. Changes stay within this example.',
    request: 'Request the full demo',
    guide: [
      ['Project cockpit', 'Open the schedule, documents and revisions from the same project to keep the right version in view.'],
      ['Share revisions', 'Share a selection with your team. Their copy stays the same when you change the schedule. Try selecting a different day and creating a revision.'],
      ['Planning board and daily schedule', 'Open the daily schedule from Capacity. View assignments by project on a timeline, in a list, by week or on a calendar. Custom company boards require separate access rights.']
    ]
  },
  de: {
    jump: 'Planung ohne Anmeldung ausprobieren',
    eyebrow: 'Selbst ausprobieren · ohne Konto', title: 'An welchem Tag ist noch Zeit?',
    intro: 'Am Montag ist das Team überlastet. Wählen Sie einen anderen Tag für die Aufgabe mit 8 Stunden. Pro Tag stehen 16 Stunden zur Verfügung.',
    sector: 'Branche', unit: 'Std.', days: ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag'],
    short: ['Mo', 'Di', 'Mi', 'Do', 'Fr'], booked: 'Eingeplant', moved: 'Ihre Aufgabe', limit: 'Tageskapazität',
    over: 'Stunden zu viel', free: 'Stunden frei', full: 'Voll ausgelastet', reset: 'Zurücksetzen', save: 'Revision erstellen',
    received: 'Ansicht des Teams', note: 'Fiktive Daten. Änderungen bleiben in diesem Beispiel.',
    request: 'Vollständige Demo anfordern',
    guide: [
      ['Projektcockpit', 'Öffnen Sie Planung, Dokumente und Revisionen direkt im Projekt. So behalten Sie die richtige Version im Blick.'],
      ['Revisionen teilen', 'Teilen Sie eine Auswahl mit Ihrem Team. Spätere Änderungen lassen die geteilte Version unverändert. Wählen Sie einen anderen Tag und erstellen Sie eine Revision.'],
      ['Plantafel und Tagesplanung', 'Öffnen Sie die Tagesplanung unter Kapazität. Betrachten Sie die Einsätze je Projekt als Zeitachse, Liste, Wochenplan oder Kalender. Für frei gestaltbare betriebliche Plantafeln gelten eigene Zugriffsrechte.']
    ]
  }
};

export function renderWorkweek(content, {page, language, branches, translate}) {
  const c = copy[language];
  const branch = branches.find(item => page.path === '/voor-wie/' + item.slug + '/');
  if (branch) {
    const link = `<a class="text-link" href="/demo/?sector=${esc(branch.slug)}#werkweek">${esc(c.jump)} <span aria-hidden="true">→</span></a>`;
    return content.replace(/<p class="branch-hero-note"[^>]*>.*?<\/p>/s, text => text + link);
  }
  if (!['/', '/functies/', '/demo/'].includes(page.path)) return content;
  const options = branches.map(branch => {
    const phase = translate(branch.phases.at(-1), language);
    return `<option value="${esc(branch.slug)}" data-project="${esc(branch.projects[0])}" data-phase="${esc(phase)}">${esc(translate(branch.label, language))}</option>`;
  }).join('');
  const guide = c.guide.map(([title, detail]) =>
    `<details><summary>${esc(title)}</summary><p>${esc(detail)}</p></details>`).join('');
  const days = c.days.map((name, i) => `<button type="button" class="ww-day" data-day="${esc(name)}">
    <span>${esc(c.short[i])}</span><span class="ww-plot" aria-hidden="true"><i></i><b></b></span><strong></strong>
  </button>`).join('');
  const week = `<section class="workweek" id="werkweek" aria-labelledby="week-title" tabindex="-1">
    <div class="container ww-layout">
      <div class="ww-copy">
        <div class="eyebrow">${esc(c.eyebrow)}</div>
        <h2 id="week-title">${esc(c.title)}</h2>
        <p class="ww-intro">${esc(c.intro)}</p>
      </div>
      <div class="ww-board" data-unit="${esc(c.unit)}" data-over="${esc(c.over)}" data-free="${esc(c.free)}" data-full="${esc(c.full)}">
        <label><span>${esc(c.sector)}</span><select>${options}</select></label>
        <div class="ww-task"><strong translate="no"></strong><span></span></div>
        <div class="ww-days" role="group" aria-labelledby="week-title">${days}</div>
        <div class="ww-key"><span>${esc(c.booked)}</span><span>${esc(c.moved)}</span><span>${esc(c.limit)} · 16 ${esc(c.unit)}</span></div>
        <div class="ww-actions">
          <output aria-live="polite"></output>
          <button type="button" class="ww-reset">${esc(c.reset)}</button>
          <button type="button" class="ww-save">${esc(c.save)}</button>
        </div>
        <div class="ww-receipt" aria-live="polite"><span>${esc(c.received)}</span><strong></strong></div>
        <p class="ww-note">${esc(c.note)}</p>
      </div>
      <div class="ww-more">
        ${guide}
        <a class="text-link" href="/demo/aanvragen/">${esc(c.request)} <span aria-hidden="true">→</span></a>
      </div>
    </div>
  </section>`;
  const launch = `<a class="ww-jump" href="#werkweek">${esc(c.jump)} <span aria-hidden="true">↓</span></a>`;
  // Keep the existing purchase buttons, video link and gated request form intact.
  const insertBefore = {
    '/': '<div class="container"><div class="intro-rule">',
    '/functies/': '<section class="section surface">',
    '/demo/': '<section class="section tight demo-entry"'
  }[page.path];
  const lead = page.path === '/' ? /<p class="hero-note"[^>]*>.*?<\/p>/s : /<p class="lead"[^>]*>.*?<\/p>/s;
  if (!content.includes(insertBefore) || !lead.test(content)) {
    throw new Error('Missing workweek placement in ' + page.file);
  }
  return content.replace(insertBefore, () => week + insertBefore).replace(lead, text => text + launch)
    .replace('</head>', '<link rel="stylesheet" href="/assets/website/workweek.css?v=20261213-1"><script defer src="/assets/website/workweek.js?v=20261221-demo-choice-r13"></script></head>');
}
