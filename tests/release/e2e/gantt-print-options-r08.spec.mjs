import {expectPrintBounds} from '../helpers/gantt-print-bounds.mjs';
import {test,expect} from '@playwright/test';

import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage});

const PROJECT='r08-gantt-print';
async function seed(request,baseURL){
  const headers={'X-CWS-Local-User-Email':'local-admin@cws.test',Origin:new URL(baseURL).origin},response=await request.get('/api/state?payload=raw-state',{headers}),version=Number(response.headers()['x-cws-version']||0),state=JSON.parse(DEFAULT_STATE_JSON);
  state.settings.tables.departments=[{id:'D1',name:'Engineering',code:'ENG',active:true},{id:'D2',name:'Productie',code:'PRO',active:true},{id:'D3',name:'Andere afdeling',active:true}];
  state.settings.deletedDepartments=[{id:'OLD',name:'Verwijderde afdeling R08'}];
  state.resources={order:['R1','R2'],byId:{R1:{id:'R1',name:'Eerste resource',dept:'D1',daily:8},R2:{id:'R2',name:'Tweede resource',dept:'D1',daily:8}}};
  state.projects={order:[PROJECT],byId:{[PROJECT]:{id:PROJECT,nr:'R08',name:'Afdelingenplanning',client:'Controleklant',status:'Ingepland',start:'01-12-2026'}},deptHours:[]};
  const task=(id,name,department,resourceId,parent,level)=>({id,name,department,resourceId,parent,level,type:'task',hoursMode:'manual',manualHours:7,hours:7,colorKey:'c1'});
  const rows=[{id:'PH',name:'Hoofdfase',type:'summary',level:0,department:'D3'},{id:'SUB',name:'Tekenfase',type:'summary',level:1,parent:'PH',department:'D3'},task('E1','Eerste tekenwerk','D1','R1','SUB',2),task('E2','Tweede tekenwerk','D1','R2','SUB',2),task('P1','Productietaak','D2','R1','PH',1),task('N1','Historische taak','OLD','','PH',1)];
  const sched={E1:{start:'2026-12-01',end:'2026-12-05',explicitRange:true,workdays:4},E2:{start:'2027-02-01',end:'2027-02-05',explicitRange:true,workdays:5},P1:{start:'2027-05-03',end:'2027-05-07',explicitRange:true,workdays:5},N1:{start:'2027-07-01',end:'2027-07-02',explicitRange:true,workdays:2}};
  const historical=structuredClone(sched);historical.E1={start:'2025-03-03',end:'2025-03-07',explicitRange:true,workdays:5};historical.E2={start:'2025-04-01',end:'2025-04-04',explicitRange:true,workdays:4};historical.P1={start:'2025-06-02',end:'2025-06-06',explicitRange:true,workdays:5};historical.N1={start:'2025-08-01',end:'2025-08-02',explicitRange:true,workdays:1};
  state.ganttV2.byProject={[PROJECT]:{rows,sched,revisions:[{id:'rev08',revNo:'R08',revisionDate:'2025-02-20',status:'Definitief',snapshot:{project:{...state.projects.byId[PROJECT],name:'Vastgelegde afdelingplanning'},rows:structuredClone(rows),sched:historical}}]}};
  const saved=await request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(version)},data:{baseVersion:version,state}});expect(saved.ok(),await saved.text()).toBe(true);
}
async function open(page){
  await page.addInitScript(()=>{window.print=()=>{window.top.__r08NativePrints=(window.top.__r08NativePrints||0)+1;};});
  await page.goto('/index.html?app=gantt',{waitUntil:'domcontentloaded'});await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  const f=page.frameLocator('#appFrame');await expect(f.locator('#tableRows tr[data-id]')).toHaveCount(6);
  await expect.poll(()=>page.evaluate(()=>CWS.storageStatus.liveReadiness?.lightweight===true)).toBe(true);
  const frame=await (await page.locator('#appFrame').elementHandle()).contentFrame();return {f,frame};
}
async function ready(f){await expect(f.locator('#cwsPrintDialog')).toBeVisible();await expect(f.locator('#cwsPrintConfirm')).toBeEnabled();}
async function close(f){await f.getByRole('button',{name:'Afdrukvoorbeeld sluiten'}).click();}
test.use({viewport:{width:1440,height:960}});
test.beforeEach(async({request,baseURL})=>seed(request,baseURL));

