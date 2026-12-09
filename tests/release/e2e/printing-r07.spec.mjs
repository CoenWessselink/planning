import {test, expect} from '@playwright/test';

import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage});

const PROJECT='r07-print-project';
test.use({viewport:{width:1440,height:960}});
async function seed(request,baseURL){
  const headers={'X-CWS-Local-User-Email':'local-admin@cws.test',Origin:new URL(baseURL).origin};
  const before=await request.get('/api/state?payload=raw-state',{headers}),version=Number(before.headers()['x-cws-version']||0),state=JSON.parse(DEFAULT_STATE_JSON);
  state.settings.tables.departments=['Engineering','Productie'].map(name=>({id:name,name,active:true}));
  state.settings.tables.employees=[{id:'e1',name:'Medewerker',dept:'Engineering',active:true,ma:8,di:8,wo:8,do:8,vr:8,za:0,zo:0}];
  state.projects.order=[PROJECT];state.projects.byId={[PROJECT]:{id:PROJECT,nr:'R07-PRINT',name:'Afdrukcontrole',client:'Controleklant',status:'Ingepland',start:'01-12-2026'}};
  state.projects.deptHours=[{projectId:PROJECT,deptId:'Engineering',hours:80},{projectId:PROJECT,deptId:'Productie',hours:80}];
  const rows=[{id:'phase',type:'summary',name:'Complete fase',level:0,department:'Engineering'}],sched={};
  for(let n=1;n<=40;n++){
    rows.push({id:`t${n}`,type:'task',name:`Werkregel ${String(n).padStart(2,'0')}`,parent:'phase',level:1,department:n%2?'Engineering':'Productie',hoursMode:'manual',manualHours:4,hours:4,colorKey:n%2?'c1':'c2'});
    sched[`t${n}`]={start:'2026-12-01',end:'2026-12-02',explicitRange:true,workdays:2};
  }
  const revision={id:'rev07',revNo:'R07',revisionDate:'2026-11-30',status:'Definitief',snapshot:{project:{...state.projects.byId[PROJECT],name:'Vastgelegde revisie'},rows:structuredClone(rows),sched:structuredClone(sched)}};
  state.ganttV2.byProject={[PROJECT]:{rows,sched,revisions:[revision]}};
  const saved=await request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(version)},data:{baseVersion:version,state}});
  expect(saved.ok(),await saved.text()).toBe(true);
}
async function open(page,app='gantt'){
  await page.goto(`/index.html?app=${app}`,{waitUntil:'domcontentloaded'});
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app',app);
  await expect.poll(()=>page.evaluate(()=>CWS.storageStatus.liveReadiness?.lightweight===true)).toBe(true);
  return page.frames().find(frame=>frame.url().includes(app==='gantt'?'laag4_gantt.html':'laag3_projecten.html'));
}
test.beforeEach(async({request,baseURL})=>seed(request,baseURL));

