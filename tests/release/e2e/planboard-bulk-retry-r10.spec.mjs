import {openPlanboardMore} from '../helpers/planboard-more.mjs';
import {test,expect} from '@playwright/test';
import {dayPlanningB0,DAYPLANNING_DATE} from '../helpers/dayplanning-fixture.mjs';
const ADMIN='local-admin@cws.test',originalIds=['N01','N02','N03','Z01','Z02'];
const headers=(baseURL,id='')=>({Origin:new URL(baseURL).origin,'X-CWS-Local-User-Email':ADMIN,...(id?{'X-CWS-Company':id,Cookie:'cws_company='+id}:{})});
async function read(request,baseURL,id){const response=await request.get('/api/state?payload=raw-state',{headers:headers(baseURL,id)});expect(response.ok(),await response.text()).toBe(true);return {state:await response.json(),version:Number(response.headers()['x-cws-version'])};}
async function open({page,context,request,baseURL}){
 const created=await request.post('/api/platform',{headers:headers(baseURL),data:{name:'A09 confirmed timeout '+crypto.randomUUID(),ownerEmail:ADMIN,status:'active'}});expect(created.status(),await created.text()).toBe(201);const company=(await created.json()).company;
 const previous=await read(request,baseURL,company.id),saved=await request.put('/api/state',{headers:headers(baseURL,company.id),data:{state:dayPlanningB0(),baseVersion:previous.version}});expect(saved.ok(),await saved.text()).toBe(true);
 expect((await context.request.post('/api/companies',{headers:headers(baseURL),data:{action:'select',companyId:company.id}})).ok()).toBe(true);
 await page.setViewportSize({width:1680,height:1100});await page.goto('/index.html?app=capaciteit-dagplanning');await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');const f=page.frameLocator('#appFrame');await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');await page.waitForFunction(()=>CWS.getState().meta.v78PostBootIntegrityReason==='after-app-ready');
 expect(await page.evaluate(()=>CWS.persistNow('acceptance-baseline'))).toBe(true);return {f,company};
}
const copies=state=>state.planningAssignments.filter(row=>!originalIds.includes(row.id));
const sum=rows=>rows.reduce((total,row)=>total+row.hours,0);
test('A09 ordinary three-booking Ctrl-copy keeps its candidate IDs after a confirmed server commit loses its response, retry and comparison',async({page,context,request,baseURL},info)=>{
 const {f,company}=await open({page,context,request,baseURL}),baseline=await read(request,baseURL,company.id),attempts=[];
 const demandBefore=await page.evaluate(()=>CWS.gantt.dailyFacts(CWS.getState()).reduce((sum,row)=>sum+row.hours,0));
 let committed,releaseRetry,observedRetry;const allowRetry=new Promise(resolve=>releaseRetry=resolve),retrySeen=new Promise(resolve=>observedRetry=resolve);
 await page.route('**/api/state?**',async route=>{
  if(route.request().method()!=='PUT')return route.continue();
  const body=route.request().postDataJSON(),state=body.state||body,newRows=copies(state);
  if(newRows.length!==3)return route.continue();
  const attempt={baseVersion:Number(new URL(route.request().url()).searchParams.get('baseVersion')),ids:newRows.map(row=>row.id).sort(),rows:newRows};attempts.push(attempt);
  if(attempts.length===1){
   const response=await route.fetch();expect(response.ok(),await response.text()).toBe(true);committed={version:(await response.json()).version,state:(await read(request,baseURL,company.id)).state};
   // The server really committed the exact payload before the transport fails.
   expect(copies(committed.state).map(row=>row.id).sort()).toEqual(attempt.ids);await route.abort('timedout');
  }else{
   if(attempts.length===2){observedRetry();await allowRetry;}
   const response=await route.fetch();attempt.status=response.status();await route.fulfill({response});
  }
 });
 try{
  for(const id of ['N01','N02','N03'])await f.locator('[data-select-id="'+id+'"]:visible').last().check({timeout:6000});
  await openPlanboardMore(f);
  await f.locator('[data-scale=week]').click();
  await expect(f.locator('.dp-selectionbar')).toContainText('3 dagboekingen geselecteerd');
  const source=f.locator('.dp-block[data-assignment-id=N01]').last();await source.scrollIntoViewIfNeeded();const a=await source.boundingBox(),week=await f.locator('.dp-axis-cell[data-slot-date="'+DAYPLANNING_DATE+'"]').last().boundingBox();expect(a).toBeTruthy();expect(week).toBeTruthy();
  await page.keyboard.down('Control');try{await page.mouse.move(a.x+a.width/2,a.y+a.height/2);await page.mouse.down();await page.mouse.move(a.x+a.width/2+week.width,a.y+a.height/2,{steps:14});await page.mouse.up();}finally{await page.keyboard.up('Control');}
  await expect.poll(()=>committed?.version).toBeGreaterThan(baseline.version);
  await expect(f.locator('.dp-notice.is-error')).toBeVisible();await expect(page.locator('#storagePill')).not.toHaveAttribute('data-state','saved');
  expect(await page.evaluate(()=>CWS.hasPendingChanges())).toBe(true);expect(await page.evaluate(()=>CWS.storageStatus.unsynced)).toBe(true);
  expect(committed.state.planningAssignments).toHaveLength(8);expect(sum(copies(committed.state))).toBe(11);expect(copies(committed.state).every(row=>row.date==='2026-12-14')).toBe(true);
  expect(committed.state.planningAssignments.filter(row=>originalIds.includes(row.id))).toEqual(baseline.state.planningAssignments);
  await retrySeen;expect(attempts[1].ids).toEqual(attempts[0].ids);expect(attempts[1].rows).toEqual(attempts[0].rows);releaseRetry();
  await expect.poll(()=>page.evaluate(()=>CWS.storageStatus.conflictActionRequired)).toBe(true);expect(attempts[1].status).toBe(409);
  await expect(page.locator('#storageWarning')).toContainText('Uw wijzigingen zijn bewaard');await expect(page.locator('#storagePill')).not.toHaveAttribute('data-state','saved');
  const afterAmbiguous=await read(request,baseURL,company.id);expect(afterAmbiguous.version).toBe(committed.version);expect(copies(afterAmbiguous.state)).toEqual(copies(committed.state));
  await page.locator('#storageWarning').getByRole('button',{name:'Opnieuw vergelijken',exact:true}).click();
  await expect.poll(()=>page.evaluate(()=>CWS.hasPendingChanges())).toBe(false);await expect(page.locator('#storagePill')).toHaveAttribute('data-state','saved');
  const final=await read(request,baseURL,company.id),candidateIds=attempts[0].ids;expect(final.state.planningAssignments).toHaveLength(8);expect(copies(final.state).map(row=>row.id).sort()).toEqual(candidateIds);expect(copies(final.state)).toEqual(copies(committed.state));expect(sum(copies(final.state))).toBe(11);
  for(const attempt of attempts)expect(attempt.ids).toEqual(candidateIds);
  const actual=await f.locator('#cpRoot').evaluate((_,ids)=>{const state=parent.CWS.getState(),rows=state.planningAssignments.filter(row=>ids.includes(row.id)),metrics=CWS_DayPlanningModel.metrics(state,rows);return {assigned:metrics.assignedHours,machine:metrics.machineHours,demand:parent.CWS.gantt.dailyFacts(state).reduce((sum,row)=>sum+row.hours,0)};},candidateIds);
  expect(actual).toEqual({assigned:8,machine:5,demand:demandBefore});
  await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');expect((await page.evaluate(()=>CWS.getState().planningAssignments)).filter(row=>!['N01','N02','N03','Z01','Z02'].includes(row.id)).map(row=>row.id).sort()).toEqual(candidateIds);
  await info.attach('A09-confirmed-timeout-proof',{body:JSON.stringify({sourceVersion:baseline.version,firstCommittedVersion:committed.version,finalVersion:final.version,candidateIds,attempts:attempts.map(({baseVersion,ids,status})=>({baseVersion,ids,status})),bookings:final.state.planningAssignments.length,copiedHours:11,copiedAssignedHours:actual.assigned,copiedMachineHours:actual.machine,officialDemand:actual.demand}),contentType:'application/json'});
 }finally{releaseRetry();await page.unroute('**/api/state?**').catch(()=>{});}
});
