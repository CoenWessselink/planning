import { test, expect } from '@playwright/test';
import { DEFAULT_STATE_JSON } from '../../../functions/api/_shared.js';

const projectId = 'NL-26-01';
function exampleProject(){
  const state = JSON.parse(DEFAULT_STATE_JSON);
  const departments = [
    ['EX','Extern','#2f6fbd'], ['TE','Tekenwerk','#164679'], ['EN','Engineering','#176be8'],
    ['WB','Voorbereiding','#0e7490'], ['PR','Productie','#117465'], ['CO','Conservering','#325a86'], ['MO','Montage','#0c7981']
  ].map(([id,name,color]) => ({id, name, color, active:true}));
  state.settings.tables.departments = departments;
  state.departments = { order: departments.map(d => d.id), byId: Object.fromEntries(departments.map(d => [d.id,d])) };
  const resources = departments.map(d => ({ id:'R'+d.id, name:d.id==='EX'?'Opdrachtgever':'Team ' + d.name, dept:d.id, daily:8 }));
  state.resources = { order:resources.map(r=>r.id), byId:Object.fromEntries(resources.map(r => [r.id, r])) };
  const project = { id:projectId, nr:projectId, name:'Voorbeeldproject · Werkplaats Noord', client:'Demo Bouwgroep', status:'Ingepland', start:'30-11-2026' };
  state.projects = { order:[projectId], byId:{[projectId]:project}, deptHours:[] };
  state.ui = { ...state.ui, lastApp:'gantt', selectedProjectId:projectId };
  const rows = [{ id:'F1', name:'Hal 1', type:'summary', level:0, department:'EX' }];
  const sched = {};
  for (const [name,department,start,end,workdays] of [
    ['Uitgangspunten ontvangen', 'EX', '2026-11-30', '2026-12-04', 5],
    ['Detailberekeningen', 'TE', '2026-12-07', '2026-12-18', 10],
    ['Model controleren', 'EN', '2026-12-21', '2026-12-24', 4],
    ['Terugkoppeling klant', 'EX', '2027-01-04', '2027-01-08', 5],
    ['Definitief ontwerp', 'EN', '2027-01-11', '2027-01-22', 10],
    ['Vrijgave ontwerp', 'EX', '2027-01-25', '2027-01-29', 5],
    ['Werkplaatstekeningen', 'WB', '2027-02-01', '2027-02-05', 5],
    ['Samenstellen liggers', 'PR', '2027-02-08', '2027-03-19', 30],
    ['Coating aanbrengen', 'CO', '2027-03-22', '2027-04-09', 15],
    ['Montage', 'MO', '2027-04-12', '2027-04-23', 10],
    ['Keuring', 'MO', '2027-04-26', '2027-04-30', 5]
  ]) {
    const id = 'T'+rows.length, colorKey = departments.find(d=>d.id===department).color;
    rows.push({ id, name, department, resourceId:'R'+department, type:'task', parent:'F1', level:1, hoursMode:'manual', manualHours:workdays*8, hours:workdays*8, colorKey });
    sched[id] = { start,end,explicitRange:true,workdays };
  }
  state.ganttV2.byProject = { [projectId]:{ rows,sched,revisions:[] } };
  return state;
}