test('Gantt prints complete task titles and one swatch per department across phase colours',async({page},info)=>{
  const {frame}=await open(page);
  const names=['Contract en constructiestukken beoordelen','Eindcontrole en certificatenboek opleveren','Staalconstructie en windverband monteren','Levering & montage van een lange wand <fase 2>','Constructiewerkplaatsonderdeelnummer1234567890'];
  const output=await page.context().newPage();
  for(const paper of ['A4','A3','A0']){
    const html=await frame.evaluate(({paper,names})=>{
      const api=CWS_BWS_A3_PRINT,model=api.buildPrintModel();
      model.rows=names.map((name,i)=>({...model.rows[2],id:'n'+i,dept:'Werkplaats',name,color:i%2?'#176be8':'#aa5500'}));
      model.dependencies=[];
      return api.buildPrintHtml(model,{paper,scale:'week'});
    },{paper,names});
    await output.setContent(html);
    await output.evaluate(()=>document.fonts.ready);
    await expect(output.locator('[data-print-legend]')).toHaveText(['Werkplaats']);
    const cells=output.locator('[data-print-cell="name"]');
    await expect(cells).toHaveText(names);
    await expect(cells.locator('tspan')).toHaveCount(0);
    await expect(output.locator('[data-print-header]')).toHaveText(['Regel','Naam','Bouwkundig','Resource','Dagen']);
    const numbers=output.locator('[data-print-cell="number"]');
    expect(await numbers.evaluateAll(nodes=>nodes.every(n=>n.textContent===n.dataset.fullText))).toBe(true);
    const overflow=await cells.evaluateAll(nodes=>nodes.filter(node=>{
      const box=node.getBBox(),mid=Number(node.getAttribute('y'));
      const h=Number(node.ownerSVGElement.querySelector('rect[stroke="#555"]').getAttribute('height'));
      return box.width>Number(node.dataset.cellWidth)+.05||box.y<mid-h/2||box.y+box.height>mid+h/2;
    }).map(n=>n.textContent));
    expect(overflow).toEqual([]);
    await output.pdf({preferCSSPageSize:true,printBackground:true,path:info.outputPath('full-task-names-'+paper+'.pdf')});
  }
  await output.close();
});

