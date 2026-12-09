import {test,expect} from '@playwright/test';

import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage});

const auth={'X-CWS-Local-User-Email':'local-admin@cws.test'};
async function snapshot(request){
  const response=await request.get('/api/state?payload=raw-state',{headers:auth});
  expect(response.ok()).toBe(true);
  return {version:Number(response.headers()['x-cws-version']),state:await response.json()};
}
async function seed(request,baseURL){
  expect(['localhost','127.0.0.1','[::1]']).toContain(new URL(baseURL).hostname);
  const before=await snapshot(request),state=JSON.parse(DEFAULT_STATE_JSON);
  const department={id:'D',name:'Afdeling',active:true,color:'#548235'};
  state.settings.tables.departments=[department];state.departments={order:['D'],byId:{D:department}};
  state.settings.calendar={workweek:{1:true,2:true,3:true,4:true,5:true,6:false,7:false},overrides:{}};
  state.projects={order:['P'],byId:{P:{id:'P',nr:'T-01',name:'Opslaan',client:'Projecten',status:'Ingepland',start:'01-12-2026',needHours:24,deptHours:{D:24}}},deptHours:[]};
  state.ganttV2={byProject:{P:{rows:[
    {id:'PH',name:'Kalender',type:'summary',level:0,parent:'',department:'D'},
    {id:'A',name:'Projecten',type:'task',level:1,parent:'PH',department:'D',barShape:'capsule',status:'Gereed',progress:100,hoursMode:'manual',manualHours:8,hours:8,colorKey:'c1'},
    {id:'B',name:'Opslaan',type:'task',level:1,parent:'PH',department:'D',predecessor:'AFS',status:'In uitvoering',progress:25,hoursMode:'manual',manualHours:16,hours:16,colorKey:'c2'}
  ],sched:{A:{start:'2026-12-01',end:'2026-12-01',workdays:1,explicitRange:true},B:{start:'2026-12-02',end:'2026-12-03',workdays:2,explicitRange:true}}}},ui:{projectId:'P'}};
  state.templates={activeTaskSetId:'TPL',taskSets:[{id:'TPL',name:'Opslaan',phases:[{id:'TPH',name:'Kalender',tasks:[{id:'TA',name:'Projecten',dept:'D',days:1,hours:8,barShape:'capsule',predecessorExplicit:true},{id:'TB',name:'Opslaan',dept:'D',days:1,hours:8,pred:'TAFS+1'}]}]}]};
  const response=await request.put('/api/state',{headers:{...auth,Origin:new URL(baseURL).origin,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(before.version)},data:{baseVersion:before.version,state}});
  expect(response.ok(),await response.text()).toBe(true);
}
async function open(page,app,lang){
  await page.goto(`/index.html?app=${app}&lang=${lang}`,{waitUntil:'domcontentloaded'});
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app',app);
  return page.frameLocator('#appFrame');
}
async function missing(page){return page.frames().find(frame=>frame.parentFrame()).evaluate(()=>CWSLocale.missing());}

test.beforeEach(async({request,baseURL})=>seed(request,baseURL));
for(const lang of ['de','en'])test(`new Gantt and template editors use ${lang} while names, IDs and dependencies stay unchanged`,async({page,request},testInfo)=>{
  const labels=lang==='de'?{period:'Projekt und Zeitraum',shape:['Abgerundet','Rechteck','Kapselform'],region:'Vorgänger',move:'Aufgabe Opslaan nach oben',saved:'Aufgabenreihenfolge gespeichert.',heading:'Farbe und Form'}:{period:'Project and period',shape:['Rounded','Rectangle','Capsule'],region:'Predecessors',move:'Move Task Opslaan up',saved:'Task order saved.',heading:'Colour and shape'};
  await page.setViewportSize({width:1600,height:1100});
  let frame=await open(page,'gantt',lang);
  await expect(frame.getByRole('group',{name:labels.period,exact:true})).toBeVisible();
  await frame.locator('.bar[data-id="B"]').dblclick();
  await expect(frame.locator('#mName')).toHaveValue('Opslaan');
  await expect(frame.getByRole('button',{name:lang==='de'?'Aufgabenfarbe wählen':'Choose task colour',exact:true})).toContainText(lang==='de'?'Grün':'Green');
  await expect(frame.locator('#mBarShape option')).toHaveText(labels.shape);
  expect(await frame.locator('#mBarShape option').evaluateAll(nodes=>nodes.map(node=>node.value))).toEqual(['rounded','rectangle','capsule']);
  expect(await frame.locator('#mStatus option').evaluateAll(nodes=>nodes.map(node=>node.value))).toEqual(['Niet gestart','In uitvoering','Gereed','Aandacht','Geblokkeerd','N.v.t.']);
  await expect(frame.getByRole('region',{name:labels.region,exact:true})).toBeVisible();
  await expect(frame.locator('tr[data-pred-id="A"] .r13-pred-task-label')).toContainText('Projecten');
  await page.screenshot({path:testInfo.outputPath(`gantt-editor-${lang}.png`),fullPage:true});
  await frame.locator('#mBarShape').selectOption('rectangle');
  await frame.locator('#modalSave').click();
  expect(await page.evaluate(()=>CWS.persistNow('notepad-language-test'))).toBe(true);
  let saved=(await snapshot(request)).state;
  expect(saved.ganttV2.byProject.P.rows.find(row=>row.id==='B')).toMatchObject({name:'Opslaan',predecessor:'AFS',barShape:'rectangle',status:'In uitvoering'});
  expect(saved.projects.byId.P).toMatchObject({name:'Opslaan',client:'Projecten',status:'Ingepland'});
  expect(await missing(page)).toEqual([]);
  frame=await open(page,'instellingen',lang);
  await frame.locator('[data-settings-view="tables"]').click();
  await frame.locator('#settingsCatalog [data-setting-id="fasen"]').click();
  await expect(frame.locator('#tplRows .tpl-task-row')).toHaveCount(2);
  await expect(frame.getByRole('columnheader',{name:labels.heading,exact:true})).toBeVisible();
  await expect(frame.locator('.tpl-task-row[data-task-id="TA"] [data-k="tname"]')).toHaveValue('Projecten');
  await expect(frame.locator('.tpl-task-row[data-task-id="TA"] [data-k="barShape"] option')).toHaveText(labels.shape);
  await frame.getByRole('button',{name:labels.move,exact:true}).click();
  await expect(frame.locator('#tplOrderStatus')).toHaveText(labels.saved);
  expect(await page.evaluate(()=>CWS.persistNow('notepad-template-language-test'))).toBe(true);
  saved=(await snapshot(request)).state;
  expect(saved.templates.taskSets[0].name).toBe('Opslaan');
  expect(saved.templates.taskSets[0].phases[0].tasks.map(task=>task.id)).toEqual(['TB','TA']);
  expect(saved.templates.taskSets[0].phases[0].tasks[0]).toMatchObject({name:'Opslaan',pred:'TAFS+1'});
  expect(saved.templates.taskSets[0].phases[0].tasks[1]).toMatchObject({name:'Projecten',barShape:'capsule'});
  await frame.locator('.tpl-task-row[data-task-id="TA"] [data-act="predpick"]').click();
  await expect(frame.locator('.tpl-pred-select')).toBeVisible();
  await expect(frame.locator('.tpl-pred-select')).toContainText('Opslaan');
  expect(await missing(page)).toEqual([]);
  await page.screenshot({path:testInfo.outputPath(`notepad-${lang}.png`),fullPage:true});
});
