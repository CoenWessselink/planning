import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read = file => fs.readFileSync(new URL('../../../' + file, import.meta.url), 'utf8');
const catalog = {};
for (const file of ['js/core/locale-catalog.js', 'js/core/dayplanning_locale.js']) vm.runInNewContext(read(file), { window: { CWSLocale: { register(entries) { Object.assign(catalog, entries); } } } });
function languageContext(language) {
  const document = { documentElement: { lang: 'nl' }, cookie: '', readyState: 'loading', querySelectorAll: () => [], querySelector: () => null, addEventListener() {} };
  const context = { document, location: new URL('https://app.cws-planning.com/?lang=' + language), localStorage: { getItem: () => null, setItem() {} }, history: { state: null, replaceState() {} }, URL, Intl, CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options.detail; } }, addEventListener() {}, dispatchEvent() {} };
  context.window = context; vm.createContext(context);
  for (const file of ['js/core/locale.js', 'js/core/locale-catalog.js', 'js/core/dayplanning_locale.js', 'js/core/dayplanning_model.js']) vm.runInContext(read(file), context);
  return context;
}
test('new authored dialog, board and shared-work labels have English and German catalog entries', () => {
  const labels = new Set(['Uurdetail', 'Dag · 4 weken', 'Week · 16 weken', 'Maand · 1 jaar', 'Rooster beschikbaar', 'Nog toe te wijzen', 'Project / werk', 'Datum / tijd', 'Details / benodigdheden', 'Actuele planning bevestigen', 'Machine', 'Materieel', 'Gereedschap', 'Voertuig', 'Werkplek', 'Ruimte', 'Materiaal', 'Verbruiksmiddel', 'Document', 'Dienst', 'Extern', 'Medewerker', 'Ploeg']);
  for (const file of ['js/core/dayplanning_board.js', 'js/core/dayplanning_dialogs.js', 'js/portal/planning-share.js','js/core/smart-import.js','js/core/smart-import-images.js','js/core/planboard-work.js','js/core/project-split.js','js/core/planboard-presentation.js','js/core/planboard-source-sharing.js']) {
    for (const match of read(file).matchAll(/\b(?:t|field|button|dialog|action|modal)\(\s*(['"])((?:\\.|(?!\1)[\s\S])*?)\1/g)) if (/[A-Za-z]/.test(match[2])) labels.add(match[2].replace(/\\'/g, "'").replace(/\\"/g, '"'));
  }
  for(const label of ['Bron kiezen','Gegevens koppelen','Voorbeeld controleren','Import bevestigen','Projecttaken','Medewerkers en middelen','Vrij planbord','Tijd links','Tijd boven','Lijst tonen','Planning tonen','Tijd niet ingesteld','Planning met tijd links','Werkitem naar voren','Werkitem naar achteren','Toegewezen mensuren','Nog te verdelen','Project / werkitem','Toegewezen','In behandeling','Wacht op informatie','Geblokkeerd','Gedeeltelijk ingepland','Volledig ingepland','Uren niet ingesteld','Geldt voor alle werkitems van dit project','Alleen dit werkitem','Vrij veld','Gegevensveld','Tekst','Getal','Keuzelijst','Eigen kolom beheren','Eigen kolom toevoegen','Alle werkitems van hetzelfde project tonen dezelfde vrije projectwaarde.','Ieder werkitem bewaart zijn eigen vrije waarde.','Het veld toont de gekozen actuele bron; de kolomnaam verandert de bron niet.','Bestaande datum, inzet, voortgang of vergrendeling blijft bij het bronproject.','Stel de taakuren eerst expliciet in.','Bestaande inzet of gereed werk blijft bij het bronproject.','Stel de werkitemuren eerst expliciet in.','Bestaande losse datumboekingen blijven gereserveerd.'])labels.add(label);
  const model={};vm.runInNewContext(read('js/core/smart-import-model.js'),model);for(const field of model.CWSSmartImportModel.fields)labels.add(field.label);
  for(const match of read('js/core/project-split-model.js').matchAll(/fail\('[A-Z_]+','([^']+)'\)/g))labels.add(match[1]);
  const codes=read('js/core/smart-import.js').match(/const codes=(\{[^\n]+\});/)[1];for(const label of Object.values(vm.runInNewContext('('+codes+')')))labels.add(label);
  for(const match of read('js/core/smart-import.js').matchAll(/Object.assign\(codes,(\{[^\n]+\})\)/g))for(const label of Object.values(vm.runInNewContext('('+match[1]+')')))labels.add(label);
  const periods=read('js/core/dayplanning_board.js').match(/const periodLabels=(\{[^\n]+\});/)[1];for(const label of Object.values(vm.runInNewContext('('+periods+')')))labels.add(label);
  for(const label of ['Engineering','Werkplaats','Montage','Startindelingen','Mijn weergaven'])labels.add(label);
  assert.deepEqual([...labels].flatMap(label=>['en','de'].filter(language=>typeof catalog[label]?.[language]!=='string').map(language=>language+': '+label)),[]);
});
test('dynamic availability messages are localized while customer names and requirement names stay exact', () => {
  for (const language of ['en', 'de']) {
    const env = languageContext(language), M = env.CWS_DayPlanningModel;
    const state = { projects: { byId: { P1: { name: 'Projecten' } } }, settings: { tables: { departments: [{ id: 'D1', name: 'Production' }] } }, resources: { byId: { R1: { id: 'R1', name: 'Opslaan', type: 'employee', departmentId: 'D1', daily: 8, workIntervals: [{ start: '07:00', end: '15:00' }], absences: [{ date: '2026-12-07', startTime: '08:00', endTime: '09:00' }] } } }, planningAssignments: [] };
    const item = { id: 'A1', projectId: 'P1', title: 'Annuleren', departmentId: 'D1', date: '2026-12-07', startTime: '07:00', endTime: '09:00', hours: 2, requiredPeople: 1, employeeIds: ['R1'], resourceBookings: [], requirements: [{ id: 'Q1', type: 'drawing', label: 'Tekening', status: 'pending' }, { id: 'Q2', type: 'other', label: 'Opslaan', status: 'pending' }] };
    const before = JSON.stringify({ state, item }), result = M.validate(state, [item]);
    assert.equal(result.errors.find(row => row.code === 'RESOURCE_BLOCKED').message, language === 'en' ? 'Opslaan is unavailable during this time slot due to maintenance or absence.' : 'Opslaan ist in diesem Zeitfenster wegen Wartung oder Abwesenheit nicht verfügbar.');
    assert.equal(result.warnings.filter(row => row.code === 'REQUIREMENT_PENDING').length, 2);
    assert.ok(result.warnings.some(row => row.message === (language === 'en' ? 'Tekening: not yet confirmed.' : 'Tekening: noch nicht bestätigt.')));
    assert.equal(JSON.stringify({ state, item }), before);
    assert.deepEqual(Array.from(env.CWSLocale.missing()), []);
  }
});
