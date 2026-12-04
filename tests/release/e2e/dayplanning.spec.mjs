import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {dayPlanningB0,DAYPLANNING_B0 as B0,DAYPLANNING_DATE} from '../helpers/dayplanning-fixture.mjs';

const ADMIN='local-admin@cws.test';
const unique=prefix=>`${prefix}-${crypto.randomUUID()}`;
const headers=(baseURL,companyId='',email=ADMIN)=>({Origin:new URL(baseURL).origin,'X-CWS-Local-User-Email':email,...(companyId?{'X-CWS-Company':companyId,Cookie:'cws_company='+companyId}:{})});
async function serverState(request,baseURL,company){const response=await request.get('/api/state?payload=raw-state',{headers:headers(baseURL,company.id)});expect(response.ok(),await response.text()).toBe(true);return{state:await response.json(),version:Number(response.headers()['x-cws-version'])};}
async function saveState(request,baseURL,company,state,version){const response=await request.put('/api/state',{headers:headers(baseURL,company.id),data:{state,baseVersion:version}});expect(response.ok(),await response.text()).toBe(true);return response;}
async function fixture(request,baseURL){
  const response=await request.post('/api/platform',{headers:headers(baseURL),data:{name:unique('Dagplanning B0'),ownerEmail:ADMIN,status:'active'}});expect(response.status(),await response.text()).toBe(201);
  const company=(await response.json()).company,before=await serverState(request,baseURL,company);
  await saveState(request,baseURL,company,dayPlanningB0(),before.version);return company;
}
async function openBoard(page,context,baseURL,company){
  const selected=await context.request.post('/api/companies',{headers:headers(baseURL),data:{action:'select',companyId:company.id}});expect(selected.ok(),await selected.text()).toBe(true);
  await page.goto('/index.html?app=capaciteit-dagplanning',{waitUntil:'domcontentloaded'});await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','capaciteit-dagplanning');
  const frame=page.frameLocator('#appFrame');await expect(frame.locator('[data-testid="dayplanning-board"]')).toHaveAttribute('data-ready','true');return frame;
}
async function expectTotals(frame,{required=B0.required,planned=B0.planned,unassigned=B0.unassigned,roster=B0.roster}={}){for(const [key,value]of Object.entries({required,planned,unassigned,roster}))await expect(frame.getByTestId('dp-metric-'+key)).toHaveText(String(value));}
async function editWork(frame,id){await frame.locator(`.dp-block[data-assignment-id="${id}"]`).last().dblclick({position:{x:35,y:18}});const dialog=frame.getByTestId('dp-assignment-dialog');await expect(dialog).toBeVisible();return dialog;}
async function saveDialog(dialog){await dialog.getByTestId('dp-save').click();await expect(dialog).not.toBeVisible();}
async function shareAPI(request,baseURL,company,email,assignmentId='N03',requireConfirmation=true){const response=await request.post('/api/planning-share',{headers:headers(baseURL,company.id),data:{action:'create',assignmentId,email,displayName:'Externe uitvoerder',requireConfirmation,sendEmail:false}});expect(response.status(),await response.text()).toBe(201);const data=await response.json();expect(data.emailSent).toBe(false);expect(data.deliveryStatus).toBe('not_requested');return data;}
async function pointerDrag(page,source,target,deltaX=0){await source.scrollIntoViewIfNeeded();const from=await source.boundingBox(),to=target?await target.boundingBox():from;expect(from).toBeTruthy();expect(to).toBeTruthy();await page.mouse.move(from.x+from.width/2,from.y+from.height/2);await page.mouse.down();await page.mouse.move(to.x+to.width/2+deltaX,to.y+to.height/2,{steps:15});await page.mouse.up();}
async function capture(page,info,name){const path=info.outputPath(name+'.png');await page.screenshot({path});await info.attach(name,{path,contentType:'image/png'});}

