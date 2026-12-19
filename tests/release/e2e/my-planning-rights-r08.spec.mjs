import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {dayPlanningB0} from '../helpers/dayplanning-fixture.mjs';
import {openPlanboardMore} from '../helpers/planboard-more.mjs';

const admin='local-admin@cws.test';
const headers=(baseURL,email,id)=>({Origin:new URL(baseURL).origin,'X-CWS-Local-User-Email':email,...(id?{'X-CWS-Company':id,Cookie:'cws_company='+id}:{})});
async function company(request,baseURL,email){
  const created=await request.post('/api/platform',{headers:headers(baseURL,admin),data:{name:'A38 '+crypto.randomUUID(),ownerEmail:admin,status:'active'}});
  expect(created.status(),await created.text()).toBe(201);
  const {id}=(await created.json()).company,scope=headers(baseURL,admin,id);
  const before=await request.get('/api/state?payload=raw-state',{headers:scope});
  const state=dayPlanningB0();
  for(const person of [state.settings.tables.employees.find(p=>p.id==='JAN'),state.resources.byId.JAN])person.email=email;
  for(const person of [state.settings.tables.employees.find(p=>p.id==='AHMED'),state.resources.byId.AHMED])person.name='Jan';
  const own=state.planningAssignments.find(row=>row.id==='N03');
  own.notes='Eigen meetinstructie';own.location='Eigen locatie';
  const other=state.planningAssignments.find(row=>row.id==='N02');
  other.employeeIds=['PIET'];other.notes='Andere medewerker privé';
  const saved=await request.put('/api/state',{headers:scope,data:{state,baseVersion:Number(before.headers()['x-cws-version'])}});
  expect(saved.ok(),await saved.text()).toBe(true);
  return {id,scope};
}

for(const linked of [true,false]){
  test('A38 company viewer uses My planning and CSV without changing rights, linked='+linked,async({page,context,request,baseURL})=>{
    const email='viewer-'+crypto.randomUUID()+'@cws.test';
    const {id,scope}=await company(request,baseURL,linked?email:'other@cws.test');
    const created=await request.put('/api/users',{headers:scope,data:{email,role:'viewer',displayName:'Jan',active:true}});
    expect(created.ok(),await created.text()).toBe(true);
    await context.setExtraHTTPHeaders({'X-CWS-Local-User-Email':email});
    expect((await context.request.post('/api/companies',{headers:headers(baseURL,email),data:{action:'select',companyId:id}})).ok()).toBe(true);
    const viewer=headers(baseURL,email,id);
    const raw=()=>context.request.get('/api/state?payload=raw-state',{headers:viewer});
    const before=await raw();expect(before.headers()['x-cws-access-scope']).toBe('company');
    const content=await before.json();
    // A company viewer may read the entire company. My planning narrows the
    // presentation, while the separate project guest test checks the API scope.
    expect(content.planningAssignments).toHaveLength(5);
    await page.setViewportSize({width:1680,height:1100});
    await page.goto('/index.html?app=capaciteit-dagplanning&lang=nl');
    const f=page.frameLocator('#appFrame');
    await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
    await openPlanboardMore(f);await f.locator('[data-action=my-planning]').click();
    const rows=await f.locator('#cpRoot').evaluate(()=>CWS_DayPlanningBoard.getFilteredAssignments());
    expect(rows.map(r=>r.id).sort()).toEqual(linked?['N01','N03']:[]);
    if(linked)expect(rows.find(r=>r.id==='N03')).toMatchObject({title:'Maatcontrole',notes:'Eigen meetinstructie',location:'Eigen locatie'});
    else await expect(f.locator('.dp-notice')).toContainText('Je account is nog niet gekoppeld');
    await openPlanboardMore(f);
    const dl=page.waitForEvent('download');await f.locator('[data-action=export-csv]').click();
    const csv=await readFile(await (await dl).path(),'utf8');
    expect(csv.trimEnd().split('\r\n').slice(1)).toHaveLength(linked?2:0);
    if(linked)expect(csv).toContain('Maatcontrole');
    expect(csv).not.toMatch(/Lassen liggers|Platen boren|Nabewerken B2|Andere medewerker privé/);
    const write=await context.request.put('/api/state',{headers:viewer,data:{state:content,baseVersion:Number(before.headers()['x-cws-version'])}});
    expect(write.status()).toBe(403);
    expect((await (await raw()).json()).planningAssignments).toEqual(content.planningAssignments);
  });

  test('A38 restricted own-project viewer receives only scoped work in API and print, linked='+linked,async({page,context,request,baseURL})=>{
    const email='guest-'+crypto.randomUUID()+'@cws.test';
    const {id,scope}=await company(request,baseURL,linked?email:'other@cws.test');
    const invitation=await request.post('/api/invitations',{headers:scope,data:{email,displayName:'Jan',projectId:'P-26041',projectRole:'viewer',scopeKind:'own',departmentIds:[]}});
    expect(invitation.status(),await invitation.text()).toBe(201);
    const token=new URL((await invitation.json()).inviteUrl).searchParams.get('token');
    await context.setExtraHTTPHeaders({'X-CWS-Local-User-Email':email});
    const accepted=await context.request.post('/api/invitations',{headers:headers(baseURL,email),data:{action:'accept',token}});
    expect(accepted.ok(),await accepted.text()).toBe(true);
    const guest=headers(baseURL,email,id);
    const result=await context.request.get('/api/state?payload=raw-state',{headers:guest});
    expect(result.ok(),await result.text()).toBe(true);
    expect(result.headers()['x-cws-access-scope']).toBe('projects');
    const view=await result.json();
    expect(view.planningAssignments.map(row=>row.id).sort()).toEqual(linked?['N01','N03']:[]);
    expect(JSON.stringify(view)).not.toMatch(/Lassen liggers|Hal Zuid|P-26042|Andere medewerker privé/);
    if(linked)expect(view.planningAssignments.find(r=>r.id==='N03')).toMatchObject({notes:'Eigen meetinstructie',location:'Eigen locatie'});
    expect((await context.request.get('/api/state?chunkIndex=0',{headers:guest})).status()).toBe(403);
    expect((await context.request.put('/api/state',{headers:guest,data:{state:view,baseVersion:Number(result.headers()['x-cws-version'])}})).status()).toBe(403);
    const foreign=await company(request,baseURL,email);
    expect((await context.request.get('/api/state?payload=raw-state',{headers:headers(baseURL,email,foreign.id)})).status()).toBe(403);
    await page.goto('/index.html?app=capaciteit-dagplanning&lang=nl');
    await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','gantt');
    const f=page.frameLocator('#appFrame'),reader=f.locator('#projectGanttReader');
    await expect(reader).toBeVisible();
    await expect(reader).not.toContainText('Lassen liggers');
    if(!linked){
      await expect(reader).toContainText('Geen gegevens gevonden in de huidige planning.');
      await expect(reader.locator('.revision-info strong, .reader-print')).toHaveCount(0);
      return;
    }
    await expect(reader).toContainText('Maatcontrole');
    await reader.locator('.reader-print').click();
    await expect(f.locator('#cwsPrintDialog')).toBeVisible();
    await f.locator('#cwsPrint-scope').selectOption('all');
    await expect(f.locator('#cwsPrintConfirm')).toBeEnabled();
    const sheet=f.frameLocator('#cwsPrintPreview').locator('.gantt-print-page').first();
    await expect(sheet).toContainText('Maatcontrole');
    await expect(sheet).not.toContainText('Lassen liggers');
    await expect(sheet).not.toContainText('Hal Zuid');
  });
}
