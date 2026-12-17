import {test,expect} from '@playwright/test';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';
test.use({storageState:internalCompanyStorage,viewport:{width:1600,height:1100}});
const pid='REFERENCE';
async function seed(request,baseURL){
  const headers={'X-CWS-Local-User-Email':'local-admin@cws.test','X-CWS-Company':'internal',Origin:new URL(baseURL).origin},response=await request.get('/api/state?payload=raw-state',{headers}),version=Number(response.headers()['x-cws-version']),state=JSON.parse(DEFAULT_STATE_JSON);
  state.settings.tables.departments=[{id:'ENG',name:'Engineering'}];state.settings.calendar={workweek:{1:true,2:true,3:true,4:true,5:true,6:false,7:false},overrides:{}};
  state.projects={order:[pid],byId:{[pid]:{id:pid,nr:'REF-01',name:'Referentiecontrole',status:'Ingepland',needHours:40}},deptHours:[]};
  const rows=[{id:'A',name:'Voorbereiden',duration:2,hours:16},{id:'B',name:'Uitvoeren',duration:2,hours:16,predecessor:'AFS'},{id:'C',name:'Parallel werk',duration:1,hours:8}].map(row=>({...row,type:'task',level:0,department:'ENG',hoursMode:'manual',manualHours:row.hours,status:'Niet gestart'})),sched={A:{start:'2026-12-14',end:'2026-12-15',workdays:2,explicitRange:true},B:{start:'2026-12-16',end:'2026-12-17',workdays:2,explicitRange:true},C:{start:'2026-12-14',end:'2026-12-14',workdays:1,explicitRange:true}};
  state.ganttV2.byProject={[pid]:{rows,sched,revisions:[{id:'FIXED',revNo:'R01',revisionDate:'2026-12-13',status:'Definitief',snapshot:{rows:structuredClone(rows),sched:structuredClone(sched),meta:{capacityExcludedFromRevision:true,capacityRevisionIsolation:'r02-revision-readonly-local-isolation'}}}]}};state.planningAssignments=[];state.ui.selectedProjectId=pid;
  const saved=await request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(version)},data:{state,baseVersion:version}});expect(saved.ok(),await saved.text()).toBe(true);
}
async function open(page){await page.goto('/index.html?app=gantt&lang=nl');await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');const f=page.frameLocator('#appFrame');await expect(f.locator('#tableRows tr[data-id]')).toHaveCount(3);return f;}
const model=page=>page.evaluate(()=>document.querySelector('#appFrame').contentWindow.CWS_GanttFrameAPI.getModel());
const ui=page=>page.evaluate(()=>document.querySelector('#appFrame').contentWindow.CWS_GanttFrameAPI.getUi());
async function planningAction(f,id){const menu=f.locator('.r02-menu').filter({has:f.locator('summary').filter({hasText:/^Planning$/})});if(!await menu.evaluate(node=>node.open))await menu.locator('summary').click();const button=menu.locator('#'+id+', [data-trigger="'+id+'"]').first();await button.click();}
async function edit(f,id,start,end){await f.locator('#tableRows tr[data-id="'+id+'"] input.taskname').dblclick();await f.locator('#mStart').fill(start);await f.locator('#mEnd').fill(end);await f.locator('#modalSave').click();}
const baseline=value=>value.rows.map(row=>({id:row.id,start:row.baselineStart||null,end:row.baselineEnd||null,captured:row.baselineCapturedAt||null}));
test.beforeEach(async({request,baseURL})=>seed(request,baseURL));
test('baseline remains fixed through dates and dependencies, replacement is explicit and undo preserves revisions',async({page})=>{
  const f=await open(page),before=await model(page);await planningAction(f,'setBaselineBtn');const first=baseline(await model(page));expect(first.every(row=>row.captured&&row.start)).toBe(true);
  await edit(f,'A','2026-12-15','2026-12-16');expect(baseline(await model(page))).toEqual(first);expect((await model(page)).sched.A.start).toBe('2026-12-15');expect((await model(page)).revisions).toEqual(before.revisions);
  page.once('dialog',dialog=>dialog.dismiss());await planningAction(f,'setBaselineBtn');expect(baseline(await model(page))).toEqual(first);
  // Removing task dates retains the original reference until the user explicitly replaces it.
  await edit(f,'C','','');expect((await model(page)).rows.find(row=>row.id==='C').unscheduled).toBe(true);expect(baseline(await model(page))).toEqual(first);
  page.once('dialog',dialog=>dialog.accept());await planningAction(f,'setBaselineBtn');const changed=baseline(await model(page));expect(changed.find(row=>row.id==='A').start).toBe('2026-12-15');expect(changed.find(row=>row.id==='C')).toEqual({id:'C',start:null,end:null,captured:null});
  await planningAction(f,'undoBtn');expect(baseline(await model(page))).toEqual(first);expect((await model(page)).rows.find(row=>row.id==='C').unscheduled).toBe(true);expect((await model(page)).revisions).toEqual(before.revisions);expect(await page.evaluate(()=>CWS.persistNow())).toBe(true);await page.reload();await expect(f.locator('#tableRows tr[data-id]')).toHaveCount(3);expect(baseline(await model(page))).toEqual(first);
});
test('critical path highlights the dependent chain and recalculates when a parallel task controls the finish',async({page})=>{
  const f=await open(page);await planningAction(f,'criticalBtn');await expect.poll(async()=>((await ui(page)).critical?.ids||[]).slice().sort()).toEqual(['A','B']);expect((await ui(page)).critical.tasks.find(row=>row.id==='C').totalFloat).toBeGreaterThan(0);
  await edit(f,'C','2026-12-14','2026-12-24');await expect.poll(async()=>((await ui(page)).critical?.ids||[]).slice().sort()).toEqual(['C']);await expect(f.locator('.bar.critical[data-id=C]')).toBeVisible();await expect(f.locator('.bar.critical[data-id=A],.bar.critical[data-id=B]')).toHaveCount(0);expect((await model(page)).rows.reduce((sum,row)=>sum+row.manualHours,0)).toBe(40);
  expect(await page.evaluate(()=>CWS.persistNow())).toBe(true);await page.reload();await expect(f.locator('#tableRows tr[data-id]')).toHaveCount(3);if(!(await ui(page)).showCritical)await planningAction(f,'criticalBtn');await expect.poll(async()=>((await ui(page)).critical?.ids||[]).slice().sort()).toEqual(['C']);
});
