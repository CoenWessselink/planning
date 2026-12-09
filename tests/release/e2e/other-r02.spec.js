import { test, expect } from '@playwright/test';

import { DEFAULT_STATE_JSON } from '../../../functions/api/_shared.js';
import fs from 'node:fs/promises';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage});

const headers={'X-CWS-Local-User-Email':'local-admin@cws.test',Origin:(process.env.CWS_TEST_BASE_URL || 'http://127.0.0.1:8788')};
async function seed(request,{own=false,portalInvites=[],halfHour=false}={}){
  const response=await request.get('/api/state?payload=raw-state',{headers:{...headers,'X-CWS-State-Response':'raw-state'}});
  expect(response.ok()).toBe(true);
  const version=Number(response.headers()['x-cws-version']), st=JSON.parse(DEFAULT_STATE_JSON);
  st.portalInvites=structuredClone(portalInvites);
  st.ui.week={year:2026,week:49};st.ui.departmentPlanningDate='2026-12-01';
  st.settings.tables.departments=[{id:'QA',name:'QA',active:true}];st.departments={order:['QA'],byId:{QA:{id:'QA',name:'QA',active:true}}};
  st.projects.order=['OTHER-A','OTHER-B'];
  st.projects.byId={'OTHER-A':{id:'OTHER-A',nr:'R02-A',name:'Actieve taak',client:'Klant A',status:'Ingepland',start:'01-12-2026',needHours:0,deptHours:{}},'OTHER-B':{id:'OTHER-B',nr:'R02-B',name:'Gereed project',client:'Klant B',status:'Gereed',start:'01-12-2026',needHours:0,deptHours:{}}};
  st.resources.order=Array.from({length:20},(_,i)=>'QA-'+(i+1));
  st.resources.byId=Object.fromEntries(st.resources.order.map((id,i)=>[id,{id,name:'Medewerker '+(i+1),email:own&&i===0?'local-admin@cws.test':`person${i+1}@example.test`,dept:'QA',daily:8}]));
  st.planningAssignments=st.resources.order.map((id,i)=>({id:'OTHER-TASK-'+i,projectId:i===19?'OTHER-B':'OTHER-A',title:'Taak '+(i+1),date:'2026-12-01',startTime:'08:30',endTime:halfHour&&i===19?'09:00':'10:30',hours:halfHour&&i===19?0.5:2,departmentId:'QA',employeeIds:[id],source:'manual',hoursSource:'manual-assignment',status:i===19?'gereed':'gepland'}));
  st.allocations.byWeek={'2026-W49':[{id:'AL1',projectId:'OTHER-A',resId:'QA-1',hours:2}],'2026-W50':[{id:'AL2',projectId:'OTHER-B',resId:'QA-2',hours:3}],'2026-W49@A':[{id:'ALA',projectId:'OTHER-A',resId:'QA-1',hours:7}],'2026-W49@B':[{id:'ALB',projectId:'OTHER-A',resId:'QA-1',hours:11}]};
  st.transport={vehicles:[{id:'V1',name:'Wagen 1'}],drivers:[{id:'D1',name:'Chauffeur 1'}],locations:[],trips:[{id:'TR1',date:'2026-12-01',start:'08:00',end:'10:00',projectId:'OTHER-A',vehicleId:'V1',driverId:'D1',minutes:60,status:'Gepland'},{id:'TR2',date:'2026-12-01',start:'09:30',end:'10:30',projectId:'OTHER-B',vehicleId:'V1',driverId:'D1',minutes:60,status:'Gepland'},{id:'TR3',date:'2026-12-02',start:'09:30',end:'10:30',projectId:'OTHER-B',vehicleId:'V1',driverId:'D1',minutes:60,status:'Gepland'}]};
  const saved=await request.put('/api/state',{headers:{...headers,Origin:new URL(response.url()).origin,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(version)},data:{baseVersion:version,state:st}});
  expect(saved.ok()).toBe(true);
}
async function open(page,app){
  await page.goto(`/index.html?app=${app}`,{waitUntil:'domcontentloaded'});
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  await expect(page.locator('#appFrame')).toHaveAttribute('data-active-app',app);
  return page.frameLocator('#appFrame');
}
async function module(page,app){await page.evaluate(id=>Router.loadApp(id),app);await expect(page.locator('#appFrame')).toHaveAttribute('data-active-app',app);return page.frameLocator('#appFrame');}
async function downloadText(page,button){const wait=page.waitForEvent('download');await button.click();const file=await wait;return fs.readFile(await file.path(),'utf8');}