test('Gantt primary actions are blue; preview prints complete filtered rows and remembers paper without changing planning',async({page},testInfo)=>{
  const errors=[],writes=[];page.on('pageerror',error=>errors.push(error.message));
  const f=await open(page);await expect(f.locator('#tableRows tr[data-id]')).toHaveCount(41);
  for(const [id,label] of [['generateBtn','Genereer fasen'],['printBtn','Print'],['saveRevisionBtn','Revisie opslaan']]){
    await expect(f.locator('#'+id)).toBeVisible();await expect(f.locator('#'+id)).toHaveText(label);
    expect(await f.locator('#'+id).evaluate(node=>getComputedStyle(node).backgroundColor)).toBe('rgb(23, 107, 232)');
  }
  await f.locator('#deptSel').selectOption('Engineering');
  await f.evaluate(()=>localStorage.setItem(`cws.print.r07.${(window.CWSCompany||window.parent.CWSCompany).get().companyId}.gantt`,JSON.stringify({layout:'pages',paper:'A3',scale:'week'})));
  page.on('request',request=>{if(request.method()==='PUT'&&new URL(request.url()).pathname==='/api/state')writes.push(request.url());});
  const stateBefore=await page.evaluate(()=>JSON.stringify(CWS.getState()));
  await f.locator('#printBtn').click();await expect(f.locator('#cwsPrintDialog')).toBeVisible();await expect(f.locator('#cwsPrintConfirm')).toBeEnabled();
  await expect(f.locator('#cwsPrintStatus')).toContainText('21 regels');
  await expect(f.locator('#cwsPrint-layout')).toHaveValue('single');await expect(f.locator('#cwsPrint-layout option')).toHaveCount(1);
  expect(await f.evaluate(()=>JSON.parse(localStorage.getItem(`cws.print.r07.${(window.CWSCompany||window.parent.CWSCompany).get().companyId}.gantt`)).layout)).toBe('single');
  const preview=f.frameLocator('#cwsPrintPreview');await expect(preview.locator('body')).toContainText('Werkregel 39');await expect(preview.locator('body')).not.toContainText('Werkregel 40');
  await f.locator('#cwsPrint-scope').selectOption('all');await f.locator('#cwsPrint-department').selectOption('');await expect(f.locator('#cwsPrintStatus')).toContainText('41 regels');await expect(preview.locator('body')).toContainText('Werkregel 40');
  await f.locator('#cwsPrint-paper').selectOption('A4');await expect(f.locator('#cwsPrintStatus')).toContainText('A4 liggend');
  await expect(preview.locator('.gantt-print-page')).toHaveCount(1);
  await expect(preview.locator('svg[data-print-layout="single"]')).toHaveCount(1);
  await expect(preview.locator('[data-print-cell="name"]')).toHaveCount(41);
  await expect(preview.locator('svg')).toHaveAttribute('data-range-start','2026-11-17');await expect(preview.locator('svg')).toHaveAttribute('data-range-end','2026-12-16');
  await expect(f.locator('#cwsPrintStatus')).toContainText('1 planningsblad');await expect(f.locator('#cwsPrintStatus')).toContainText('17-11-2026 t/m 16-12-2026');
  await expect(preview.locator('body')).toContainText('Werkregel 40');
  await page.screenshot({path:testInfo.outputPath('gantt-print-preview-r07.png')});
  await f.locator('#cwsPrintConfirm').click();await expect(f.locator('#cwsPrintStatus')).toHaveText('Afdrukvenster geopend');
  const outputHtml=await f.locator('#cwsGanttPrintFrame').evaluate(frame=>frame.contentDocument.documentElement.outerHTML);
  const printed=await page.context().newPage();await printed.setContent(outputHtml);await printed.emulateMedia({media:'print'});await printed.evaluate(()=>document.fonts.ready);
  const bounds=await printed.evaluate(()=>{const svg=document.querySelector('svg');return [...svg.querySelectorAll('text,rect,line,polygon,path[data-dependency]')].filter(node=>{const box=node.getBBox();return box.x<-.05||box.y<-.05||box.x+box.width>420.05||box.y+box.height>297.05;}).map(node=>node.outerHTML.slice(0,160));});expect(bounds).toEqual([]);
  const pdf=await printed.pdf({preferCSSPageSize:true,printBackground:true});expect((pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)||[])).toHaveLength(1);
  await testInfo.attach('gantt-41-regels-A4-een-pagina.pdf',{body:pdf,contentType:'application/pdf'});await printed.close();
  await f.getByRole('button',{name:'Afdrukvoorbeeld sluiten'}).click();await f.locator('#printBtn').click();await expect(f.locator('#cwsPrint-paper')).toHaveValue('A4');
  await expect(f.locator('#cwsPrint-scope')).toHaveValue('current');
  await f.getByRole('button',{name:'Annuleren',exact:true}).click();
  expect(await page.evaluate(()=>JSON.stringify(CWS.getState()))).toBe(stateBefore);expect(writes).toEqual([]);expect(errors).toEqual([]);
});

test('revision print keeps the chosen historical project and revision with all rows',async({page})=>{
  const f=await open(page);
  await f.locator('.r02-menu>summary').filter({hasText:'Revisies'}).click();await f.locator('#revisionsBtn').click();
  await f.locator('[data-rev="rev07"]').getByRole('button',{name:'Bekijken',exact:true}).click();
  await expect(f.locator('#saveRevisionBtn')).toBeDisabled();await expect(f.locator('#generateBtn')).toBeDisabled();await expect(f.locator('#printBtn')).toBeEnabled();
  await f.locator('#printBtn').click();await expect(f.locator('#cwsPrintConfirm')).toBeEnabled();
  await expect(f.locator('#cwsPrintDialog')).toContainText('Revisie R07');
  const preview=f.frameLocator('#cwsPrintPreview');await expect(preview.locator('body')).toContainText('Vastgelegde revisie');await expect(preview.locator('body')).toContainText('Revisie R07');await expect(preview.locator('body')).toContainText('Werkregel 40');
  await expect(preview.locator('.gantt-print-page')).toHaveCount(1);await expect(preview.locator('[data-print-cell="name"]')).toHaveCount(41);
  await expect(preview.locator('svg')).toHaveAttribute('data-range-start','2026-11-17');await expect(preview.locator('svg')).toHaveAttribute('data-range-end','2026-12-16');
});

test('project report uses the same preview workflow and real A4 portrait settings',async({page},testInfo)=>{
  const f=await open(page,'projecten');
  await f.getByRole('button',{name:'Print A3',exact:true}).click();await expect(f.locator('#cwsPrintDialog')).toBeVisible();
  await f.locator('#cwsPrint-paper').selectOption('A4');await f.locator('#cwsPrint-orientation').selectOption('portrait');await expect(f.locator('#cwsPrintConfirm')).toBeEnabled();
  await expect(f.frameLocator('#cwsPrintPreview').locator('body')).toContainText('Afdrukcontrole');
  expect(await f.locator('#cwsPrintPreview').getAttribute('srcdoc')).toContain('size: A4 portrait');
  await page.screenshot({path:testInfo.outputPath('project-print-preview-r07.png')});
});
