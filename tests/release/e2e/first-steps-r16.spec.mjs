import {test,expect} from '@playwright/test';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage});
async function open(page,request,baseURL,withProject=false,lang='nl'){
  const headers={'X-CWS-Local-User-Email':'local-admin@cws.test','X-CWS-Company':'internal',Origin:baseURL};
  const existing=await request.get('/api/state?payload=raw-state',{headers});
  const baseVersion=Number(existing.headers()['x-cws-version']),state=JSON.parse(DEFAULT_STATE_JSON);
  state.settings.departmentAuthorityVersion=1;
  state.settings.tables.departments=[];
  if(withProject){
    state.settings.tables.departments=[{id:'d',name:'Montage',active:true}];
    state.settings.tables.employees=[{id:'m',name:'Piet',dept:'d',active:true}];
    state.projects={order:['X'],byId:{X:{id:'X',name:'Montage',nr:'24',start:'2026-04-03'}},deptHours:[]};
    state.ganttV2.byProject.X={rows:[{id:'g',name:'Taak',type:'task',department:'Montage',hours:8}],sched:{g:{start:'2026-04-03',end:'2026-04-03',workdays:1}}};
  }
  const saved=await request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(baseVersion)},data:{baseVersion,state}});
  expect(saved.ok(),await saved.text()).toBe(true);
  await page.goto('/index.html?app=projecten&lang='+lang);
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','projecten');
  await page.locator('#openWorkspaceR16').evaluate(b=>b.click());
  return page.locator('#workspaceR16 .cws-first-steps');
}

test('Setup opens the departments editor without creating sample projects',async({page,request,baseURL})=>{
  const card=await open(page,request,baseURL);
  await expect(card.locator('progress')).toHaveAttribute('value','0');
  await card.locator('[data-step=task]').click();
  await expect(card.locator('[data-start-step=task]')).toBeDisabled();
  await card.locator('[data-step=afdelingen]').click();
  await card.locator('[data-start-step=afdelingen]').click();
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','instellingen');
  await expect(page.frameLocator('#appFrame').locator('.cws-modal-overlay').first()).toBeVisible();
  expect(await page.evaluate(()=>CWS.getState().projects.order)).toEqual([]);
});
test('Phone setup uses the existing first project form only on request',async({page,request,baseURL})=>{
  await page.setViewportSize({width:320,height:680});
  const card=await open(page,request,baseURL);
  await card.locator('[data-step=project]').click();
  const editor=page.frameLocator('#appFrame').locator('.modal-backdrop:visible,dialog[open],#modalBack:visible,[role=dialog]:visible').first();
  await expect(editor).toBeHidden();
  await card.locator('[data-start-step=project]').click();
  await expect(editor).toBeVisible();
  expect(await page.evaluate(()=>CWS.getState().projects.order)).toEqual([]);
});
test('Setup reflects existing tasks and does not expose controls for support or guests',async({page,request,baseURL})=>{
  const card=await open(page,request,baseURL,true);
  await expect(card.locator('progress')).toHaveAttribute('value','4');
  await expect(card.locator('.cws-first-help')).toBeHidden();
  const blocked=await page.evaluate(()=>{
    const prior=window.CWSCompany.get;
    try{
      return [{supportSession:{id:'s'}},{company:{accessScope:'projects'}}].map(overrides=>{
        window.CWSCompany.get=()=>({...prior(),...overrides});
        const host=document.createElement('div');
        window.CWSFirstStepsR16.mount(host);
        return host.hidden&&!host.childElementCount;
      });
    }finally{window.CWSCompany.get=prior;}
  });
  expect(blocked).toEqual([true,true]);
  await card.locator('summary').click();
  await card.locator('[data-start-step=task]').click();
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','gantt');
  await expect(page.frameLocator('#appFrame').locator('#projectSel')).toHaveValue('X');
});
test('German mobile setup keeps employee settings in viewer until editing is requested',async({page,request,baseURL})=>{
  await page.setViewportSize({width:360,height:740});
  const card=await open(page,request,baseURL,false,'de');
  await expect(card.locator('summary')).toContainText('Erste Schritte');
  await card.locator('[data-step=werknemers]').click();
  await card.locator('[data-start-step=werknemers]').click();
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','instellingen');
  const editor=page.frameLocator('#appFrame').locator('.cws-modal-overlay').first();
  await expect(editor).toBeHidden();
  await page.locator('[data-mobile-action=more]').click();
  await page.locator('#mobileSheet [data-mobile-action=mode]').click();
  await expect(editor).toBeVisible();
});
test('English setup offers a cancellable import as an alternative to the project form',async({page,request,baseURL})=>{
  const card=await open(page,request,baseURL,false,'en');
  await card.locator('[data-step=project]').click();
  await card.getByRole('button',{name:'Import Excel'}).click();
  const cancel=page.getByRole('button',{name:/^(Cancel|Close)\b/i}).first();
  await cancel.click();
  expect(await page.evaluate(()=>CWS.getState().projects.order)).toEqual([]);
});