test.beforeEach(async({request,baseURL})=>{headers.Origin=new URL(baseURL).origin;await seed(request);});
test('R02 day view preserves chosen date, all resources and half-hour tasks',async({page,request})=>{
  await seed(request,{halfHour:true});
  await page.setViewportSize({width:1800,height:1100});
  const frame=await open(page,'afdelingsplanning-dag');
  const board=frame.locator('[data-testid="dayplanning-board"]'),date=frame.locator('[data-dp="date"]');
  await expect(board).toHaveAttribute('data-ready','true');
  await expect(board).toHaveAttribute('data-scale','detail');
  await expect(date).toHaveValue('2026-12-01');
  const snapshot=()=>{const state=CWS.getState();return JSON.stringify({resources:state.resources,assignments:state.planningAssignments,projects:state.projects,gantt:state.ganttV2});};
  const before=await page.evaluate(snapshot);
  await frame.locator('button[data-lens="people"]').click();
  const rows=frame.locator('.dp-resource-row[data-resource-kind="people"]');
  await expect(rows).toHaveCount(20);
  expect(await rows.evaluateAll(nodes=>nodes.map(node=>({id:node.dataset.resourceId,name:node.querySelector('.dp-row-label strong').textContent})))).toEqual(Array.from({length:20},(_,index)=>({id:'QA-'+(index+1),name:'Medewerker '+(index+1)})));
  const halfHour=frame.locator('.dp-block[data-assignment-id="OTHER-TASK-19"]');
  await halfHour.scrollIntoViewIfNeeded();
  await expect(halfHour).toBeVisible();
  await expect(halfHour).toHaveAttribute('title',/08:30–09:00/);
  const position=await halfHour.evaluate(block=>{
    const start=document.querySelector('[data-slot-start="08:00"]').getBoundingClientRect(),end=document.querySelector('[data-slot-start="09:00"]').getBoundingClientRect(),rect=block.getBoundingClientRect();
    return {start:rect.left,expectedStart:start.left+start.width/2,end:rect.right,expectedEnd:end.left};
  });
  expect(Math.abs(position.start-position.expectedStart)).toBeLessThan(1.5);
  expect(Math.abs(position.end-position.expectedEnd)).toBeLessThan(1.5);
  expect(await page.evaluate(()=>CWS.getState().planningAssignments.find(item=>item.id==='OTHER-TASK-19'))).toMatchObject({date:'2026-12-01',startTime:'08:30',endTime:'09:00',hours:0.5,employeeIds:['QA-20']});
  await date.fill('2026-12-03');
  await expect(frame.locator('.dp-axis-lower [data-slot-date]')).toHaveCount(12);
  expect(await frame.locator('.dp-axis-lower [data-slot-date]').evaluateAll(nodes=>[...new Set(nodes.map(node=>node.dataset.slotDate))])).toEqual(['2026-12-03']);
  await frame.locator('[data-action="next"]').click();
  await expect(date).toHaveValue('2026-12-04');
  await frame.locator('[data-action="prev"]').click();
  await expect(date).toHaveValue('2026-12-03');
  const month=await module(page,'afdelingsplanning-maand');
  await expect(month.locator('[data-testid="dayplanning-board"]')).toHaveAttribute('data-scale','month');
  await expect(month.locator('[data-dp="date"]')).toHaveValue('2026-12-03');
  await month.locator('[data-dp="date"]').fill('2027-01-31');
  await expect(month.locator('[data-dp="date"]')).toHaveValue('2027-01-31');
  const months=month.locator('.dp-axis-lower [data-slot-date]');
  await expect(months).toHaveCount(12);
  expect(await months.evaluateAll(nodes=>nodes.map(node=>node.dataset.slotDate))).toEqual(Array.from({length:12},(_,index)=>`2027-${String(index+1).padStart(2,'0')}-01`));
  expect(await month.locator('body').evaluate(()=>CWS_DayPlanningBoard.getRange())).toMatchObject({start:'2027-01-01',end:'2027-12-31',count:12});
  await month.locator('[data-action="next"]').click();
  await expect(month.locator('[data-dp="date"]')).toHaveValue('2028-01-01');
  await expect(months).toHaveCount(12);
  await expect(months.first()).toHaveAttribute('data-slot-date','2028-01-01');
  await expect(months.last()).toHaveAttribute('data-slot-date','2028-12-01');
  expect(await month.locator('body').evaluate(()=>CWS_DayPlanningBoard.getRange())).toMatchObject({start:'2028-01-01',end:'2028-12-31',count:12});
  await month.locator('[data-action="prev"]').click();
  await expect(month.locator('[data-dp="date"]')).toHaveValue('2027-01-01');
  expect(await page.evaluate(snapshot)).toBe(before);
});
test('R02 unknown employee identity reveals no other employee tasks',async({page})=>{
  const frame=await open(page,'mijnwerk');
  await expect(frame.locator('.cp-content')).toContainText('nog niet aan een medewerker gekoppeld');
  await expect(frame.locator('[data-assignment-id]')).toHaveCount(0);
});
test('R02 planboard status filters real assignments and moving preserves identity',async({page})=>{
  const frame=await open(page,'planbord');
  await expect(frame.locator('.pb-assignment')).toHaveCount(20);
  await frame.locator('#statusFilter').selectOption('Gereed');
  await expect(frame.locator('.pb-assignment')).toHaveCount(1);
  await expect(frame.locator('.pb-assignment')).toContainText('Taak 20');
  await frame.locator('#statusFilter').selectOption('Alle');
  await frame.locator('[data-assignment-id="OTHER-TASK-0"]').dragTo(frame.locator('.pb-cell[data-row-id="QA-2"][data-col-id="d4"]'));
  const moved=await page.evaluate(()=>CWS.getState().planningAssignments.filter(a=>a.id==='OTHER-TASK-0'));
  expect(moved).toHaveLength(1);expect(moved[0].date).toBe('2026-12-03');expect(moved[0].employeeIds).toEqual(['QA-2']);
});
test('R02 reports isolate Live/A/B and CSV matches resource preview',async({page})=>{
  const frame=await open(page,'rapporten');
  await frame.locator('#scope').selectOption('all');
  await expect(frame.locator('#previewRows')).toContainText('2');
  const live=await downloadText(page,frame.locator('#exportBtn'));
  expect(live).toContain('R02-A');expect(live).toContain('R02-B');expect(live).not.toContain(';20');
  await frame.locator('#scenarioSel').selectOption('A');
  await expect(frame.locator('#previewRows tr').filter({hasText:'R02-A'})).toContainText('7');
  await frame.locator('#templates').getByText('Resource belasting (week)',{exact:true}).click();
  await expect(frame.locator('#h1')).toHaveText('Resource');
  await expect(frame.locator('#previewRows')).toContainText('Medewerker 1');
  const resource=await downloadText(page,frame.locator('#exportBtn'));
  expect(resource).toContain('Resource');expect(resource).toContain('Medewerker 1');expect(resource).not.toContain('Opdrachtgever');
});
test('R02 transport detects partial overlap and exports only visible day',async({page})=>{
  const frame=await open(page,'transport');
  await expect(frame.locator('#body tr.conflict')).toHaveCount(2);
  await frame.locator('#dateFilter').fill('2026-12-02');
  await expect(frame.locator('#body tr')).toHaveCount(1);
  const csv=await downloadText(page,frame.locator('#export'));
  expect(csv).toContain('2026-12-02');expect(csv).not.toContain('2026-12-01');
  await frame.locator('[data-edit]').click();
  await frame.locator('#tEnd').fill('08:00');
  await frame.getByRole('button',{name:'Opslaan',exact:true}).click();
  await expect(frame.locator('#tEnd')).toBeVisible();
  expect(await page.evaluate(()=>CWS.getState().transport.trips.find(r=>r.id==='TR3').end)).toBe('10:30');
});

