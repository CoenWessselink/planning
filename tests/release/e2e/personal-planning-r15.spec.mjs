import {test,expect} from '@playwright/test';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage,viewport:{width:360,height:780},hasTouch:true});
const email='local-admin@cws.test';
const own='OWN-1',other='OTHER-1';
async function seed(request,baseURL,updated=false){
  const headers={'X-CWS-Local-User-Email':email,'X-CWS-Company':'internal',Origin:new URL(baseURL).origin};
  const r=await request.get('/api/state?payload=raw-state',{headers});
  const baseVersion=Number(r.headers()['x-cws-version']),state=JSON.parse(DEFAULT_STATE_JSON);
  state.projects={order:['A','B'],byId:{},deptHours:[]};
  const employees=[{id:'p1',type:'employee',name:'Piet',active:true,email},{id:'p2',type:'employee',name:'Jan',active:true,email:'jan@example.test'}];
  state.resources={order:employees.map(r=>r.id),byId:Object.fromEntries(employees.map(r=>[r.id,r]))};
  state.settings.tables.employees=employees;
  for(const id of state.projects.order){
    state.projects.byId[id]={id,nr:'1'+id,name:'Constructie '+id,start:'2026-02-02',status:'Ingepland'};
    const rows=[{id:own,name:'Werkvoorbereiding',resourceId:'p1'},{id:other,name:'Montage',resourceId:'p2',notes:updated&&id==='A'?'Nieuwe instructies':''}].map(r=>({...r,type:'task',department:'Engineering',hoursMode:'manual',manualHours:8,hours:8}));
    const sched=Object.fromEntries(rows.map(row=>[row.id,{start:'2026-02-02',end:'2026-02-02',workdays:1,explicitRange:true}]));
    state.ganttV2.byProject[id]={rows,sched,revisions:[]};
  }
  state.ui.selectedProjectId='A';
  const saved=await request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(baseVersion)},data:{baseVersion,state}});
  expect(saved.ok(),await saved.text()).toBe(true);
}
async function open(page,module){
  await page.goto('/index.html?app='+module);
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app',module);
  const frame=page.frameLocator('#appFrame');
  await expect(frame.locator('html')).toHaveAttribute('data-mobile-mode','view');
  return frame;
}
test('mobile favorites stay personal and apply in both project list and Gantt',async({page,request,baseURL})=>{
  await seed(request,baseURL);
  let frame=await open(page,'projecten');
  const cards=frame.locator('#mobileProjectCards [data-project-id]');
  await expect(cards.first()).toHaveAttribute('data-project-id','A');
  await cards.last().locator('[data-personal=favorite]').tap();
  await expect(cards.first()).toHaveAttribute('data-project-id','B');
  await expect(cards.first().locator('[data-personal=favorite]')).toHaveAttribute('aria-pressed','true');
  expect(await page.evaluate(()=>CWS.getState().projects.order)).toEqual(['A','B']);
  frame=await open(page,'gantt');
  await expect(frame.locator('#mobileProjectSel option').first()).toHaveAttribute('value','B');
  await frame.locator('#mobileProjectSel').selectOption('B');
  const pin=frame.locator('#ganttPersonalTools [data-personal=favorite]');
  await expect(pin).toHaveAttribute('aria-pressed','true');
  await pin.tap();
  await expect(frame.locator('#mobileProjectSel option').first()).toHaveAttribute('value','A');
  await expect(frame.locator('#mobileProjectSel')).toHaveValue('B');
  expect(await page.evaluate(()=>CWS.getState().projects.order)).toEqual(['A','B']);
});
test('My work, changed tasks and a fresh visit use only the authenticated account and selected project',async({page,request,baseURL})=>{
  await seed(request,baseURL);
  const frame=await open(page,'gantt');
  const rows=frame.locator('#tableRows tr[data-id]'),mine=frame.locator('#ganttPersonalTools [data-personal=mine]'),changed=frame.locator('#ganttPersonalTools [data-personal=changes]');
  await expect(rows).toHaveCount(2);
  await expect(changed).toHaveCount(0);
  await mine.tap();
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toHaveAttribute('data-id',own);
  await mine.tap();
  await expect(rows).toHaveCount(2);
  await page.goto('about:blank');
  await seed(request,baseURL,true);
  await open(page,'gantt');
  await expect(changed).toHaveText('Gewijzigd · 1');
  await changed.tap();
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toHaveAttribute('data-id',other);
  await expect(rows.first()).toHaveAttribute('data-personal-changed','');
  await page.setViewportSize({width:780,height:360});
  await expect(rows.first()).toBeVisible();
  await expect(rows.first()).toHaveAttribute('data-personal-changed','');
  await frame.locator('.gantt-filter-reset').tap();
  await expect(rows).toHaveCount(2);
  expect(await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).filter(([k])=>k.startsWith('cws.personal.'))))).not.toMatch(/Werkvoorbereiding|Nieuwe instructies|local-admin|Montage/);
  await page.setViewportSize({width:360,height:780});
  await page.reload();
  await expect(mine).toBeVisible();
  await expect(changed).toHaveCount(0);
});