test('shared work opens for its exact recipient without membership and reconfirms the latest persisted work',async({browser,request,baseURL},info)=>{
  const company=await fixture(request,baseURL),email=unique('recipient')+'@example.test',invitation=await shareAPI(request,baseURL,company,email),url=new URL(invitation.shareUrl),token=url.searchParams.get('token');
  const recipient=await browser.newContext({baseURL,viewport:{width:390,height:844},extraHTTPHeaders:{'X-CWS-Local-User-Email':email}});
  try{
    const page=await recipient.newPage(),requested=[];page.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/'))requested.push(new URL(r.url()).pathname);});
    await page.goto(url.pathname+url.search);await expect(page.getByTestId('shared-work')).toContainText('Maatcontrole');await expect(page.getByTestId('shared-work')).toContainText('Hal Noord');await expect(page.locator('body')).not.toContainText('Hal Zuid');
    expect(await page.evaluate(()=>typeof window.CWSCompany)).toBe('undefined');expect(requested.every(path=>path==='/api/planning-share')).toBe(true);await expect(page.getByRole('link',{name:'Open planning',exact:true})).toHaveCount(0);
    const projection=await recipient.request.get('/api/planning-share?token='+token);const shared=await projection.json();expect(shared.grantsCompanyAccess).toBe(false);expect(shared.hasCompanyAccess).toBe(false);expect(shared.work.id).toBe('N03');
    await page.locator('#shareResponse [name="comment"]').fill('Maatcontrole ingepland.');await page.getByTestId('accept-work').click();await expect(page.getByTestId('share-response-status')).toHaveText('Bevestigd');
    const before=await serverState(request,baseURL,company),job=before.state.planningAssignments.find(a=>a.id==='N03');job.startTime='13:15';job.endTime='14:15';await saveState(request,baseURL,company,before.state,before.version);
    // The recipient is still looking at the earlier time: one click must not
    // silently approve a new job. The 409 refresh requires another explicit act.
    await page.getByTestId('accept-work').click();await expect(page.getByTestId('share-response-status')).toHaveText('Opnieuw bevestigen');await expect(page.getByTestId('shared-work')).toContainText('13:15–14:15');await expect(page.locator('body')).toContainText('De planning is tijdens je reactie veranderd.');
    await page.getByTestId('accept-work').click();await expect(page.getByTestId('share-response-status')).toHaveText('Bevestigd');
    for(const width of[390,320]){await page.setViewportSize({width,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth)).toBe(true);await capture(page,info,'shared-work-'+width);}
    const list=await request.get('/api/planning-share?assignmentId=N03',{headers:headers(baseURL,company.id)}),stored=(await list.json()).shares[0];expect(stored.confirmationValid).toBe(true);expect(stored.comment).toBe('Maatcontrole ingepland.');
    const wrong=await browser.newContext({baseURL,extraHTTPHeaders:{'X-CWS-Local-User-Email':'wrong-'+email}});try{const other=await wrong.newPage();await other.goto(url.pathname+url.search);await expect(other.getByRole('heading',{name:'Werkpakket niet beschikbaar'})).toBeVisible();await expect(other.getByTestId('shared-work')).toHaveCount(0);}finally{await wrong.close();}
  }finally{await recipient.close();}
});