test('R02 project delete can save, reload, edit another project and restore linked data',async({page,request})=>{
  await open(page,'projecten');
  const expected=await page.evaluate(()=>({assignments:CWS.getState().planningAssignments.filter(a=>a.projectId==='OTHER-A').length,trips:CWS.getState().transport.trips.filter(a=>a.projectId==='OTHER-A').length}));
  const removal=await page.evaluate(()=>{CWS.recovery.setRecoveryLock(2,'R02 browser regression');return CWS.projects.remove('OTHER-A');});
  expect(removal.ok).toBe(true);
  expect(await page.evaluate(()=>CWS.persistNow('r02-delete-test'))).toBe(true);
  await expect.poll(()=>page.evaluate(()=>CWS.storageStatus.unsynced)).toBe(false);
  await page.reload({waitUntil:'domcontentloaded'});
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  expect(await page.evaluate(()=>Boolean(CWS.getState().projects.byId['OTHER-A']))).toBe(false);
  const edit=await page.evaluate(()=>CWS.mutate('project_updated',{projectId:'OTHER-B'},s=>{s.projects.byId['OTHER-B'].name='Gewijzigd na verwijderen';}));
  expect(edit.ok).toBe(true);
  expect(await page.evaluate(()=>CWS.persistNow('r02-after-delete-edit'))).toBe(true);
  await expect.poll(()=>page.evaluate(()=>CWS.storageStatus.unsynced)).toBe(false);
  const response=await request.get('/api/state?payload=raw-state',{headers:{...headers,'X-CWS-State-Response':'raw-state'}});
  expect(response.ok()).toBe(true);
  const saved=await response.json();expect(saved.projects.byId['OTHER-B'].name).toBe('Gewijzigd na verwijderen');expect(saved.projectTrash['OTHER-A'].project.nr).toBe('R02-A');
  expect((await page.evaluate(()=>CWS.projects.restore('OTHER-A'))).ok).toBe(true);
  expect(await page.evaluate(()=>CWS.persistNow('r02-restore-test'))).toBe(true);
  await expect.poll(()=>page.evaluate(()=>CWS.storageStatus.unsynced)).toBe(false);
  await page.reload({waitUntil:'domcontentloaded'});await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  expect(await page.evaluate(()=>({assignments:CWS.getState().planningAssignments.filter(a=>a.projectId==='OTHER-A').length,trips:CWS.getState().transport.trips.filter(a=>a.projectId==='OTHER-A').length}))).toEqual(expected);
});

