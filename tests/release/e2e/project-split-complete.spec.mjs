import {test,expect} from '@playwright/test';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';

const admin='local-admin@cws.test';
const projects=page=>page.evaluate(()=>CWS.getState().projects);

async function seed({request,context,baseURL}){
  const auth={'X-CWS-Local-User-Email':admin,Origin:new URL(baseURL).origin};
  const created=await request.post('/api/platform',{headers:auth,data:{name:'Project splitsen '+crypto.randomUUID(),ownerEmail:admin,status:'active'}});
  expect(created.status(),await created.text()).toBe(201);
  const {company}=await created.json();
  const headers={...auth,'X-CWS-Company':company.id,Cookie:'cws_company='+company.id};
  const response=await request.get('/api/state?payload=raw-state',{headers});
  expect(response.ok(),await response.text()).toBe(true);
  const baseVersion=Number(response.headers()['x-cws-version']),state=JSON.parse(DEFAULT_STATE_JSON);
  state.projects={order:['P'],byId:{P:{id:'P',nr:'100',name:'Hal Noord',client:'Voorbeeldklant',needHours:100,status:'Ingepland'}},deptHours:[]};
  state.ganttV2.byProject={};state.planningAssignments=[];
  const saved=await request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(baseVersion)},data:{state,baseVersion}});
  expect(saved.ok(),await saved.text()).toBe(true);
  const selected=await context.request.post('/api/companies',{headers:auth,data:{action:'select',companyId:company.id}});
  expect(selected.ok(),await selected.text()).toBe(true);
  return headers;
}
async function ready(page,projectId='P'){
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','projecten');
  await expect(page.frameLocator('#appFrame').locator('#rows tr[data-cws-row-key="'+projectId+'"]')).toBeVisible();
}
async function open(page){
  await page.goto('/index.html?app=projecten&lang=nl',{waitUntil:'domcontentloaded'});
  await ready(page);
  const f=page.frameLocator('#appFrame');
  await f.locator('#rows tr[data-cws-row-key=P]').click({button:'right'});
  await f.getByRole('menuitem',{name:'Project splitsen',exact:true}).click();
  const d=page.getByRole('dialog',{name:'Project splitsen',exact:true});
  await expect(d).toBeVisible();
  return d;
}
async function checkParticipantTarget(page,id,name){
  const frame=page.frameLocator('#appFrame'),picker=frame.locator('#pa-project-select');
  await expect(picker).toHaveValue(id);
  expect(await page.evaluate(()=>CWS_ProjectAccess.selectedProject())).toBe(id);
  expect(await page.evaluate(()=>CWS.getState().ui.activeProjectId)).toBe(id);
  const writes=[];
  const capture=r=>{if(r.method()!=='GET'&&/^\/api\/(invitations|project-members)$/.test(new URL(r.url()).pathname))writes.push(r.url());};
  page.on('request',capture);
  for(const tab of ['people','invite']){
    const [response]=await Promise.all([
      page.waitForResponse(r=>new URL(r.url()).pathname==='/api/project-members'&&r.request().method()==='GET'),
      frame.locator('[data-pa-open="'+tab+'"]').click()
    ]);
    expect(response.ok()).toBe(true);
    expect(new URL(response.url()).searchParams.get('projectId')).toBe(id);
    const dialog=page.locator('#projectAccessDialog');
    await expect(dialog).toHaveAttribute('data-project-id',id);
    await expect(dialog.locator('#pa-subtitle')).toHaveText(name);
    if(tab==='invite')await expect(dialog.locator('#pa-search')).toBeVisible();
    await dialog.locator('[data-pa-action=close]').click();
    await expect(dialog).toHaveCount(0);
  }
  page.off('request',capture);
  expect(writes).toEqual([]);
}
async function applyAndReload(page,button,action){
  // The result query is removed at boot. Observe the actual navigation before reading the new document.
  const [response,navigation]=await Promise.all([
    page.waitForResponse(r=>new URL(r.url()).pathname==='/api/project-split'&&r.request().method()==='POST'),
    page.waitForResponse(r=>r.request().isNavigationRequest()&&r.frame()===page.mainFrame()&&new URL(r.url()).searchParams.has('splitResult')),
    page.waitForURL(url=>url.searchParams.has('splitResult'),{waitUntil:'commit'}),
    button.click()
  ]);
  expect(response.status()).toBe(200);
  const payload=response.request().postDataJSON();
  expect(payload.action).toBe(action);
  expect(navigation.ok()).toBe(true);
  const target=new URL(navigation.url()).searchParams.get('splitResult');
  expect(target).toBeTruthy();
  if(action==='undo')expect(target).toBe('P');
  else {expect(payload.sourceProjectId).toBe('P');expect(target).not.toBe('P');}
  await ready(page,target);
  return action==='undo'?payload.projectId:target;
}