test('Gantt-lezer kan een taak inzien en alle twaalf regels op één liggend A3 afdrukken', async ({ browser, request, baseURL }, testInfo) => {
  const admin = 'local-admin@cws.test';
  const email = 'reader-' + crypto.randomUUID() + '@cws.test';
  const headers = { Origin: new URL(baseURL).origin, 'X-CWS-Local-User-Email': admin };
  const creation = await request.post('/api/platform', { headers, data: {
    name: 'CWS Planning · Proefdruk', ownerEmail: admin, status: 'active'
  } });
  expect(creation.status(), await creation.text()).toBe(201);
  const { company: { id } } = await creation.json();
  const scoped = { ...headers, 'X-CWS-Company': id, Cookie: 'cws_company=' + id };
  const initial = await request.get('/api/state?payload=raw-state', { headers: scoped });
  expect(initial.ok()).toBe(true);
  const saved = await request.put('/api/state', { headers: scoped, data: {
    state: exampleProject(), baseVersion: Number(initial.headers()['x-cws-version'])
  } });
  expect(saved.ok(), await saved.text()).toBe(true);
  const viewer = await request.put('/api/users', { headers: scoped, data: { email, role: 'viewer', active: true, displayName: 'Lezer' } });
  expect(viewer.ok(), await viewer.text()).toBe(true);
  const context = await browser.newContext({ baseURL, viewport: { width: 1720, height: 1100 }, extraHTTPHeaders: { 'X-CWS-Local-User-Email': email } });
  try {
    const company = await context.request.post('/api/companies', { headers: { Origin: headers.Origin }, data: { action: 'select', companyId: id } });
    expect(company.ok(), await company.text()).toBe(true);
    const page = await context.newPage(), writes=[], errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('request',req=>{ if(req.method()==='PUT' && new URL(req.url()).pathname==='/api/state') writes.push(req.url()); });
    await page.addInitScript(()=>{
      window.print=()=>{};
      localStorage.setItem('cws.gantt.barLabels.v25', JSON.stringify({ before:['resource'], inside:['duration'], after:['name','progress'] }));
    });
    await page.goto('/index.html?app=gantt');
    const f = page.frameLocator('#appFrame');
    const rows = f.locator('#tableRows tr[data-id]');
    await expect(rows).toHaveCount(12);
    await expect(page.locator('#globalUndo')).toBeHidden();
    await expect(page.locator('#globalRedo')).toBeHidden();
    await page.screenshot({path:testInfo.outputPath('gantt-lezer.png')});
    await expect(f.locator('#tableRows [data-k]:enabled')).toHaveCount(0);
    await expect(f.locator('#newProject')).toBeHidden();
    await expect(f.locator('#mobileNewProject')).toBeHidden();
    await expect(f.locator('#addTaskBtn:visible,#addPhaseBtn:visible,#saveRevisionBtn:visible')).toHaveCount(0);
    await expect(f.locator('.r02-menu>summary').filter({ hasText:'Taken & fasen' })).toBeHidden();
    await expect(rows.nth(1)).toHaveAttribute('draggable', 'false');
    await expect(f.locator('.row-actions:visible,.bar .handle:visible,#undoBtn:visible,#redoBtn:visible')).toHaveCount(0);
    await rows.nth(1).locator('.r02-row-menu').click();
    await expect(f.locator('#bulkClearBtn')).toBeVisible();
    await expect(f.locator('#r02Bulk :disabled:visible')).toHaveCount(0);
    await expect(f.locator('[data-ctx-action]:visible')).toHaveCount(1);
    await f.locator('[data-ctx-action=open]').click();
    await expect(f.locator('#modalSave')).toHaveText('Sluiten');
    await expect(f.locator('#modalBody :is(input,select,textarea):enabled')).toHaveCount(0);
    await f.locator('#modalSave').click();
    const box = await rows.nth(1).locator('[data-k=name]').boundingBox();
    await page.mouse.click(box.x + box.width/2, box.y + box.height/2, {button:'right'});
    await expect(f.locator('[data-ctx-action=open]')).toBeVisible();
    await page.keyboard.press('Escape');
    await f.locator('#printBtn').click();
    await expect(f.locator('#cwsPrintConfirm')).toBeEnabled();
    await f.locator('#cwsPrint-paper').selectOption('A3');
    await f.locator('#cwsPrint-scale').selectOption('week');
    const preview = f.frameLocator('#cwsPrintPreview');
    await expect(preview.locator('[data-print-cell="name"]')).toHaveCount(12);
    await expect(preview.locator('[data-task-bar]')).toHaveCount(11);
    await expect(preview.locator('svg')).toHaveAttribute('data-range-start','2026-11-16');
    await expect(preview.locator('svg')).toHaveAttribute('data-range-end','2027-05-14');
    await expect(preview.locator('[data-print-cell="name"]').last()).toHaveText('Keuring');
    expect(await preview.locator('[data-print-cell="name"]').last().evaluate(node=>node.getComputedTextLength())).toBeGreaterThan(0);
    await expect(preview.locator('[data-print-calendar=week]').first()).toHaveText('W47');
    await expect(preview.locator('[data-print-calendar=week]').last()).toHaveText('W19');
    await expect(preview.locator('svg')).toContainText('Legenda');
    await page.screenshot({path:testInfo.outputPath('gantt-lezer-afdruk.png')});
    await f.locator('#cwsPrintConfirm').click();
    await expect(f.locator('#cwsPrintStatus')).toHaveText('Afdrukvenster geopend');
    const output=await context.newPage();
    const html=await f.locator('#cwsGanttPrintFrame').evaluate(el=>el.contentDocument.documentElement.outerHTML);
    await output.setContent('<!doctype html>'+html);
    await output.emulateMedia({media:'print'});
    const pdf=await output.pdf({preferCSSPageSize:true,printBackground:true,path:testInfo.outputPath('CWS-91003-Gantt-proefdruk.pdf')});
    expect((pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)||[])).toHaveLength(1);
    expect(writes).toEqual([]);
    expect(errors).toEqual([]);
  } finally { await context.close(); }
});