test('R02 admin can provision real department scope and the account list reflects it',async({page,request})=>{
  const frame=await open(page,'rollenrechten');
  await expect(frame.locator('[data-accounts-list]')).toContainText('local-admin@cws.test');
  await frame.locator('[data-new-account]').click();
  await frame.locator('[data-account-field="email"]').fill('r02-department@cws.test');
  await frame.locator('[data-account-field="name"]').fill('Afdelingsplanner QA');
  await frame.locator('[data-account-field="role"]').selectOption('afdelingsplanner');
  await frame.locator('[data-account-dept="QA"]').check();
  await frame.getByRole('button',{name:'Account opslaan',exact:true}).click();
  await expect(frame.locator('[data-account-form]')).toHaveCount(0);
  await expect(frame.locator('[data-accounts-list]')).toContainText('r02-department@cws.test');
  const response=await request.get('/api/users',{headers});expect(response.ok()).toBe(true);
  const account=(await response.json()).users.find(row=>row.email==='r02-department@cws.test');expect(account.role).toBe('afdelingsplanner');expect(account.departmentIds).toEqual(['QA']);
});

test('R02 scoped planner saves own board move and capacity while other departments remain read only',async({page,request})=>{
  const base=await request.get('/api/state?payload=raw-state',{headers});const st=await base.json(),version=Number(base.headers()['x-cws-version']);
  st.settings.tables.departments.push({id:'OTHER',name:'Andere afdeling',active:true});st.departments.order.push('OTHER');st.departments.byId.OTHER={id:'OTHER',name:'Andere afdeling'};
  st.resources.byId['QA-20'].dept='OTHER';st.planningAssignments[19].departmentId='OTHER';
  const write=await request.put('/api/state',{headers,data:{baseVersion:version,state:st}});expect(write.ok(),await write.text()).toBe(true);
  const account=await request.put('/api/users',{headers,data:{email:'r02-department@cws.test',displayName:'Afdelingsplanner QA',role:'afdelingsplanner',departmentIds:['QA'],active:true}});expect(account.ok(),await account.text()).toBe(true);
  await page.setExtraHTTPHeaders({'X-CWS-Local-User-Email':'r02-department@cws.test'});
  const frame=await open(page,'planbord');
  expect(await page.evaluate(()=>CWS.getCurrentUser().departmentIds)).toEqual(['QA']);
  await expect(frame.locator('[data-assignment-id="OTHER-TASK-19"]')).toHaveAttribute('draggable','false');
  await expect(frame.locator('[data-assignment-id="OTHER-TASK-0"]')).toHaveAttribute('draggable','true');
  await expect(frame.locator('.pb-note[contenteditable="true"]')).toHaveCount(0);
  await frame.locator('[data-assignment-id="OTHER-TASK-0"]').dragTo(frame.locator('.pb-cell[data-row-id="QA-2"][data-col-id="d4"]'));
  const saved=await page.evaluate(async()=>{
    const baseline=await(await fetch('/api/state?payload=raw-state')).json(), next=CWS.getState(), paths=[];
    function diff(a,b,path){if(JSON.stringify(a)===JSON.stringify(b))return;if(a&&b&&typeof a==='object'&&typeof b==='object'&&!Array.isArray(a)&&!Array.isArray(b)){new Set([...Object.keys(a),...Object.keys(b)]).forEach(key=>diff(a[key],b[key],path+'.'+key));}else paths.push(path);}
    diff(baseline,next,'state');
    return {ok:await CWS.persistNow('r02-scoped-board'),error:CWS.storageStatus.lastError,differencePaths:paths};
  });expect(saved.ok,JSON.stringify(saved)).toBe(true);
  await expect.poll(()=>page.evaluate(()=>CWS.storageStatus.unsynced)).toBe(false);
  const remote=await request.get('/api/state?payload=raw-state',{headers});expect((await remote.json()).planningAssignments.find(a=>a.id==='OTHER-TASK-0').date).toBe('2026-12-03');
  await page.evaluate(()=>sessionStorage.setItem('cws.capacity.r02',JSON.stringify({mode:'week',anchor:'2026-11-30',weeks:8,status:'Alle',dept:'',open:{},departmentsOpen:{},showHeatmap:true,showProjects:true,showSummaries:true,compact:true})));
  const capacity=await module(page,'capaciteit');await expect(capacity.locator('body')).toHaveAttribute('data-capacity-ready','true');
  await capacity.locator('#staffingBtn').click();
  await capacity.locator('[data-capacity-department="OTHER"]').click();
  await expect(capacity.locator('[data-cap-hours="2026-12-01"]')).toBeDisabled();
  await expect(capacity.locator('#modalOk')).toBeDisabled();
  await capacity.locator('#modalCancel').click();
  await capacity.locator('#staffingBtn').click();
  await capacity.locator('[data-capacity-department="QA"]').click();
  await expect(capacity.locator('[data-cap-hours="2026-12-01"]')).toBeEnabled();
  await capacity.locator('[data-cap-hours="2026-12-01"]').fill('0');
  await capacity.locator('#modalOk').click();
  const savedCapacity=await page.evaluate(async()=>({ok:await CWS.persistNow('r02-scoped-capacity'),error:CWS.storageStatus.lastError}));expect(savedCapacity.ok,JSON.stringify(savedCapacity)).toBe(true);
  await expect.poll(()=>page.evaluate(()=>CWS.storageStatus.unsynced)).toBe(false);
  await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  expect(await page.evaluate(()=>CWS.getState().capacity.availabilityOverrides.QA['2026-12-01'].hours)).toBe(0);
  const otherFrame=await module(page,'projectplanning');await expect(otherFrame.locator('#add')).toBeDisabled();
});

