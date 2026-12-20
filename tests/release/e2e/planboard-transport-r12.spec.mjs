import {test,expect} from '@playwright/test';
import {planboardProfileFixture} from '../performance/planboard-fixture.mjs';

test('H14 a partial read and a real edit retain all 2,000 interleaved bookings; changed history uses a complete read',async({page,context,baseURL,request})=>{
 const email='local-admin@cws.test',headers={Origin:new URL(baseURL).origin,'X-CWS-Local-User-Email':email};
 const response=await request.post('/api/platform',{headers,data:{name:'Range test '+crypto.randomUUID(),ownerEmail:email,status:'active'}});
 expect(response.status()).toBe(201);
 const {id}=(await response.json()).company;
 const scoped={...headers,'X-CWS-Company':id,Cookie:'cws_company='+id};
 const read=()=>request.get('/api/state?payload=raw-state',{headers:scoped});
 const before=await read(),state=planboardProfileFixture(100,2000);
 for(let i=1;i<2000;i+=2)state.planningAssignments[i].date='2027-01-18';
 const seed=await request.put('/api/state',{headers:scoped,data:{baseVersion:Number(before.headers()['x-cws-version']),state}});
 expect(seed.ok(),(await seed.text()).slice(0,200)).toBe(true);
 expect((await context.request.post('/api/companies',{headers,data:{action:'select',companyId:id}})).ok()).toBe(true);
 const initial=await (await read()).json();
 const cache='cws.r05:'+encodeURIComponent(email)+':'+encodeURIComponent(id)+':state';
 const route='/index.html?app=capaciteit-dagplanning&lang=nl';
 const frame=page.frameLocator('#appFrame');
 async function visit(format){
   const response=page.waitForResponse(r=>r.url().includes('/api/state?payload=raw-state')&&r.request().method()==='GET');
   await page.goto(route);await expect(frame.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
   await page.waitForFunction(()=>CWS.getState().meta.v78PostBootIntegrityReason==='after-app-ready');
   expect((await response).headers()['x-cws-board-encoding']).toBe(format);
   expect(await page.evaluate(()=>CWS.getState().planningAssignments.map(a=>[a.id,a.date]))).toEqual(initial.planningAssignments.map(a=>[a.id,a.date]));
 }
 await visit('columns-v1');
 await page.evaluate(([key,source])=>{source.planningAssignments[0].title='old visible title';localStorage.setItem(key,JSON.stringify(source));},[cache,initial]);
 await visit('range-v1');
 expect(await page.evaluate(()=>CWS.getState().planningAssignments[0].title)).toBe(initial.planningAssignments[0].title);
 await frame.locator('.dp-block[data-assignment-id="B0"]').first().press('Enter');
 const drawer=frame.getByTestId('dp-assignment-dialog');await drawer.locator('[data-activity-tab=comments]').click();
 await drawer.locator('[name=notes]').fill('R12 confirmed');
 const write=page.waitForResponse(r=>r.url().includes('/api/state')&&r.request().method()==='PUT');
 await drawer.getByTestId('dp-save').click();expect((await write).ok()).toBe(true);
 await expect(drawer).toHaveCount(0);await expect.poll(()=>page.evaluate(()=>Boolean(CWS.hasPendingChanges?.()||CWS.storageStatus?.unsynced||CWS.storageStatus?.remoteSaveInFlight))).toBe(false);
 const saved=await (await read()).json();
 expect(saved.planningAssignments).toHaveLength(2000);expect(saved.planningAssignments[0].notes).toBe('R12 confirmed');
 expect(saved.planningAssignments.slice(1)).toEqual(initial.planningAssignments.slice(1));
 await page.evaluate(([key,source])=>{source.planningAssignments[1].title='outdated history';localStorage.setItem(key,JSON.stringify(source));},[cache,initial]);
 // An edited booking adds fields, so a stale cache falls back to the full legacy document.
 await visit(undefined);
 expect(await page.evaluate(()=>CWS.getState().planningAssignments[0].notes)).toBe('R12 confirmed');
 expect(await page.evaluate(()=>CWS.getState().planningAssignments[1].title)).toBe(initial.planningAssignments[1].title);
});