test('department and other filters independently update the pinned Gantt preview, exact range and one-page output',async({page},testInfo)=>{
  const {f,frame}=await open(page),writes=[],errors=[];page.on('pageerror',error=>errors.push(error.message));page.on('request',r=>{if(r.method()==='PUT'&&new URL(r.url()).pathname==='/api/state')writes.push(r.url());});
  const before=await page.evaluate(()=>JSON.stringify(CWS.getState()));
  await f.locator('#deptSel').selectOption('D1');await f.locator('#resourceSel').selectOption('R1');await f.locator('#printBtn').click();await ready(f);
  await expect(f.locator('#cwsPrint-department')).toHaveValue('D1');await expect(f.locator('#cwsPrint-department option')).toHaveText(['Alle afdelingen','Engineering','Productie','Zonder afdeling']);
  const preview=f.frameLocator('#cwsPrintPreview');await expect(preview.locator('[data-print-cell="name"]')).toHaveCount(3);await expect(preview.locator('body')).toContainText('Hoofdfase');await expect(preview.locator('body')).toContainText('Tekenfase');await expect(preview.locator('body')).not.toContainText('Tweede tekenwerk');
  await expectPrintBounds(preview,'2026-12-01','2026-12-05');
  await f.locator('#cwsPrint-scope').selectOption('all');await expect(preview.locator('[data-print-cell="name"]')).toHaveCount(4);await expect(f.locator('#cwsPrint-department')).toHaveValue('D1');await expectPrintBounds(preview,'2026-12-01','2027-02-05');
  await f.locator('#cwsPrint-department').selectOption('D2');await expect(preview.locator('[data-print-cell="name"]')).toHaveCount(2);await expectPrintBounds(preview,'2027-05-03','2027-05-07');
  await expect(f.locator('#cwsPrintDescription')).toContainText('Productie');await expect(f.locator('#cwsPrintDescription')).toContainText('Alle projectregels');await expect(f.locator('#cwsPrint-layout')).toHaveValue('single');
  await f.locator('#cwsPrint-paper').selectOption('A4');await expect(f.locator('#cwsPrintStatus')).toContainText('A4 liggend');expect(await page.evaluate(()=>window.__r08NativePrints||0)).toBe(0);await expect(f.locator('#cwsGanttPrintFrame')).toHaveCount(0);
  await page.screenshot({path:testInfo.outputPath('gantt-department-preview-r08.png')});
  await f.locator('#cwsPrintConfirm').click();await expect(f.locator('#cwsPrintStatus')).toHaveText('Afdrukvenster geopend');
  const output=await page.context().newPage(),html=await f.locator('#cwsGanttPrintFrame').evaluate(el=>el.contentDocument.documentElement.outerHTML);await output.setContent(html);await output.emulateMedia({media:'print'});await output.evaluate(()=>document.fonts.ready);
  const pdf=await output.pdf({preferCSSPageSize:true,printBackground:true});expect((pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)||[])).toHaveLength(1);await testInfo.attach('gantt-afdeling-A4-een-pagina.pdf',{body:pdf,contentType:'application/pdf'});await output.close();await close(f);
  await f.locator('#printBtn').click();await ready(f);await expect(f.locator('#cwsPrint-department')).toHaveValue('D1');await expect(f.locator('#cwsPrint-scope')).toHaveValue('current');await close(f);
  expect(await page.evaluate(()=>JSON.stringify(CWS.getState()))).toBe(before);expect(writes).toEqual([]);expect(errors).toEqual([]);
});

test('toolbar, menu, context, legacy API and revision print all open the same dialog without automatic printing',async({page})=>{
  const {f,frame}=await open(page);
  await f.locator('#printBtn').click();await ready(f);await close(f);
  await f.locator('.r02-menu>summary').filter({hasText:'Uitvoer'}).click();await f.getByRole('button',{name:'Gantt print / PDF',exact:true}).click();await ready(f);await close(f);
  await f.locator('#chartPane').click({button:'right',position:{x:10,y:15}});await f.locator('[data-ctx-action="print"]').click();await ready(f);await expect(f.locator('#ganttContextMenu')).not.toBeVisible();await close(f);
  await frame.evaluate(()=>CWS_BWS_A3_PRINT.printCurrentProject());await ready(f);await close(f);
  await f.locator('.r02-menu>summary').filter({hasText:'Revisies'}).click();await f.locator('#revisionsBtn').click();await f.locator('[data-rev="rev08"]').getByRole('button',{name:'Print',exact:true}).click();await ready(f);
  await f.locator('#cwsPrint-department').selectOption('D2');await expect(f.locator('#cwsPrintDescription')).toContainText('Vastgelegde afdelingplanning');await expect(f.locator('#cwsPrintDescription')).toContainText('Revisie R08');
  const preview=f.frameLocator('#cwsPrintPreview');await expectPrintBounds(preview,'2025-06-02','2025-06-06');await expect(preview.locator('.gantt-print-page')).toHaveCount(1);
  expect(await page.evaluate(()=>window.__r08NativePrints||0)).toBe(0);await expect(f.locator('#cwsGanttPrintFrame')).toHaveCount(0);
});