test('R02 scoped save conflict merges permitted work over a newer project without replacing it',async({page,request})=>{
  const account=await request.put('/api/users',{headers,data:{email:'r02-department@cws.test',displayName:'Afdelingsplanner QA',role:'afdelingsplanner',departmentIds:['QA'],active:true}});expect(account.ok()).toBe(true);
  await page.setExtraHTTPHeaders({'X-CWS-Local-User-Email':'r02-department@cws.test'});
  const frame=await open(page,'planbord');
  const remote=await request.get('/api/state?payload=raw-state',{headers});const newer=await remote.json(),version=Number(remote.headers()['x-cws-version']);
  newer.projects.byId['OTHER-A'].name='Projectwijziging door beheerder';
  expect((await request.put('/api/state',{headers,data:{baseVersion:version,state:newer}})).ok()).toBe(true);
  await frame.locator('[data-assignment-id="OTHER-TASK-0"]').dragTo(frame.locator('.pb-cell[data-row-id="QA-2"][data-col-id="d4"]'));
  expect(await page.evaluate(()=>CWS.persistNow('r02-scoped-concurrent'))).toBe(false);
  expect(await page.evaluate(()=>CWS.storageStatus.conflictActionRequired)).toBe(true);
  const retry=await page.evaluate(async()=>({ok:await CWS.retryRemoteSave('r02-scoped-conflict'),error:CWS.storageStatus.lastError}));expect(retry.ok,JSON.stringify(retry)).toBe(true);
  await expect.poll(()=>page.evaluate(()=>CWS.storageStatus.unsynced)).toBe(false);
  const final=await(await request.get('/api/state?payload=raw-state',{headers})).json();
  expect(final.projects).toEqual(newer.projects);expect(final.settings).toEqual(newer.settings);
  expect(final.planningAssignments.find(a=>a.id==='OTHER-TASK-0').date).toBe('2026-12-03');
  expect(await page.evaluate(()=>CWS.getCurrentUser().role)).toBe('afdelingsplanner');
});

