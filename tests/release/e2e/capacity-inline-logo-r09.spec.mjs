import {internalCompanyStorage} from '../helpers/internal-company.mjs';
import {test,expect} from '@playwright/test';
test.use({storageState:internalCompanyStorage});
import { selectApp } from '../helpers/app-navigation.mjs';
import fs from 'node:fs';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';

const PID='logo-r09',ANCHOR='2026-11-30',LOGO_TIME='2026-01-02T03:04:05.000Z';
const PNG=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6zQAAAABJRU5ErkJggg==','base64');
const LOGO={dataUrl:'data:image/png;base64,'+PNG.toString('base64'),name:'logo-regressie.png',type:'image/png',size:PNG.length,updatedAt:LOGO_TIME};
test.use({viewport:{width:1440,height:960}});
const headers=baseURL=>({'X-CWS-Local-User-Email':'local-admin@cws.test',Origin:new URL(baseURL).origin});
async function serverState(request,baseURL){const r=await request.get('/api/state?payload=raw-state',{headers:headers(baseURL)});expect(r.ok(),await r.text()).toBe(true);return{version:Number(r.headers()['x-cws-version']),state:await r.json()};}
async function seed(request,baseURL){
  const before=await serverState(request,baseURL),state=JSON.parse(DEFAULT_STATE_JSON);state.company={name:'Logo opslagcontrole',logo:LOGO};state.settings.tables.departments=[{id:'PR',name:'Productie',active:true}];state.settings.tables.employees=[];
  state.projects.order=[PID];state.projects.byId={[PID]:{id:PID,nr:'LOGO-R09',name:'Capaciteit met bedrijfslogo',status:'Ingepland',start:'30-11-2026'}};state.projects.deptHours=[{id:'B',projectId:PID,deptId:'PR',hours:10.68}];state.ui.selectedProjectId=PID;
  state.ganttV2.byProject={[PID]:{rows:[{id:'T',name:'Laswerk',type:'task',department:'PR',hoursMode:'manual',manualHours:10.68,hours:10.68}],sched:{T:{start:ANCHOR,end:'2026-12-02',explicitRange:true}},revisions:[]}};state.planningAssignments=[];
  const r=await request.put('/api/state',{headers:{...headers(baseURL),'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(before.version)},data:{baseVersion:before.version,state}});expect(r.ok(),await r.text()).toBe(true);
}
async function ready(page){await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await expect(page.frameLocator('#appFrame').locator('body')).toHaveAttribute('data-capacity-ready','true');}
async function open(page){
  await page.addInitScript(({anchor,pid})=>{if(window.top!==window)return;sessionStorage.setItem('cws.capacity.r02',JSON.stringify({mode:'day',anchor,weeks:6,status:'Ingepland',dept:'PR',open:{[pid]:true},showHeatmap:true,showProjects:true,showSummaries:true,compact:true,columnWidth:88}));},{anchor:ANCHOR,pid:PID});
  await page.goto('/index.html?app=capaciteit',{waitUntil:'domcontentloaded'});await ready(page);return page.frameLocator('#appFrame');
}
async function synced(page){
  await expect.poll(()=>page.evaluate(()=>({mode:CWS.storageStatus.mode,source:CWS.storageStatus.stateSource,pending:CWS.storageStatus.unsynced,conflict:CWS.storageStatus.conflictActionRequired,previous:!!CWS.storageStatus.pendingFromPreviousSession,saving:CWS.storageStatus.remoteSaveInFlight,queued:CWS.storageStatus.remoteSaveQueued}))).toEqual({mode:'api',source:'remote-d1',pending:false,conflict:false,previous:false,saving:false,queued:false});
  await expect(page.locator('#storageWarning')).toBeHidden();
}
async function persist(page){expect(await page.evaluate(()=>CWS.persistNow('capacity-inline-logo-proof'))).toBe(true);await synced(page);}
const hours=page=>page.evaluate(pid=>CWS.gantt.dailyEditSources(CWS.getState(),{projectId:pid,start:'2026-11-30',end:'2026-12-02'}).filter(s=>s.taskId==='T').map(s=>s.hours),PID);
async function keys(page){return page.evaluate(()=>{const c=CWSCompany.get(),prefix=`cws.r05:${encodeURIComponent(c.email.trim().toLowerCase())}:${encodeURIComponent(c.companyId)}:`;return{state:prefix+'state',base:prefix+'pending-base'};});}
async function installPendingLogo(page,storageKeys,logo){
  return page.evaluate(({storageKeys,logo})=>{const base=structuredClone(CWS.getState()),pending=structuredClone(base);pending.company.logo=logo;pending.meta.dirty=true;localStorage.setItem(storageKeys.base,JSON.stringify({version:CWS.storageStatus.remoteVersion,state:base}));localStorage.setItem(storageKeys.state,JSON.stringify(pending));return JSON.parse(localStorage.getItem(storageKeys.state)).meta.dirty;},{storageKeys,logo});
}
test.beforeEach(async({request,baseURL})=>seed(request,baseURL));

test('a confirmed inline save reloads cleanly with a PNG logo even when quota leaves a dirty cache and a legacy logo timestamp differs',async({page,request,baseURL})=>{
  const f=await open(page),storageKeys=await keys(page);await synced(page);
  // Reproduce the real recovery condition deterministically: the dirty snapshot
  // fits, but the clean replacement after the server confirmation exceeds quota.
  await page.evaluate(({state})=>{const original=Storage.prototype.setItem;window.__logoQuotaRejected=0;Storage.prototype.setItem=function(key,value){if(this===localStorage&&key===state&&JSON.parse(value).meta?.dirty===false){window.__logoQuotaRejected++;throw new DOMException('Controlled clean-snapshot quota exhaustion','QuotaExceededError');}return original.call(this,key,value);};},storageKeys);
  const cell=f.locator(`[data-row-id="project:${PID}"] [data-col="0"]`);await expect(cell).toHaveText('3,56');await cell.click();await cell.locator('[data-cap-inline-hours]').fill('10');await cell.locator('[data-cap-inline-hours]').press('Enter');await expect(cell).toHaveText('10');await persist(page);
  expect(await page.evaluate(()=>window.__logoQuotaRejected)).toBeGreaterThan(0);expect(await page.evaluate(()=>CWS.storageStatus.localSnapshotQuotaExceeded)).toBe(true);
  expect(await page.evaluate(({state,pid})=>{const cached=JSON.parse(localStorage.getItem(state));return{dirty:cached.meta.dirty,hours:cached.ganttV2.byProject[pid].rows.find(r=>r.id==='T').dailyHoursOverrides['2026-11-30']};},{...storageKeys,pid:PID})).toEqual({dirty:true,hours:10});
  await page.reload({waitUntil:'domcontentloaded'});await ready(page);await synced(page);expect(await hours(page)).toEqual([10,3.56,3.56]);expect(await page.evaluate(()=>CWS.getState().company.logo)).toEqual(LOGO);
  await selectApp(page, 'gantt');await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','gantt');await expect(page.frameLocator('#appFrame').locator('#tableRows tr[data-id="T"] [data-k="hours"]')).toHaveValue('17,12');await selectApp(page, 'capaciteit');await ready(page);await synced(page);await persist(page);
  const confirmed=await serverState(request,baseURL);expect(confirmed.state.company.logo).toEqual(LOGO);
  // R08 caches used uploadedAt and could invent a different timestamp at load.
  // The actual logo and all planning values are already confirmed on the server.
  const legacy={...LOGO,uploadedAt:'2026-12-01T22:33:44.000Z'};delete legacy.updatedAt;expect(await installPendingLogo(page,storageKeys,legacy)).toBe(true);
  await page.reload({waitUntil:'domcontentloaded'});await ready(page);await synced(page);expect(await page.evaluate(()=>CWS.getState().company.logo)).toEqual(LOGO);expect(await hours(page)).toEqual([10,3.56,3.56]);expect((await serverState(request,baseURL)).version).toBe(confirmed.version);
  await persist(page);await page.reload({waitUntil:'domcontentloaded'});await ready(page);await synced(page);const repeated=await serverState(request,baseURL);expect(repeated.state.company.logo).toEqual(confirmed.state.company.logo);expect(repeated.state.projects.deptHours).toEqual(confirmed.state.projects.deptHours);expect(repeated.state.ganttV2.byProject[PID]).toEqual(confirmed.state.ganttV2.byProject[PID]);expect(await hours(page)).toEqual([10,3.56,3.56]);
});

test('a genuinely different PNG in pending local work still requires conflict review and cannot overwrite the server automatically',async({page,request,baseURL})=>{
  await open(page);await persist(page);const storageKeys=await keys(page),before=await serverState(request,baseURL),image=fs.readFileSync(new URL('../../../assets/tasche-logo.png',import.meta.url)),different={...LOGO,dataUrl:'data:image/png;base64,'+image.toString('base64'),size:image.length,uploadedAt:LOGO_TIME};delete different.updatedAt;
  expect(different.dataUrl).not.toBe(LOGO.dataUrl);expect(await installPendingLogo(page,storageKeys,different)).toBe(true);await page.reload({waitUntil:'domcontentloaded'});await ready(page);
  await expect.poll(()=>page.evaluate(()=>({pending:CWS.storageStatus.unsynced,conflict:CWS.storageStatus.conflictActionRequired,previous:CWS.storageStatus.pendingFromPreviousSession}))).toEqual({pending:true,conflict:true,previous:true});await expect(page.locator('#storageWarning')).toBeVisible();await expect(page.getByRole('button',{name:'Opnieuw vergelijken',exact:true})).toBeVisible();expect(await page.evaluate(()=>CWS.getState().company.logo.dataUrl)).toBe(different.dataUrl);
  expect(await page.evaluate(()=>CWS.persistNow('capacity-inline-logo-conflict-proof'))).toBe(false);const after=await serverState(request,baseURL);expect(after.version).toBe(before.version);expect(after.state.company.logo).toEqual(LOGO);expect(await hours(page)).toEqual([3.56,3.56,3.56]);
});