test('project context split conserves 100 hours as 60 plus 40, reloads the actual project and safely undoes the untouched result',async({page,context,request,baseURL})=>{
  const headers=await seed({request,context,baseURL}),d=await open(page);
  await d.locator('[name=newName]').fill('Hal Zuid');
  await d.locator('[data-transfer]').fill('40');
  await expect(d.locator('[data-summary]')).toHaveText('100 uur = 60 origineel + 40 nieuw deel');
  const childId=await applyAndReload(page,d.locator('[data-save]'),'split');
  await expect(d).toHaveCount(0);
  const after=await projects(page),child=after.byId[childId];
  expect(Object.keys(after.byId)).toHaveLength(2);
  expect(child).toMatchObject({id:childId,name:'Hal Zuid',needHours:40,status:'In te plannen',client:'Voorbeeldklant'});
  expect(after.byId.P.needHours).toBe(60);
  await checkParticipantTarget(page,childId,'Hal Zuid');
  const picker=page.frameLocator('#appFrame').locator('#pa-project-select');
  await picker.selectOption('P');
  await expect(picker).toHaveValue('P');
  await picker.selectOption(childId);
  await expect(picker).toHaveValue(childId);
  expect(await page.evaluate(()=>CWS.getState().planningAssignments)).toEqual([]);

  await page.reload();await ready(page,childId);
  await page.evaluate(()=>Router.loadApp('capaciteit-dagplanning'));
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','capaciteit-dagplanning');
  const board=page.frameLocator('#appFrame');
  await expect(board.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
  await board.locator('[data-action=filters]').click();
  await board.locator('[data-action=clear-filters]').click();
  await board.locator('[data-dp=layout]').selectOption('work-stock');
  await board.locator('[data-dp=projectId]').selectOption(child.id);
  await expect(board.locator('[data-dp=projectId]')).toHaveValue(child.id);
  const childRow=board.locator('[data-work-row="P:'+child.id+'"]');
  await expect(childRow).toContainText('Hal Zuid');
  await expect(childRow).toContainText('40');
  await expect(board.locator('[data-work-row="P:P"]')).toHaveCount(0);
  expect(await page.evaluate(()=>CWS.getState().planningAssignments)).toEqual([]);

  await page.evaluate(()=>Router.loadApp('projecten'));await ready(page,childId);
  const f=page.frameLocator('#appFrame');
  await expect(f.locator('#rows')).toContainText('Hal Zuid');
  await f.locator('#rows tr[data-cws-row-key="'+child.id+'"]').click({button:'right'});
  await f.getByRole('menuitem',{name:'Splitsing ongedaan maken',exact:true}).click();
  const question=page.getByRole('alertdialog',{name:'Project verwijderen?'});
  await expect(question).toContainText('Hal Zuid');
  expect(await applyAndReload(page,question.locator('[data-delete-confirm]'),'undo')).toBe(child.id);
  await checkParticipantTarget(page,'P','Hal Noord');
  const restored=await projects(page);
  expect(Object.keys(restored.byId)).toEqual(['P']);
  expect(restored.byId.P.needHours).toBe(100);
  const saved=await request.get('/api/state?payload=raw-state',{headers});
  expect(saved.ok()).toBe(true);
  const data=await saved.json();
  expect(data.projects.order).toEqual(['P']);
  expect(data.projects.byId.P.needHours).toBe(100);
  expect(data.planningAssignments).toEqual([]);
});

test('cancel writes nothing; a concurrent source change keeps split input and requires comparison against the new budget',async({page,context,request,baseURL})=>{
  const headers=await seed({request,context,baseURL});
  let d=await open(page);
  const before=await projects(page);
  await d.locator('[data-transfer]').fill('40');
  await d.getByRole('button',{name:'Annuleren',exact:true}).click();
  expect(await projects(page)).toEqual(before);
  d=await open(page);
  await d.locator('[name=newName]').fill('Bewaar mijn invoer');
  await d.locator('[data-transfer]').fill('40');
  const response=await request.get('/api/state?payload=raw-state',{headers}),state=await response.json();
  state.projects.byId.P.needHours=80;
  const updated=await request.put('/api/state',{headers,data:{state,baseVersion:Number(response.headers()['x-cws-version'])}});
  expect(updated.ok()).toBe(true);
  await d.locator('[data-save]').click();
  await expect(d.locator('[data-error]')).toContainText('bron is gewijzigd');
  await expect(d.locator('[name=newName]')).toHaveValue('Bewaar mijn invoer');
  await expect(d.locator('[data-transfer]')).toHaveValue('40');
  await d.locator('[data-recompare]').click();
  await expect(d.locator('[data-summary]')).toHaveText('80 uur = 40 origineel + 40 nieuw deel');
  await expect(d.locator('[name=newName]')).toHaveValue('Bewaar mijn invoer');
  const childId=await applyAndReload(page,d.locator('[data-save]'),'split');
  await expect(d).toHaveCount(0);
  const after=await projects(page);
  expect(Object.keys(after.byId)).toHaveLength(2);
  expect(Object.values(after.byId).reduce((n,p)=>n+p.needHours,0)).toBe(80);
  expect(after.byId[childId]).toMatchObject({name:'Bewaar mijn invoer',needHours:40});
  expect(after.byId.P.needHours).toBe(40);
});

test('a split result URL cannot grant management permissions or select a result for a company viewer',async({browser,context,request,baseURL})=>{
  const headers=await seed({request,context,baseURL}),email='split-viewer-'+crypto.randomUUID()+'@example.test';
  const user=await request.put('/api/users',{headers,data:{email,role:'viewer',active:true,displayName:'Lezer'}});
  expect(user.ok(),await user.text()).toBe(true);
  const current=await request.get('/api/state?payload=raw-state',{headers});
  const response=await request.post('/api/project-split',{headers,data:{
    action:'split',baseVersion:Number(current.headers()['x-cws-version']),operationId:crypto.randomUUID(),
    sourceProjectId:'P',newName:'Hal Zuid',newNumber:'100-2',transfers:[{key:'budget:',hours:40}]
  }});
  expect(response.ok(),await response.text()).toBe(true);
  const {projectId}=await response.json();
  const viewer=await browser.newContext({baseURL,extraHTTPHeaders:{'X-CWS-Local-User-Email':email}});
  try{
    const selected=await viewer.request.post('/api/companies',{headers:{Origin:baseURL},data:{action:'select',companyId:headers['X-CWS-Company']}});
    expect(selected.ok(),await selected.text()).toBe(true);
    const page=await viewer.newPage();
    await page.goto('/index.html?app=projecten&lang=nl&splitResult='+encodeURIComponent(projectId));
    await ready(page);
    const frame=page.frameLocator('#appFrame');
    await expect(frame.locator('#pa-project-select')).toHaveValue('P');
    await expect(frame.locator('[data-pa-open=invite]')).toHaveCount(0);
    expect(await page.evaluate(id=>[CWSProjectSplit.canSplit(),CWS_ProjectAccess.canManage(id),CWS.getState().ui.globalSearchTarget?.source==='project-split'],projectId)).toEqual([false,false,false]);
    const denied=await viewer.request.post('/api/project-split',{headers:{Origin:baseURL,'X-CWS-Company':headers['X-CWS-Company']},data:{action:'undo',projectId,baseVersion:(await response.json()).version}});
    expect(denied.status()).toBe(403);
  }finally{await viewer.close();}
});