test('R02 historical invitation note preserves name, department and unsent status through reload and revocation',async({page,request})=>{
  const historical={id:'r02-historical-invitation',name:'Nieuwe medewerker',email:'invited@example.test',departmentId:'QA',role:'viewer',invitedAt:'2026-12-01T10:00:00.000Z',expiresAt:'2026-12-15T10:00:00.000Z',status:'registered_not_sent',sentAt:null,tokenHash:'a'.repeat(64)};
  await seed(request,{portalInvites:[historical]});
  const mailRequests=[];page.on('request',request=>{if(/\/api\/(mail|invite)/.test(new URL(request.url()).pathname))mailRequests.push(request.url());});
  const frame=await open(page,'rollenrechten');await expect(frame.locator('[data-company-users]')).toHaveText('Medewerker uitnodigen');await expect(frame.locator('[data-new-invite]')).toHaveCount(0);
  await frame.locator('[data-roles-tab="invites"]').click();await frame.locator('[data-invitation-notes] summary').click();await expect(frame.locator('[data-role-panel="invites"]')).toContainText('invited@example.test');await expect(frame.locator('[data-role-panel="invites"]')).toContainText('Geregistreerd; niet verzonden');
  expect(await page.evaluate(()=>CWS.getState().portalInvites.at(-1))).toMatchObject(historical);
  expect(await page.evaluate(()=>CWS.persistNow('r02-historical-invitation-preserve'))).toBe(true);
  await page.reload({waitUntil:'domcontentloaded'});await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');expect(await page.evaluate(()=>CWS.getState().portalInvites.at(-1))).toMatchObject(historical);
  await frame.locator('[data-roles-tab="invites"]').click();await frame.locator('[data-invitation-notes] summary').click();await frame.locator('[data-revoke-invite]').click();expect(await page.evaluate(()=>CWS.persistNow('r02-historical-invitation-revoke'))).toBe(true);
  await page.reload({waitUntil:'domcontentloaded'});await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await frame.locator('[data-roles-tab="invites"]').click();await frame.locator('[data-invitation-notes] summary').click();await expect(frame.locator('[data-role-panel="invites"]')).toContainText('Ingetrokken');
  const stored=await request.get('/api/state?payload=raw-state',{headers});expect(stored.ok()).toBe(true);const invite=(await stored.json()).portalInvites.at(-1);expect(invite).toMatchObject(historical);expect(invite.revokedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);expect(invite.token).toBeUndefined();expect(mailRequests).toEqual([]);
});
