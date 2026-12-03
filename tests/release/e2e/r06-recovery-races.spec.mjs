import {test,expect} from '@playwright/test';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';

const ADMIN='local-admin@cws.test';
const headers=(baseURL,id)=>({Origin:new URL(baseURL).origin,'X-CWS-Local-User-Email':ADMIN,...(id?{'X-CWS-Company':id}:{})});

async function setup({page,context,baseURL}){
  const available=await context.request.get('/api/companies',{headers:headers(baseURL)});
  expect(available.ok(),await available.text()).toBe(true);
  const company=(await available.json()).companies.find(item=>item.id==='internal');
  expect(company,'Herstel wordt getest in de bestaande interne ontwikkelomgeving.').toBeTruthy();
  expect((await context.request.post('/api/companies',{headers:headers(baseURL),data:{action:'select',companyId:company.id}})).ok()).toBe(true);
  const initial=await context.request.get('/api/state?payload=raw-state',{headers:headers(baseURL,company.id)});
  expect(initial.ok(),await initial.text()).toBe(true);
  let version=Number(initial.headers()['x-cws-version']);const versions=[];
  for(const name of ['Oorspronkelijk ontwerp','Tweede ontwerp','Actuele uitvoering']){
    const state=JSON.parse(DEFAULT_STATE_JSON);
    state.projects={order:['REC-P'],byId:{'REC-P':{id:'REC-P',nr:'R06-REC',name,status:'In te plannen',needHours:0,deptHours:{}}},deptHours:[]};
    const saved=await context.request.put('/api/state',{headers:{...headers(baseURL,company.id),'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(version)},data:{state,baseVersion:version}});
    expect(saved.ok(),await saved.text()).toBe(true);version=(await saved.json()).version;versions.push(version);
  }
  await page.goto('/app/?app=importexport');
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','importexport');
  const frame=page.frameLocator('#appFrame');await frame.locator('[data-io-tab="recovery"]').click();
  await expect(frame.locator('[data-recovery-preview="'+versions[0]+'"]')).toBeVisible();
  return{frame,versions};
}

async function delayPreview(page,version){
  let route,payload,ready;const started=new Promise(resolve=>{ready=resolve;});
  await page.route('**/api/recovery?version='+version,async incoming=>{
    const response=await incoming.fetch();payload=await response.json();route=incoming;ready();
  });
  return{started,async release(){const response=page.waitForResponse(item=>new URL(item.url()).pathname==='/api/recovery'&&new URL(item.url()).searchParams.get('version')===String(version));await route.fulfill({json:payload});await response;}};
}

test('R06 laatst gekozen herstelpunt blijft geselecteerd bij reacties in omgekeerde volgorde',async({page,context,baseURL})=>{
  const {frame,versions}=await setup({page,context,baseURL}),delayed=await delayPreview(page,versions[0]);
  await frame.locator('[data-recovery-preview="'+versions[0]+'"]').click();await delayed.started;
  await frame.locator('[data-recovery-preview="'+versions[1]+'"]').click();
  const panel=frame.locator('[data-recovery-preview-panel]');
  await expect(panel).toContainText('Gekozen versie '+versions[1]);await expect(panel).toContainText('Tweede ontwerp');
  await delayed.release();
  await expect(panel).toContainText('Gekozen versie '+versions[1]);await expect(panel).not.toContainText('Gekozen versie '+versions[0]);
  await expect(frame.locator('[data-recovery-restore]')).toBeDisabled();
});

test('R06 annuleren tijdens laden blijft geannuleerd wanneer het herstelvoorbeeld later arriveert',async({page,context,baseURL})=>{
  const {frame,versions}=await setup({page,context,baseURL}),delayed=await delayPreview(page,versions[0]);
  const writes=[];page.on('request',request=>{if(request.method()==='POST'&&new URL(request.url()).pathname==='/api/recovery')writes.push(request.postDataJSON());});
  await frame.locator('[data-recovery-preview="'+versions[0]+'"]').click();await delayed.started;
  await frame.locator('[data-recovery-cancel]').click();await expect(frame.locator('[data-recovery-preview-panel]')).toBeHidden();
  await delayed.release();
  await expect(frame.locator('[data-recovery-preview-panel]')).toBeHidden();expect(writes).toEqual([]);
});