test('deleted department names stay out of current Gantt controls and print while historical tasks and hours remain',async({page})=>{
  const {f}=await open(page),before=await page.evaluate(()=>JSON.stringify(CWS.getState().ganttV2.byProject['r08-gantt-print']));
  await f.locator('#columnsBtn').click();await f.locator('#modalBody input[data-col="department"]').check();await f.locator('#modalSave').click();
  await expect(f.locator('#tableRows tr[data-id="N1"] .dept-select option:checked')).toHaveText('Zonder afdeling');
  await expect(f.locator('body')).not.toContainText('Verwijderde afdeling R08');
  await f.locator('#printBtn').click();await ready(f);await f.locator('#cwsPrint-department').selectOption('__unassigned__');
  const preview=f.frameLocator('#cwsPrintPreview');await expect(preview.locator('[data-print-cell="name"]')).toHaveCount(2);await expect(preview.locator('body')).toContainText('Historische taak');await expect(preview.locator('body')).toContainText('Zonder afdeling');await expect(preview.locator('body')).not.toContainText('Verwijderde afdeling R08');
  await expectPrintBounds(preview,'2027-07-01','2027-07-02');
  expect(await page.evaluate(()=>JSON.stringify(CWS.getState().ganttV2.byProject['r08-gantt-print']))).toBe(before);
  expect(await page.evaluate(()=>CWS.getState().ganttV2.byProject['r08-gantt-print'].rows.find(row=>row.id==='N1').manualHours)).toBe(7);
});

test('long Gantt on A3 shows every date and week on both axes with a week free beyond the printed labels',async({page},info)=>{
  const {frame}=await open(page);
  const output=await page.context().newPage();
  await output.emulateMedia({media:'print'});
  const before='Opdrachtgever en tekenbureau',after='Eindcontrole en certificatenboek opleveren';
  for(const scale of ['day','week']){
    const html=await frame.evaluate(({scale,before,after})=>{
      const api=CWS_BWS_A3_PRINT,model=api.buildPrintModel({scope:'all'});
      const first=model.rows.find(r=>r.id==='E1'),last=model.rows.find(r=>r.id==='N1');
      first.labels.before=before;
      last.labels={inside:'2 d',after,before:''};
      last.name=after;
      return api.buildPrintHtml(model,{paper:'A3',scale});
    },{scale,before,after});
    await output.setContent(html);
    await output.evaluate(()=>document.fonts.ready);
    await expectPrintBounds(output,'2026-12-01','2027-07-02');
    await expect(output.locator('[data-label-before][data-row-id=E1]')).toHaveText(before);
    await expect(output.locator('[data-label-after][data-row-id=N1]')).toHaveText(after);
    const axis=await output.locator('svg').evaluate(svg=>{
      const start=Date.parse(svg.dataset.rangeStart),end=Date.parse(svg.dataset.rangeEnd);
      const days=(end-start)/86400000+1,first=new Date(start).getUTCDay()||7;
      const weeks=Math.ceil((first-1+days)/7);
      const count=kind=>svg.querySelectorAll('[data-print-calendar="'+kind+'"]').length;
      return {days,weeks,day:count('day'),weekday:count('weekday'),week:count('week'),weekStart:count('week-start')};
    });
    expect(axis.week).toBe(2*axis.weeks);
    if(scale==='day'){
      expect(axis.day).toBe(2*axis.days);
      expect(axis.weekday).toBe(2*axis.days);
    }else expect(axis.weekStart).toBe(2*axis.weeks);
    const pdf=await output.pdf({preferCSSPageSize:true,printBackground:true});
    expect(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)).toHaveLength(1);
    await info.attach('gantt-A3-'+scale+'.pdf',{body:pdf,contentType:'application/pdf'});
  }
  await output.close();
});