test('B0 work, people and means show one source of hours; dropdown assignment persists after reload',async({page,context,request,baseURL},info)=>{
  await page.setViewportSize({width:1600,height:1000});const company=await fixture(request,baseURL),frame=await openBoard(page,context,baseURL,company);await expectTotals(frame);
  await frame.locator('.dp-block[data-assignment-id="N02"]').last().click({position:{x:35,y:18}});
  for(const lens of['people','resources','work']){await frame.locator(`[data-lens="${lens}"]`).click();await expectTotals(frame);await expect(frame.locator('.dp-selectionbar')).toContainText('1 dagboekingen geselecteerd');await expect(frame.locator('.dp-block[data-assignment-id="N02"].is-selected').first()).toBeVisible();}
  await frame.locator('[data-lens="people"]').click();await expect(frame.locator('.dp-resource-row[data-resource-id="JAN"] .dp-block[data-assignment-id="N01"]')).toHaveCount(1);await expect(frame.locator('.dp-resource-row[data-resource-id="PIET"] .dp-block[data-assignment-id="N01"]')).toHaveCount(1);
  await frame.locator('[data-lens="work"]').click();const dialog=await editWork(frame,'N02');await expect(dialog.locator('[name="projectId"]')).toHaveValue('P-26041');await expect(dialog.locator('[name="hours"]')).toHaveValue('6');await dialog.getByLabel('Medewerkers zoeken',{exact:true}).fill('Piet');await dialog.locator('[data-employee-id="PIET"]').check();await saveDialog(dialog);await expectTotals(frame,{planned:15,unassigned:0});
  await expect.poll(async()=>{const {state}=await serverState(request,baseURL,company);return state.planningAssignments.find(a=>a.id==='N02').employeeIds.slice().sort();}).toEqual(['JAN','PIET']);
  await page.reload({waitUntil:'domcontentloaded'});await expect(frame.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');await expectTotals(frame,{planned:15,unassigned:0});
  const persisted=await serverState(request,baseURL,company);expect(persisted.state.planningAssignments).toHaveLength(5);expect(persisted.state.planningAssignments.reduce((n,a)=>n+a.hours,0)).toBe(15);expect(persisted.state.projects.deptHours.map(r=>r.hours)).toEqual([12,4]);
  await capture(page,info,'b0-day-board');
});

test('quantity pools and readiness block invalid edits while actual and remaining hours survive D1 reload',async({page,context,request,baseURL})=>{
  await page.setViewportSize({width:1600,height:1000});const company=await fixture(request,baseURL),frame=await openBoard(page,context,baseURL,company);let dialog=await editWork(frame,'Z01');
  await dialog.getByLabel('Middelen zoeken',{exact:true}).fill('Hijsklemmen');await dialog.locator('[data-resource-id="KLEMMEN"]').check();await dialog.locator('[name="resourceQty:KLEMMEN"]').fill('3');await dialog.locator('[name="resourceQty:KLEMMEN"]').blur();await dialog.getByTestId('dp-save').click();await expect(dialog.getByTestId('dp-dialog-errors')).toBeVisible();
  expect((await serverState(request,baseURL,company)).state.planningAssignments.find(a=>a.id==='Z01').resourceBookings).toEqual([{resourceId:'BOOR',quantity:1}]);
  await dialog.locator('[name="resourceQty:KLEMMEN"]').fill('2');await dialog.locator('[name="resourceQty:KLEMMEN"]').blur();await saveDialog(dialog);
  dialog=await editWork(frame,'Z02');await dialog.locator('[name="releaseStatus"]').selectOption('released');await dialog.getByTestId('dp-save').click();await expect(dialog.getByTestId('dp-dialog-errors')).toContainText('Partij B2');
  await dialog.locator('[data-requirement-index="0"] [name="r-status"]').selectOption('ready');await dialog.locator('[name="actualHours"]').fill('1');await dialog.locator('[name="remainingHours"]').fill('1');await saveDialog(dialog);
  await page.reload({waitUntil:'domcontentloaded'});await expect(frame.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');dialog=await editWork(frame,'Z02');await expect(dialog.locator('[name="releaseStatus"]')).toHaveValue('released');await expect(dialog.locator('[name="actualHours"]')).toHaveValue('1');await expect(dialog.locator('[name="remainingHours"]')).toHaveValue('1');
});

test('ISO scales, search, columns and printed selection use the canonical work packages',async({page,context,request,baseURL})=>{
  await page.setViewportSize({width:1600,height:1000});const company=await fixture(request,baseURL),logo=await readFile(new URL('../../../assets/tasche-logo.png',import.meta.url));
  const uploaded=await request.post('/api/files?name=company-b0-logo.png',{headers:{...headers(baseURL,company.id),'Content-Type':'image/png'},data:logo});expect(uploaded.ok(),await uploaded.text()).toBe(true);const fileId=(await uploaded.json()).file.id;
  const branding=await request.patch('/api/company',{headers:headers(baseURL,company.id),data:{settings:{logoFileId:fileId}}});expect(branding.ok(),await branding.text()).toBe(true);const frame=await openBoard(page,context,baseURL,company);
  await frame.locator('[data-scale="day"]').click();await expect(frame.locator('.dp-axis-cell[data-slot-date]')).toHaveCount(28);
  await frame.locator('[data-scale="week"]').click();await expect(frame.locator('.dp-axis-cell[data-slot-date]')).toHaveCount(16);await expect(frame.locator('.dp-axis-cell[data-slot-date="2026-12-28"]')).toContainText('W53');await expect(frame.locator('.dp-axis-cell[data-slot-date="2027-01-04"]')).toContainText('W01');
  await frame.locator('[data-scale="month"]').click();await expect(frame.locator('.dp-axis-cell[data-slot-date]')).toHaveCount(12);await frame.locator('[data-scale="detail"]').click();await expect(frame.locator('[data-dp="date"]')).toHaveValue(DAYPLANNING_DATE);
  await frame.getByTestId('dp-search').fill('Nabewerken');await expect(frame.getByTestId('dp-metric-required')).toHaveText('2');const downloadWait=page.waitForEvent('download');await frame.locator('[data-action="export-csv"]').click();const download=await downloadWait,csv=await readFile(await download.path(),'utf8');expect(csv).toContain('Nabewerken B2');expect(csv).not.toContain('Lassen liggers');
  await frame.getByTestId('dp-search').fill('');await frame.locator('[data-action="toggle-layout"]').click();await frame.locator('[data-column="activity"]').focus();await page.keyboard.press('Alt+ArrowLeft');expect(await frame.locator('th[data-column]').evaluateAll(nodes=>nodes.slice(0,2).map(n=>n.dataset.column))).toEqual(['activity','project']);
  await frame.locator('[data-action="toggle-layout"]').click();await frame.locator('.dp-block[data-assignment-id="N03"]').last().click({position:{x:35,y:18}});await frame.locator('[data-action="print-selection"]').click();await expect(frame.locator('#cwsPrintConfirm')).toBeEnabled();const printed=frame.frameLocator('#cwsPrintPreview');await expect(printed.locator('body')).toContainText('Maatcontrole');await expect(printed.locator('body')).not.toContainText('Lassen liggers');await expect(printed.locator('img.print-logo')).toHaveAttribute('src','data:image/png;base64,'+logo.toString('base64'));expect(await printed.locator('img.print-logo').evaluate(img=>img.complete&&img.naturalWidth>100)).toBe(true);
});

test('mobile tap selection opens the same editable work and sharing explicitly creates a link without email',async({page,context,request,baseURL},info)=>{
  await page.setViewportSize({width:390,height:844});const company=await fixture(request,baseURL),frame=await openBoard(page,context,baseURL,company),card=frame.locator('.dp-mobile-card[data-assignment-id="N03"]');await expect(card).toBeVisible();await card.locator('[data-action="details"]').click();const dialog=frame.getByTestId('dp-assignment-dialog');await expect(dialog).toBeVisible();await expect(dialog.locator('[name="title"]')).toHaveValue('Maatcontrole');await dialog.getByRole('button',{name:'Delen / uitnodigen',exact:true}).click();
  const share=frame.getByTestId('dp-share-dialog'),email=unique('mobile-recipient')+'@example.test';await share.locator('[name="email"]').fill(email);await share.locator('[name="displayName"]').fill('Mobiele ontvanger');await share.getByTestId('dp-create-share').click();await expect(share.getByLabel('Deel-link',{exact:true})).toHaveValue(/\/planning-delen\/\?token=[a-f0-9]{64}/);await expect(share.locator('[data-share-output]')).toContainText('Deel-link aangemaakt.');
  const list=await request.get('/api/planning-share?assignmentId=N03',{headers:headers(baseURL,company.id)}),record=(await list.json()).shares[0];expect(record.email).toBe(email);expect(record.requireConfirmation).toBe(true);expect(record.deliveryStatus).toBe('not_requested');
  for(const width of[390,320]){await page.setViewportSize({width,height:844});const box=await share.boundingBox();expect(box.x).toBeGreaterThanOrEqual(0);expect(box.x+box.width).toBeLessThanOrEqual(width);await capture(page,info,'mobile-share-'+width);}
});

test('real pointer dragging adds people and arbitrary means; move and resize retain all work links',async({page,context,request,baseURL})=>{
  await page.setViewportSize({width:1680,height:1100});const company=await fixture(request,baseURL),frame=await openBoard(page,context,baseURL,company);
  await frame.locator('[data-action="people-picker"]').click();await pointerDrag(page,frame.locator('.dp-pickcard[data-payload*="PIET"] [data-pick-grip]'),frame.locator('.dp-block[data-assignment-id="N02"]').last());
  await expect.poll(async()=>{const {state}=await serverState(request,baseURL,company);return state.planningAssignments.find(a=>a.id==='N02').employeeIds.slice().sort();}).toEqual(['JAN','PIET']);await expectTotals(frame,{planned:15,unassigned:0});
  await frame.locator('[data-action="resources-picker"]').click();await pointerDrag(page,frame.locator('.dp-pickcard[data-payload*="BUS"] [data-pick-grip]'),frame.locator('.dp-block[data-assignment-id="N03"]').last());
  await expect.poll(async()=>{const {state}=await serverState(request,baseURL,company);return state.planningAssignments.find(a=>a.id==='N03').resourceBookings;}).toEqual([{resourceId:'BUS',quantity:1}]);await frame.locator('[data-action="close-panel"]').click();
  if(await frame.locator('[data-action="clear-selection"]').count())await frame.locator('[data-action="clear-selection"]').click();
  const hour=await frame.locator('.dp-axis-cell[data-slot-start]').first().boundingBox();await pointerDrag(page,frame.locator('.dp-block[data-assignment-id="N03"]').last(),null,hour.width/2);
  await expect.poll(async()=>{const {state}=await serverState(request,baseURL,company),a=state.planningAssignments.find(a=>a.id==='N03');return[a.startTime,a.endTime];}).toEqual(['13:30','14:30']);
  await pointerDrag(page,frame.locator('.dp-block[data-assignment-id="N03"]').last().locator('[data-resize="end"]'),null,hour.width/2);
  await expect.poll(async()=>{const {state}=await serverState(request,baseURL,company),a=state.planningAssignments.find(a=>a.id==='N03');return[a.startTime,a.endTime,a.hours,a.employeeIds,a.resourceBookings,a.sourceTaskId];}).toEqual(['13:30','15:00',1,['JAN'],[{resourceId:'BUS',quantity:1}],'T-N03']);
  await page.reload({waitUntil:'domcontentloaded'});await expect(frame.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');await expect(frame.locator('.dp-block[data-assignment-id="N03"]').last()).toContainText('13:30');
});
