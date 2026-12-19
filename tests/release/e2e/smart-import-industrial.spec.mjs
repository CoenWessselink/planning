// Independent, fictional XLSX workbooks written with openpyxl, not the CWS exporter.
import {test,expect} from '@playwright/test';
import {fileURLToPath} from 'node:url';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage});
async function seed(request,baseURL){
  const headers={'X-CWS-Local-User-Email':'local-admin@cws.test','X-CWS-Company':'internal',Origin:new URL(baseURL).origin};
  const response=await request.get('/api/state?payload=raw-state',{headers});
  const baseVersion=Number(response.headers()['x-cws-version']),state=JSON.parse(DEFAULT_STATE_JSON);
  state.projects={order:['KEEP','OTHER'],byId:{KEEP:{id:'KEEP',nr:'12',name:'Bestaande hal',needHours:80,status:'Gereed'},OTHER:{id:'OTHER',nr:'13',name:'Ander werk',status:'In te plannen'}},deptHours:[]};
  state.ganttV2.byProject={};state.ui.selectedProjectId='KEEP';
  const saved=await request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(baseVersion)},data:{baseVersion,state}});expect(saved.ok(),await saved.text()).toBe(true);
}
async function open(page){
  await page.goto('/index.html?app=projecten');await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await page.locator('#workspaceImport').click();return page.locator('.cws-smart-import');
}
const next=dialog=>dialog.locator('[data-si-next]').click();
const projects=page=>page.evaluate(()=>CWS.getState().projects);

test.beforeEach(async({request,baseURL})=>seed(request,baseURL));

const sample=name=>fileURLToPath(new URL('../fixtures/industrial-import/'+name+'.xlsx',import.meta.url));
const uploaded=async(page,name)=>{
 const d=await open(page);
 await d.locator('[data-si-file]').setInputFiles(sample(name));
 await expect(d.locator('[data-si-sheet]').first()).toBeVisible();
 await next(d);return d;
};
const rewind=async d=>{await d.locator('[data-si-undo]').click();await expect(d.locator('[data-si-error]')).toHaveText('Import teruggedraaid en centraal opgeslagen.');};
const accept=async d=>{
 await next(d);
 if(await d.locator('[data-si-next]').isDisabled())throw Error((await d.locator('main').innerText()).slice(-990));
 await next(d);
 await expect(d).toContainText('Import centraal opgeslagen.');
};
for(const [name,expected] of [
 ['01-metaal',[{nr:'000125',name:'Bordes revisie',start:'2027-01-04',end:'2027-01-08',client:'Fictief Noord',needHours:17.5},{nr:'000126',needHours:0}]],
 ['02-shipyard',[{nr:'UK-0034',name:'Hull sections C–D',start:'2027-02-11',end:'2027-02-16',needHours:42.5}]],
 ['03-fenster',[{nr:'DE-54',name:'Fensterbänke',start:'2027-03-15',end:'2027-03-17',deadline:'2027-03-19',deliveryDate:'2027-03-18',needHours:21}]],
 ['05-montage',[{nr:'M-100',needHours:32},{nr:'M-120',name:'Proefpassing'}]],
 ['06-timmer',[{nr:'7045',end:'2027-03-26',needHours:26},{nr:'7046',end:'2027-04-02',needHours:34.5}]],
])test('Independent spreadsheet '+name,async({page})=>{
 const d=await uploaded(page,name),before=await projects(page);
 if(name==='06-timmer'){
  await d.locator('[data-si-option=year]').fill('2027');
  await d.locator('[data-si-option=yearConfirmed]').check();
  await d.locator('[data-si-review=workNumber]').check();
  await d.locator('[data-si-review=weekday]').selectOption('5');
 }
 await next(d);await next(d);
 expect(await projects(page)).toEqual(before);
 await accept(d);
 const saved=Object.values((await projects(page)).byId);
 expect(saved.length).toBe(2+expected.length);
 for(const values of expected)expect(saved.find(project=>project.nr===values.nr)).toMatchObject(values);
 if(name==='05-montage'){
   expect(saved.some(p=>p.nr==='M-109')).toBe(false);
   expect(saved.find(p=>p.nr==='M-120').needHours==null).toBe(true);
 }
 await rewind(d);expect(await projects(page)).toEqual(before);
});
test('Independent spreadsheet 07-conflict rejects ambiguous source and keeps data untouched',async({page})=>{
 const d=await uploaded(page,'07-conflict'),before=await projects(page);await next(d);await next(d);await next(d);
 await expect(d.locator('[data-si-next]')).toBeDisabled();
 await expect(d.locator('.si-badge.error').first()).toBeVisible();
 await d.locator('[data-si-close]').last().click();expect(await projects(page)).toEqual(before);
});
for(const name of ['04-lasbedrijf','08-bouw'])test('Independent spreadsheet '+name,async({page})=>{
 const d=await uploaded(page,name);
 if(name==='04-lasbedrijf')await d.locator('[data-si-option=target]').selectOption('tasks');
 else{
  await d.locator('[data-si-layout]').selectOption('grid');
  await d.locator('[data-si-color]').first().selectOption('planning');
  await d.locator('[data-si-grid=confirmed]').check();
 }
 await next(d);await next(d);
 if(await d.locator('[data-si-gantt-show]').count()===0)throw Error((await d.locator('main').innerText()).slice(-990));
 await d.locator('[data-si-gantt-show]').click();
 await expect(d.locator('[data-si-reader] .reader-bars [data-task-bar]')).toHaveCount(2);
 await accept(d);
 const model=await page.evaluate(()=>CWS.getState().ganttV2.byProject.OTHER);
 const rows=model.rows.filter(row=>row.type==='task');
 expect(rows).toHaveLength(2);
 expect(rows.map(r=>r.manualHours)).toEqual(name==='04-lasbedrijf'?[8,4]:[null,null]);
 expect(rows.map(r=>[model.sched[r.id].start,model.sched[r.id].end])).toEqual(name==='04-lasbedrijf'?[['2027-01-11','2027-01-12'],['2027-01-13','2027-01-14']]:[['2027-01-11','2027-01-12'],['2027-01-14','2027-01-14']]);
 if(name==='04-lasbedrijf')expect(rows[1].predecessor).toContain(rows[0].id);
 await rewind(d);expect(await page.evaluate(()=>CWS.getState().ganttV2.byProject.OTHER)).toBeUndefined();
});
