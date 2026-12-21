import {test,expect} from '@playwright/test';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage,viewport:{width:390,height:844},hasTouch:true});
const pid='R16-sync-project',task='R16-sync-task';
const other='R16-sync-other';
const identity='local-admin@cws.test';

async function seed(request,baseURL,note,order=[pid,other]){
  const headers={'X-CWS-Local-User-Email':identity,'X-CWS-Company':'internal',Origin:new URL(baseURL).origin};
  const r=await request.get('/api/state?payload=raw-state',{headers});
  const baseVersion=Number(r.headers()['x-cws-version']),state=JSON.parse(DEFAULT_STATE_JSON);
  state.projects={order,byId:{},deptHours:[]};
  for(const id of state.projects.order){
    state.projects.byId[id]={id,nr:id,name:'Project '+id,start:'2026-02-02',status:'Ingepland'};
    const rows=[{id:task,name:'Lassen',notes:note,type:'task',department:'Engineering',hoursMode:'manual',manualHours:8,hours:8}];
    state.ganttV2.byProject[id]={rows,sched:{[task]:{start:'2026-02-02',end:'2026-02-02',workdays:1,explicitRange:true}},revisions:[]};
  }
  state.ui.selectedProjectId=pid;
  const saved=await request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(baseVersion)},data:{baseVersion,state}});
  expect(saved.ok(),await saved.text()).toBe(true);
}
function written(page,screen){
  return page.waitForResponse(r=>r.request().method()==='PUT' && r.ok() && r.url().includes('/api/preferences?screen=personal-'+screen));
}
test('personal favorites and changed tasks travel across independent browser storage without transferring task content',async({page,browser,request,baseURL,storageState})=>{
  await seed(request,baseURL,'Before migration');
  const first=page.frameLocator('#appFrame');
  const before=written(page,'visit-');
  await page.goto('/index.html?app=gantt');
  const pin='#ganttPersonalTools [data-personal=favorite]';
  const visit=await before;
  expect(visit.request().postData()).not.toMatch(/Before migration|Lassen|R16-sync|local-admin/);
  const added=written(page,'favorites');
  await first.locator(pin).tap();
  const result=await added;
  expect(result.request().postData()).not.toMatch(/R16-sync|local-admin/);
  await page.goto('about:blank');
  await seed(request,baseURL,'On another device',[other,pid]);
  const second=await browser.newContext({baseURL,storageState,viewport:{width:390,height:844},hasTouch:true,extraHTTPHeaders:{'X-CWS-Local-User-Email':identity}});
  try {
    const phone=await second.newPage(),frame=phone.frameLocator('#appFrame');
    const visited=written(phone,'visit-');
    await phone.goto('/index.html?app=gantt');
    await expect(frame.locator('#mobileProjectSel option').first()).toHaveAttribute('value',pid);
    await frame.locator('#mobileProjectSel').selectOption(pid);
    await expect(frame.locator(pin)).toHaveAttribute('aria-pressed','true');
    await expect(frame.locator('#ganttPersonalTools [data-personal=changes]')).toHaveText('Gewijzigd · 1');
    await visited;
    const unpinned=written(phone,'favorites');
    await frame.locator(pin).tap();
    await unpinned;
  } finally {await second.close();}
  await page.goto('/index.html?app=gantt');
  await expect(first.locator('#mobileProjectSel option').first()).toHaveAttribute('value',other);
  await first.locator('#mobileProjectSel').selectOption(pid);
  await expect(first.locator(pin)).toHaveAttribute('aria-pressed','false');
  await expect(first.locator('#ganttPersonalTools [data-personal=changes]')).toHaveCount(0);
});
