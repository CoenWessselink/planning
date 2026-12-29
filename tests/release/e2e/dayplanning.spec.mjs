import {selectPlanningLens} from '../helpers/planboard-perspective.mjs';
import {openPlanboardMore} from '../helpers/planboard-more.mjs';
import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {dayPlanningB0,DAYPLANNING_B0 as B0,DAYPLANNING_DATE} from '../helpers/dayplanning-fixture.mjs';

const ADMIN='local-admin@cws.test';
const unique=prefix=>`${prefix}-${crypto.randomUUID()}`;
const headers=(baseURL,companyId='',email=ADMIN)=>({Origin:new URL(baseURL).origin,'X-CWS-Local-User-Email':email,...(companyId?{'X-CWS-Company':companyId,Cookie:'cws_company='+companyId}:{})});
async function serverState(request,baseURL,company){const response=await request.get('/api/state?payload=raw-state',{headers:headers(baseURL,company.id)});expect(response.ok(),await response.text()).toBe(true);return{state:await response.json(),version:Number(response.headers()['x-cws-version'])};}
async function saveState(request,baseURL,company,state,version){const response=await request.put('/api/state',{headers:headers(baseURL,company.id),data:{state,baseVersion:version}});expect(response.ok(),await response.text()).toBe(true);return response;}
async function fixture(request,baseURL,state=dayPlanningB0()){
  const response=await request.post('/api/platform',{headers:headers(baseURL),data:{name:unique('Dagplanning B0'),ownerEmail:ADMIN,status:'active'}});expect(response.status(),await response.text()).toBe(201);
  const company=(await response.json()).company,before=await serverState(request,baseURL,company);
  await saveState(request,baseURL,company,state,before.version);return company;
}
async function openBoard(page,context,baseURL,company,language){
  const selected=await context.request.post('/api/companies',{headers:headers(baseURL),data:{action:'select',companyId:company.id}});expect(selected.ok(),await selected.text()).toBe(true);
  await page.goto('/index.html?app=capaciteit-dagplanning'+(language?'&lang='+language:''),{waitUntil:'domcontentloaded'});await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','capaciteit-dagplanning');
  const frame=page.frameLocator('#appFrame');await expect(frame.locator('[data-testid="dayplanning-board"]')).toHaveAttribute('data-ready','true');return frame;
}
async function expectTotals(frame,{required=B0.required,planned=B0.planned,unassigned=B0.unassigned,roster=B0.roster}={}){for(const [key,value]of Object.entries({required,planned,unassigned,roster}))await expect(frame.getByTestId('dp-metric-'+key)).toHaveText(String(value));}
async function editWork(frame,id){await frame.locator(`.dp-block[data-assignment-id="${id}"]`).last().dblclick({position:{x:35,y:18}});const dialog=frame.getByTestId('dp-assignment-dialog');await expect(dialog).toBeVisible();return dialog;}
async function saveDialog(dialog){await dialog.getByTestId('dp-save').click();await expect(dialog).not.toBeVisible();}
async function shareAPI(request,baseURL,company,email,assignmentId='N03',requireConfirmation=true){const response=await request.post('/api/planning-share',{headers:headers(baseURL,company.id),data:{action:'create',assignmentId,email,displayName:'Externe uitvoerder',requireConfirmation,sendEmail:false}});expect(response.status(),await response.text()).toBe(201);const data=await response.json();expect(data.emailSent).toBe(false);expect(data.deliveryStatus).toBe('not_requested');return data;}
async function pointerDrag(page,source,target,deltaX=0,onHover){
  if(target)await target.evaluate(el=>el.scrollIntoView({block:"nearest",inline:"nearest"}));
  await source.scrollIntoViewIfNeeded();
  const from=await source.boundingBox(),to=target?await target.boundingBox():from;
  expect(from).toBeTruthy();expect(to).toBeTruthy();
  // A clipped grip can still have a bounding box behind a fixed resource list.
  expect(await source.evaluate(el=>{
    const box=el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2));
  })).toBe(true);
  await page.mouse.move(from.x+from.width/2,from.y+from.height/2);
  await page.mouse.down();
  await page.mouse.move(to.x+to.width/2+deltaX,to.y+to.height/2,{steps:15});
  if(onHover)await onHover();
  await page.mouse.up();
}
async function capture(page,info,name){const path=info.outputPath(name+'.png');await page.screenshot({path});await info.attach(name,{path,contentType:'image/png'});}

test('shared work opens for its exact recipient without membership and reconfirms the latest persisted work',async({browser,request,baseURL},info)=>{
  const company=await fixture(request,baseURL),email=unique('recipient')+'@example.test',invitation=await shareAPI(request,baseURL,company,email),url=new URL(invitation.shareUrl),token=url.searchParams.get('token');
  const recipient=await browser.newContext({baseURL,viewport:{width:390,height:844},extraHTTPHeaders:{'X-CWS-Local-User-Email':email}});
  try{
    const page=await recipient.newPage(),requested=[];page.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/'))requested.push(new URL(r.url()).pathname);});
    await page.goto(url.pathname+url.search);await expect(page.getByTestId('shared-work')).toContainText('Maatcontrole');await expect(page.locator('[data-r15-work]')).toBeVisible();await expect(page.getByTestId('shared-work')).toContainText('Hal Noord');await expect(page.locator('body')).not.toContainText('Hal Zuid');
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
  for(const lens of['people','resources','work']){await selectPlanningLens(frame,lens);await expectTotals(frame);await expect(frame.locator('.dp-selectionbar')).toContainText('1 dagboeking geselecteerd');await expect(frame.locator('.dp-block[data-assignment-id="N02"].is-selected').first()).toBeVisible();}
  await frame.locator('[data-lens="people"]').click();await expect(frame.locator('.dp-resource-row[data-resource-id="JAN"] .dp-block[data-assignment-id="N01"]')).toHaveCount(1);await expect(frame.locator('.dp-resource-row[data-resource-id="PIET"] .dp-block[data-assignment-id="N01"]')).toHaveCount(1);
  await frame.locator('[data-lens="work"]').click();const dialog=await editWork(frame,'N02');await expect(dialog.locator('[name="projectId"]')).toHaveValue('P-26041');await expect(dialog.locator('[name="hours"]')).toHaveValue('6');await dialog.getByLabel('Medewerkers zoeken',{exact:true}).fill('Piet');await dialog.locator('[data-employee-id="PIET"]').check();await saveDialog(dialog);await expectTotals(frame,{planned:15,unassigned:0});
  await expect.poll(async()=>{const {state}=await serverState(request,baseURL,company);return state.planningAssignments.find(a=>a.id==='N02').employeeIds.slice().sort();}).toEqual(['JAN','PIET']);
  await page.reload({waitUntil:'domcontentloaded'});await expect(frame.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');await expectTotals(frame,{planned:15,unassigned:0});
  const persisted=await serverState(request,baseURL,company);expect(persisted.state.planningAssignments).toHaveLength(5);expect(persisted.state.planningAssignments.reduce((n,a)=>n+a.hours,0)).toBe(15);expect(persisted.state.projects.deptHours.map(r=>r.hours)).toEqual([12,4]);
  await capture(page,info,'b0-day-board');
});

for (const [language, one, many, selected] of [
  ['nl','dagboeking','dagboekingen','geselecteerd'],
  ['en','daily assignment','daily assignments','selected'],
  ['de','Tageseinsatz','Tageseinsätze','ausgewählt'],
]) test(`daily assignment totals and selection use singular and plural in ${language}`, async ({page,context,request,baseURL}) => {
  await page.setViewportSize({width:1600,height:1000});
  const company=await fixture(request,baseURL), frame=await openBoard(page,context,baseURL,company,language);
  const total=frame.locator('.dp-metrics .dp-small'), selection=frame.locator('.dp-selectionbar strong'), search=frame.getByTestId('dp-search');
  await search.fill('no-such-assignment-910');
  await expect(total).toHaveText('0 '+many);
  await search.fill('Nabewerken');
  await expect(total).toHaveText('1 '+one);
  await expect(frame.locator('.dp-row-label small').first()).toHaveText('1 '+one);
  const block=frame.locator('.dp-block[data-assignment-id="Z02"]').last();
  await openPlanboardMore(frame);
  await frame.locator('[data-scale="day"]').click();
  await expect(block).toHaveAttribute('title',new RegExp('1 '+one+'(?![a-z])'));
  await openPlanboardMore(frame);
  await frame.locator('[data-scale="detail"]').click();
  await block.click({button:'right',position:{x:35,y:18}});
  await expect(frame.locator('.dp-context-menu strong')).toHaveText('1 '+one);
  await expect(selection).toHaveText('1 '+one+' '+selected);
  await page.keyboard.press('Escape');
  await search.fill('');
  await expect(total).toHaveText('5 '+many);
  await frame.locator('.dp-block[data-assignment-id="Z01"] [data-select-id]').last().check();
  await expect(selection).toHaveText('2 '+many+' '+selected);
});

test('reloading the day board keeps its actual module and totals visible',async({page,context,request,baseURL})=>{
  const company=await fixture(request,baseURL);
  const frame=await openBoard(page,context,baseURL,company);
  for(let i=0;i<5;i++){
    await page.reload({waitUntil:'domcontentloaded'});
    await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','capaciteit-dagplanning');
    await expect(frame.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
    await expectTotals(frame);
  }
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
  await openPlanboardMore(frame);
  await frame.locator('[data-scale="day"]').click();await expect(frame.locator('.dp-axis-cell[data-slot-date]')).toHaveCount(28);
  await openPlanboardMore(frame);
  await frame.locator('[data-scale="week"]').click();await expect(frame.locator('.dp-axis-cell[data-slot-date]')).toHaveCount(16);await expect(frame.locator('.dp-axis-cell[data-slot-date="2026-12-28"]')).toContainText('W53');await expect(frame.locator('.dp-axis-cell[data-slot-date="2027-01-04"]')).toContainText('W01');
  await openPlanboardMore(frame);
  await frame.locator('[data-scale="month"]').click();await expect(frame.locator('.dp-axis-cell[data-slot-date]')).toHaveCount(12);await frame.locator('[data-scale="detail"]').click();await expect(frame.locator('[data-dp="date"]')).toHaveValue(DAYPLANNING_DATE);
  await frame.getByTestId('dp-search').fill('Nabewerken');await expect(frame.getByTestId('dp-metric-required')).toHaveText('2');const downloadWait=page.waitForEvent('download');await openPlanboardMore(frame);
  await frame.locator('[data-action="export-csv"]').click();const download=await downloadWait,csv=await readFile(await download.path(),'utf8');expect(csv).toContain('Nabewerken B2');expect(csv).not.toContain('Lassen liggers');
  await frame.getByTestId('dp-search').fill('');await frame.locator('[data-dp="layout"]').selectOption('table');await frame.locator('[data-column="activity"]').focus();await page.keyboard.press('Alt+ArrowLeft');expect(await frame.locator('th[data-column]').evaluateAll(nodes=>nodes.slice(0,2).map(n=>n.dataset.column))).toEqual(['activity','project']);
  await frame.locator('[data-dp="layout"]').selectOption('board');await frame.locator('.dp-block[data-assignment-id="N03"]').last().click({position:{x:35,y:18}});await frame.locator('[data-action="print-selection"]').click();await expect(frame.locator('#cwsPrintConfirm')).toBeEnabled();const printed=frame.frameLocator('#cwsPrintPreview');await expect(printed.locator('body')).toContainText('Maatcontrole');await expect(printed.locator('body')).not.toContainText('Lassen liggers');await expect(printed.locator('img.print-logo')).toHaveAttribute('src','data:image/png;base64,'+logo.toString('base64'));expect(await printed.locator('img.print-logo').evaluate(img=>img.complete&&img.naturalWidth>100)).toBe(true);
});

test('mobile tap selection opens the same editable work and sharing explicitly creates a link without email',async({page,context,request,baseURL},info)=>{
  await page.setViewportSize({width:390,height:844});const company=await fixture(request,baseURL),frame=await openBoard(page,context,baseURL,company),card=frame.locator('.dp-mobile-card[data-assignment-id="N03"]');await expect(page.locator('html')).toHaveAttribute('data-mobile-mode','view');
  await expect(frame.locator('.dp-reader-bar')).toBeVisible();
  await expect(frame.locator('.dp-mobile-list')).toBeHidden();
  await page.locator('[data-mobile-action=currentMode]').click();
  await page.locator('#mobileSheet [data-mobile-action=mode]').click();
  await expect(page.locator('html')).toHaveAttribute('data-mobile-mode','edit');
  await expect(card).toBeVisible();await card.locator('[data-action="details"]').click();const dialog=frame.getByTestId('dp-assignment-dialog');await expect(dialog).toBeVisible();await expect(dialog.locator('[name="title"]')).toHaveValue('Maatcontrole');await dialog.getByRole('button',{name:'Delen / uitnodigen',exact:true}).click();
  const share=frame.getByTestId('dp-share-dialog'),email=unique('mobile-recipient')+'@example.test';await share.locator('[name="email"]').fill(email);await share.locator('[data-r15-contractor]').click();await expect(share.locator('[name="requireConfirmation"]')).toHaveValue('true');await share.locator('[name="displayName"]').fill('Mobiele ontvanger');await share.locator('[name="requireConfirmation"]').selectOption('true');await share.getByTestId('dp-create-share').click();await expect(share.getByLabel('Deel-link',{exact:true})).toHaveValue(/\/planning-delen\/\?token=[a-f0-9]{64}/);await expect(share.locator('[data-share-output]')).toContainText('Deel-link aangemaakt.');
  // Test fixtures run on HTTP localhost, so no external messaging hand-off is offered.
  if(new URL(baseURL).protocol==='http:')await expect(share.locator('[data-r15-whatsapp]')).toHaveCount(0);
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

function stockCard(frame, id) {
  return frame.locator(`.dp-pickcard[data-payload*='"id":"${id}"']`);
}

async function dropStockAt(page, card, track, hour, onHover) {
  // The detail board covers 06:00 through 18:00.
  await expect(track).toBeVisible();
  const width=await track.evaluate(el=>el.getBoundingClientRect().width);
  const deltaFromMiddle = width * ((hour - 6) / 12 - 0.5);
  await pointerDrag(page, card.locator('[data-pick-grip]'), track, deltaFromMiddle, onHover);
}

test('fractional draft hours persist and a Gantt resource label does not create phantom employee or equipment warnings', async ({page, context, request, baseURL}) => {
  await page.setViewportSize({width: 1680, height: 1100});
  const seed = dayPlanningB0();
  seed.planningAssignments = seed.planningAssignments.filter(item => item.id !== 'N03');
  seed.ganttV2.byProject['P-26041'].rows.find(row => row.id === 'T-N03').resourceId = 'Werkplaats ploeg';
  seed.gantt.sourcesByDay[DAYPLANNING_DATE].PR.find(row => row.taskId === 'T-N03').resourceId = 'Werkplaats ploeg';
  const company = await fixture(request, baseURL, seed);
  const frame = await openBoard(page, context, baseURL, company);
  const sourceId = 'gantt_' + DAYPLANNING_DATE + '_PR_P-26041_T-N03';

  await frame.locator('[data-print-current]').click();
  const printed = frame.frameLocator('#cwsPrintPreview').locator('[data-print-row="' + sourceId + '"]');
  await expect(printed).toContainText('Maatcontrole');
  await expect(printed).not.toContainText(/bestaat niet of is niet actief|Werkplaats ploeg/);
  await frame.getByRole('button', {name: 'Annuleren', exact: true}).click();
  await frame.locator('[data-action="backlog"]').first().click();
  const card = stockCard(frame, sourceId);
  await card.locator('[data-action="pick-assign"]').click();
  const dialog = frame.getByTestId('dp-assignment-dialog');
  await dialog.locator('[name="hours"]').fill('0,8');
  await dialog.locator('[name="requiredPeople"]').fill('1');
  await dialog.locator('[name="startTime"]').fill('13:00');
  await dialog.locator('[name="endTime"]').fill('14:00');
  await dialog.locator('[data-employee-id="JAN"]').check();
  await expect(dialog.getByTestId('dp-assignment-preview')).toContainText('0,8');
  await expect(dialog.getByTestId('dp-assignment-preview').locator('.dp-error-text')).toHaveCount(0);
  await saveDialog(dialog);

  const getSaved = async () => (await serverState(request, baseURL, company)).state.planningAssignments.find(a => a.sourceAssignmentId === sourceId);
  await expect.poll(getSaved).toMatchObject({hours: 0.8, releaseStatus: 'concept', employeeIds: ['JAN'], resourceBookings: []});
  const saved = await getSaved();
  await page.reload({waitUntil: 'domcontentloaded'});
  await expect(frame.getByTestId('dayplanning-board')).toHaveAttribute('data-ready', 'true');
  await frame.locator('[data-print-current]').click();
  const row = frame.frameLocator('#cwsPrintPreview').locator('[data-print-row="' + saved.id + '"]');
  await expect(row).toContainText('Jan');
  await expect(row).toContainText('0,8');
  await expect(row).not.toContainText(/bestaat niet of is niet actief|Werkplaats ploeg/);
});

test('work stock department and search narrow the picker independently of the visible board', async ({page, context, request, baseURL}) => {
  await page.setViewportSize({width: 1680, height: 1100});
  const seed = dayPlanningB0();
  seed.planningAssignments.push({
    id: 'ENG-PREP', projectId: 'P-26042', departmentId: 'ENG', title: 'Tekeningen voorbereiden',
    date: DAYPLANNING_DATE, hours: 2, requiredPeople: 1, startTime: '', endTime: '',
    source: 'manual', hoursSource: 'manual-assignment', dayPlanningVersion: 1, employeeIds: [], resourceBookings: [], releaseStatus: 'concept',
  });
  const company = await fixture(request, baseURL, seed);
  const frame = await openBoard(page, context, baseURL, company);
  await frame.locator('[data-action="backlog"]').first().click();
  const palette = frame.locator('.dp-palette');
  const filter = palette.getByRole('combobox', {name: 'Afdeling', exact: true});
  const search = palette.locator('[data-dp="paletteQuery"]');
  const preparation = palette.locator('.dp-pickcard').filter({hasText: 'Tekeningen voorbereiden'});
  const welding = palette.locator('.dp-pickcard').filter({hasText: 'Lassen liggers'}).first();
  await expect(filter).toHaveValue('PR');
  await expect(welding).toBeVisible();
  await expect(preparation).toHaveCount(0);
  await filter.selectOption('ENG');
  await expect(preparation).toBeVisible();
  await expect(welding).toHaveCount(0);
  await search.fill('Lassen');
  await expect(palette.locator('.dp-pickcard')).toHaveCount(0);
  await filter.selectOption('');
  await expect(welding).toBeVisible();
  await expect(preparation).toHaveCount(0);
  await search.fill('');
  await expect(preparation).toBeVisible();
  await expect(frame.getByTestId('dp-metric-required')).toHaveText('15');
});

test('splitting a stock package conserves demand and preserves its first crew and Gantt activity after reload', async ({page, context, request, baseURL}) => {
  await page.setViewportSize({width: 1680, height: 1100});
  const company = await fixture(request, baseURL);
  const frame = await openBoard(page, context, baseURL, company);
  await frame.locator('[data-action="backlog"]').first().click();
  const card = stockCard(frame, 'N02');
  await card.locator('[data-action="split-work"]').click();
  const split = frame.getByTestId('dp-split-dialog');
  await split.locator('[name="partHours"]').fill('0,8');
  await saveDialog(split);

  const getParts = async () => (await serverState(request, baseURL, company)).state.planningAssignments.filter(a => a.ganttTaskId === 'T-N02');
  await expect.poll(async () => (await getParts()).map(a => a.hours).sort((a,b) => a-b)).toEqual([0.8, 5.2]);
  const parts = await getParts();
  expect(parts.find(a => a.id === 'N02')).toMatchObject({hours: 5.2, employeeIds: ['JAN'], resourceBookings: [{resourceId: 'LB1', quantity: 1}]});
  const part = parts.find(a => a.id !== 'N02');
  expect(part).toMatchObject({hours: 0.8, projectId: 'P-26041', departmentId: 'PR', employeeIds: []});
  await frame.locator('button[data-lens="people"]').click();
  // This scenario keeps assigning resources after the package is fully staffed.
  await frame.locator('[data-action="include-staffed"]').check();
  const partCard = stockCard(frame, part.id);
  for (const [employeeId, expected] of [['JAN', ['JAN']], ['PIET', ['JAN','PIET']]]) {
    const target = frame.locator('.dp-resource-row[data-resource-id="' + employeeId + '"] .dp-track');
    await dropStockAt(page, partCard, target, 14.25);
    await expect.poll(async () => (await getParts()).find(a => a.id === part.id)?.employeeIds).toEqual(expected);
  }
  expect((await getParts()).find(a => a.id === part.id)).toMatchObject({hours: 0.8, startTime: '14:15'});
  await page.reload({waitUntil: 'domcontentloaded'});
  await expect(frame.getByTestId('dayplanning-board')).toHaveAttribute('data-ready', 'true');
  await expect(frame.getByTestId('dp-metric-required')).toHaveText('15');
});

test('repeated stock drops add employees to one work package and keep its time, equipment and hours', async ({page, context, request, baseURL}) => {
  await page.setViewportSize({width: 1680, height: 1100});
  const company = await fixture(request, baseURL);
  const frame = await openBoard(page, context, baseURL, company);
  await frame.locator('button[data-lens="people"]').click();
  await frame.locator('[data-action="backlog"]').first().click();
  // This scenario keeps assigning resources after the package is fully staffed.
  await frame.locator('[data-action="include-staffed"]').check();
  const card = stockCard(frame, 'N02');
  const getSaved = async () => (await serverState(request, baseURL, company)).state.planningAssignments.filter(a => a.ganttTaskId === 'T-N02');
  const preview = frame.locator('.dp-drag-preview');
  const writes = [];
  page.on('request', req => {
    if (req.method()==='PUT' && new URL(req.url()).pathname==='/api/state') writes.push(req.url());
  });
  const business = () => page.evaluate(() => {
    const {planningAssignments,projects,ganttV2} = CWS.getState();
    return {planningAssignments,projects,gantt:ganttV2.byProject};
  });
  const before = await business();
  const initial = await serverState(request,baseURL,company);
  for (const [employeeId, expected] of [['PIET', ['JAN','PIET']], ['LISA', ['JAN','LISA','PIET']], ['LISA', ['JAN','LISA','PIET']]]) {
    const target = frame.locator('.dp-resource-row[data-resource-id="' + employeeId + '"] .dp-track');
    await expect(card).toBeVisible();
    const priorWrites = writes.length;
    await dropStockAt(page, card, target, 10.5, async () => {
      await expect(preview).toBeVisible();
      await expect(preview).toContainText('Lassen liggers');
      if (employeeId === 'PIET') {
        await expect(preview).toContainText('Piet');
        await expect(preview).toContainText(DAYPLANNING_DATE);
        await expect(preview).toContainText('09:00–12:00');
        await expect(preview).not.toContainText('10:30–11:30');
        await expect(preview).toContainText('Benodigd 6 mensuren');
        await expect(preview).toContainText('Ingepland 6 mensuren');
        expect(await business()).toEqual(before);
        expect(await serverState(request,baseURL,company)).toEqual(initial);
      } else if (priorWrites === 1) {
        await expect(preview).toContainText('Benodigd 6 mensuren');
        await expect(preview).toContainText('Ingepland 9 mensuren');
      } else await expect(preview).toContainText('Al gekoppeld aan dit werkpakket');
      expect(writes).toHaveLength(priorWrites);
    });
    await expect.poll(async () => (await getSaved()).map(a => a.employeeIds.slice().sort())).toEqual([expected]);
    expect((await getSaved())[0]).toMatchObject({id:'N02',sourceTaskId:'T-N02',sourceHours:6,hours:6,startTime:'09:00',endTime:'12:00'});
    await expect(frame.getByTestId('dp-assignment-dialog')).toHaveCount(0);
  }
  await dropStockAt(page, card, frame.locator('.dp-resource-row[data-resource-id="AHMED"] .dp-track'), 14, async () => {
    await expect(preview).toContainText('Werkpakket splitsen');
    await expect(preview).toContainText('Ahmed');
    await expect(preview).toContainText('14:00');
    await expect(preview).not.toContainText(/mensuren|14:00–15:00/);
  });
  const split = frame.getByTestId('dp-split-dialog');
  await expect(split.locator('[name="startTime"]')).toHaveValue('14:00');
  await split.getByRole('button', {name: 'Annuleren'}).click();
  expect(writes).toHaveLength(2);
  const finalState = await serverState(request,baseURL,company);
  expect(finalState.version).toBe(initial.version+2);
  expect(finalState.state.projects.deptHours).toEqual(initial.state.projects.deptHours);
  expect(finalState.state.ganttV2.byProject).toEqual(before.gantt);
  expect((await getSaved())[0]).toMatchObject({id: 'N02', hours: 6, startTime: '09:00', endTime: '12:00', resourceBookings: [{resourceId: 'LB1', quantity: 1}]});
  await page.reload({waitUntil: 'domcontentloaded'});
  await expect(frame.getByTestId('dayplanning-board')).toHaveAttribute('data-ready', 'true');
  await frame.locator('button[data-lens="people"]').click();
  for (const id of ['JAN','LISA','PIET']) await expect(frame.locator('.dp-resource-row[data-resource-id="' + id + '"] .dp-block[data-assignment-id="N02"]')).toHaveCount(1);
  await expect(frame.getByTestId('dp-metric-required')).toHaveText('15');
});

test('dropping stock onto a team checks its machine first, then binds the actual crew once and keeps the source after reload', async ({page, context, request, baseURL}) => {
  await page.setViewportSize({width:1680,height:1100});
  const seed = dayPlanningB0();
  seed.settings.datasets.teams = {order:['BUS_CREW','MACHINE_CREW'],byId:{
    BUS_CREW:{name:'Montage Noord',employeeIds:['JAN','PIET'],resourceBookings:[{resourceId:'BUS',quantity:1}]},
    MACHINE_CREW:{name:'Montage lasbank',employeeIds:['PIET'],resourceBookings:[{resourceId:'LB2',quantity:1}]}
  }};
  const company = await fixture(request,baseURL,seed);
  const frame = await openBoard(page,context,baseURL,company);
  const saved = () => serverState(request,baseURL,company);
  const before = await saved();
  await selectPlanningLens(frame,"resources");
  await frame.locator('[data-action="filters"]').click();
  await frame.locator('[data-dp="resourceType"]').selectOption('team');
  await expect(frame.locator('[data-dp="resourceId"] option[value="BUS_CREW"]')).toHaveText('Montage Noord');
  await frame.locator('[data-action="filters"]').click();
  await frame.locator('.dp-groupbar [data-action="backlog"]').click();
  // This scenario keeps assigning resources after the package is fully staffed.
  await frame.locator('[data-action="include-staffed"]').check();
  const card = stockCard(frame,'N02');
  const track = id => frame.locator('.dp-resource-row[data-resource-kind="teams"][data-resource-id="'+id+'"] .dp-track');
  const preview = frame.locator('.dp-drag-preview');
  await expect(card).toBeVisible();
  await dropStockAt(page,card,track('MACHINE_CREW'),10.5,async()=>{
    await expect(preview).toHaveClass(/is-invalid/);
    await expect(preview).toContainText('Montage lasbank');
    await expect(preview).toContainText('Lasbank 2');
  });
  await expect(frame.locator('.dp-notice.is-error')).toContainText('Lasbank 2');
  expect(await saved()).toEqual(before);
  await dropStockAt(page,card,track('BUS_CREW'),10.5,async()=>{
    await expect(preview).toContainText('Montage Noord');
    await expect(preview).toContainText('09:00–12:00');
    await expect(preview).toContainText('Ingepland 6 mensuren');
    expect(await saved()).toEqual(before);
  });
  await expect.poll(async () => (await saved()).version).toBe(before.version+1);
  const linked = await saved();
  const jobs = linked.state.planningAssignments.filter(item=>item.ganttTaskId==='T-N02');
  expect(jobs).toHaveLength(1);
  expect(jobs[0]).toMatchObject({
    id:'N02',startTime:'09:00',endTime:'12:00',hours:6,sourceHours:6,sourceTaskId:'T-N02',employeeIds:['JAN','PIET'],
    teamIds:['BUS_CREW'],teamSnapshots:[{version:1,teamId:'BUS_CREW',...seed.settings.datasets.teams.byId.BUS_CREW}],
    resourceBookings:[{resourceId:'LB1',quantity:1},{resourceId:'BUS',quantity:1}]
  });
  expect(linked.state.projects.deptHours).toEqual(before.state.projects.deptHours);
  await dropStockAt(page,card,track('BUS_CREW'),10.5,async()=>{
    await expect(preview).toContainText('Al gekoppeld aan dit werkpakket');
  });
  await page.reload({waitUntil:'domcontentloaded'});
  await expect(frame.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
  await expect(track('BUS_CREW').locator('[data-assignment-id="N02"]')).toHaveCount(1);
  expect(await saved()).toEqual(linked);
});

test('adding means from stock keeps a staffed booking at its original time across hour, day and week views', async ({page, context, request, baseURL}) => {
  await page.setViewportSize({width:1680, height:1500});
  const company = await fixture(request, baseURL);
  const frame = await openBoard(page, context, baseURL, company);
  await selectPlanningLens(frame,"resources");
  await frame.locator('.dp-groupbar [data-action="backlog"]').click();
  const card = stockCard(frame, 'N02');
  const track = id => frame.locator(`.dp-resource-row[data-resource-id="${id}"] .dp-track`);
  const saved = async () => (await serverState(request, baseURL, company)).state.planningAssignments.find(a => a.id === 'N02');
  const expected = {date:DAYPLANNING_DATE, startTime:'09:00', endTime:'12:00', hours:6, employeeIds:['JAN']};
  await dropStockAt(page, card, track('BUS'), 9.25);
  await expect.poll(saved).toMatchObject({...expected, resourceBookings:[{resourceId:'LB1',quantity:1},{resourceId:'BUS',quantity:1}]});
  await dropStockAt(page, card, track('BUS'), 9.5);
  const booked = ['LB1','BUS'];
  for (const [scale, days, id] of [['day',28,'AFWERK'],['week',112,'GAS']]) {
    await openPlanboardMore(frame);
    await frame.locator(`[data-scale="${scale}"]`).click();
    const target = track(id);
    await expect(target).toBeVisible();
    const width=await target.evaluate(el=>el.getBoundingClientRect().width);
    // The sample Monday is the first day in both overviews.
    await pointerDrag(page, card.locator('[data-pick-grip]'), target, width * (0.5 / days - 0.5));
    booked.push(id);
    await expect.poll(saved).toMatchObject({...expected, resourceBookings:booked.map(resourceId => ({resourceId,quantity:1}))});
  }
  await page.reload({waitUntil:'domcontentloaded'});
  await expect(frame.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
  expect(await saved()).toMatchObject({...expected, resourceBookings:booked.map(resourceId => ({resourceId,quantity:1}))});
});

test('an explicitly timed package keeps its time for first crew and equipment, and an outside equipment drop can reschedule it', async ({page, context, request, baseURL}) => {
  await page.setViewportSize({width:1680, height:1100});
  const seed = dayPlanningB0();
  const original = seed.planningAssignments.find(a => a.id === 'N02');
  original.employeeIds = [];
  original.requiredPeople = 0;
  const company = await fixture(request, baseURL, seed);
  const frame = await openBoard(page, context, baseURL, company);
  await frame.locator('.dp-groupbar [data-action="backlog"]').click();
  // This scenario keeps assigning resources after the package is fully staffed.
  await frame.locator('[data-action="include-staffed"]').check();
  const card = stockCard(frame, 'N02');
  const track = id => frame.locator(`.dp-resource-row[data-resource-id="${id}"] .dp-track`);
  const saved = async () => (await serverState(request, baseURL, company)).state.planningAssignments.find(a => a.id === 'N02');
  const sameTime = {date:DAYPLANNING_DATE, startTime:'09:00', endTime:'12:00', hours:6};
  await selectPlanningLens(frame,"resources");
  await dropStockAt(page, card, track('BUS'), 9.25);
  const bookings = [{resourceId:'LB1',quantity:1},{resourceId:'BUS',quantity:1}];
  await expect.poll(saved).toMatchObject({...sameTime, employeeIds:[], resourceBookings:bookings});
  await frame.locator('[data-lens="people"]').click();
  await dropStockAt(page, card, track('PIET'), 9.5);
  await expect.poll(saved).toMatchObject({...sameTime, employeeIds:['PIET'], requiredPeople:1, resourceBookings:bookings});
  await dropStockAt(page, card, track('JAN'), 12);
  const split = frame.getByTestId('dp-split-dialog');
  await expect(split.locator('[name="startTime"]')).toHaveValue('12:00');
  await split.getByRole('button',{name:'Annuleren'}).click();
  await selectPlanningLens(frame,"resources");
  await dropStockAt(page, card, track('KLEMMEN'), 12);
  await expect.poll(saved).toMatchObject({...sameTime, startTime:'12:00', endTime:'15:00', employeeIds:['PIET'],
    resourceBookings:[...bookings,{resourceId:'KLEMMEN',quantity:1}]});
});

test('a planner can keep a fractional draft after an actual booking conflict without changing the existing booking', async ({page, context, request, baseURL}) => {
  await page.setViewportSize({width: 1680, height: 1100});
  const company = await fixture(request, baseURL);
  const frame = await openBoard(page, context, baseURL, company);
  await frame.locator('.dp-toolbar [data-action="add-assignment"]').click();
  const dialog = frame.getByTestId('dp-assignment-dialog');
  await dialog.locator('[name="projectId"]').selectOption('P-26041');
  await dialog.locator('[name="title"]').fill('Extra maatcontrole');
  await dialog.locator('[name="hours"]').fill('2.35');
  await dialog.locator('[name="startTime"]').fill('08:00');
  await dialog.locator('[name="endTime"]').fill('09:00');
  await dialog.locator('[data-employee-id="JAN"]').check();
  await dialog.getByTestId('dp-save').click();
  await expect(dialog.getByTestId('dp-dialog-errors')).toContainText('Jan');
  await dialog.getByTestId('dp-save-unassigned').click();
  await expect(dialog).toHaveCount(0);
  const rows = async () => (await serverState(request, baseURL, company)).state.planningAssignments;
  await expect.poll(async () => (await rows()).find(row => row.title === 'Extra maatcontrole')).toMatchObject({
    hours: 2.35, requiredPeople: 1, startTime: '08:00', endTime: '09:00', employeeIds: [], releaseStatus: 'concept',
  });
  expect((await rows()).find(row => row.id === 'N01')).toMatchObject({employeeIds: ['JAN','PIET'], startTime:'07:00', endTime:'09:00'});
});

test('CSV follows the intersection of checked work packages and the current board filters', async ({page, context, request, baseURL}) => {
  await page.setViewportSize({width: 1680, height: 1100});
  const company = await fixture(request, baseURL);
  const frame = await openBoard(page, context, baseURL, company);
  async function exportedRows() {
    const download = page.waitForEvent('download');
    await openPlanboardMore(frame);
    await frame.locator('[data-action="export-csv"]').click();
    const file = await download;
    const csv = await readFile(await file.path(), 'utf8');
    return csv.trimEnd().split('\r\n').slice(1);
  }
  await frame.locator('.dp-block[data-assignment-id="N02"]').last().locator('[data-select-id]').check();
  await frame.locator('.dp-block[data-assignment-id="N03"]').last().locator('[data-select-id]').check();
  const selected = await exportedRows();
  expect(selected).toHaveLength(2);
  expect(selected.join(' ')).toContain('Lassen liggers');
  expect(selected.join(' ')).toContain('Maatcontrole');
  await frame.getByTestId('dp-search').fill('Maatcontrole');
  const overlap = await exportedRows();
  expect(overlap).toHaveLength(1);
  expect(overlap[0]).toContain('Maatcontrole');
  await frame.getByTestId('dp-search').fill('Nabewerken');
  expect(await exportedRows()).toEqual([]);
  await frame.locator('[data-action="clear-selection"]').click();
  const visible = await exportedRows();
  expect(visible).toHaveLength(1);
  expect(visible[0]).toContain('Nabewerken B2');
});

test('choosing loose work after a Gantt activity creates a distinct booking and leaves existing work intact', async ({page,context,request,baseURL}) => {
  const seed = dayPlanningB0();
  seed.planningAssignments = seed.planningAssignments.filter(row => row.id !== 'N03');
  seed.planningAssignments.push({id:'loose-seed', projectId:'P-26041', departmentId:'PR', title:'Losse werkbon koker', ganttTaskId:'', date:DAYPLANNING_DATE, hours:0.8, employeeIds:[]});
  const company = await fixture(request, baseURL, seed);
  const frame = await openBoard(page, context, baseURL, company);
  await frame.locator('.dp-toolbar [data-action="add-assignment"]').click();
  const dialog = frame.getByTestId('dp-assignment-dialog'), activity = dialog.locator('[name="ganttTaskId"]');
  await dialog.locator('[name="projectId"]').selectOption('P-26041');
  await expect(activity.locator('option[value=""]')).toHaveText(['Los werkpakket']);
  await activity.selectOption('T-N02'); // This existing package must keep its own identity.
  await activity.selectOption('T-N03'); // This day is still a generated Gantt source.
  await activity.selectOption('');
  await expect(dialog.locator('[name="title"]')).toHaveValue('');
  await dialog.locator('[name="title"]').fill('Nieuwe onafhankelijke werkbon');
  await dialog.locator('[name="departmentId"]').selectOption('PR');
  await dialog.locator('[name="hours"]').fill('0,35');
  await saveDialog(dialog);
  const {state} = await serverState(request,baseURL,company);
  const fresh = state.planningAssignments.find(row => row.title === 'Nieuwe onafhankelijke werkbon');
  expect(fresh).toMatchObject({ganttTaskId:'',projectId:'P-26041',hours:0.35});
  expect(fresh.id).not.toBe('loose-seed');
  expect(fresh.sourceAssignmentId).toBeFalsy();
  expect(state.planningAssignments.find(row => row.id==='loose-seed')).toMatchObject({title:'Losse werkbon koker',hours:0.8});
  expect(state.planningAssignments.find(row => row.id==='N02')).toMatchObject({title:'Lassen liggers',hours:6});
  expect(state.planningAssignments.some(row=>row.ganttTaskId==='T-N03')).toBe(false);
});

test('each picker retains its own search and the table can split work from its row menu', async ({page,context,request,baseURL}) => {
  await page.setViewportSize({width:1550,height:1000});
  const company=await fixture(request,baseURL), frame=await openBoard(page,context,baseURL,company);
  const tools=frame.locator('.dp-groupbar'), search=frame.locator('[data-dp="paletteQuery"]');
  await tools.locator('[data-action="backlog"]').click();
  await search.fill('Lassen');
  await tools.locator('[data-action="people-picker"]').click();
  await expect(search).toHaveValue('');
  await search.fill('Jan');
  await expect(frame.locator('.dp-palette-list')).toContainText('Jan');
  await tools.locator('[data-action="resources-picker"]').click();
  await expect(search).toHaveValue('');
  await tools.locator('[data-action="backlog"]').click();
  await expect(search).toHaveValue('Lassen');
  await frame.locator('[data-dp="layout"]').selectOption('table');
  const row=frame.locator('tr[data-assignment-id="N02"]');
  await row.locator('[data-action="edit-assignment"]').click();
  const editor=frame.getByTestId('dp-assignment-dialog');
  await expect(editor.locator('[name="projectId"]')).toBeDisabled();
  await expect(editor.locator('[name="ganttTaskId"]')).toBeDisabled();
  await editor.getByRole('button',{name:'Sluiten',exact:true}).click();
  await row.locator('[data-action="block-menu"]').click();
  await frame.getByRole('menuitem',{name:'Splitsen'}).click();
  const split=frame.getByTestId('dp-split-dialog');
  await split.locator('[name="partHours"]').fill('1,25');
  await saveDialog(split);
  const {state}=await serverState(request,baseURL,company);
  expect(state.planningAssignments.filter(r=>r.ganttTaskId==='T-N02').map(r=>r.hours).sort((a,b)=>a-b)).toEqual([1.25,4.75]);
  await expect(search).toHaveValue('Lassen');
});

test('a stale project form asks for review and a new work package merges with unrelated project updates', async ({page,context,request,baseURL}) => {
  const company = await fixture(request, baseURL), frame = await openBoard(page,context,baseURL,company);
  const number = 'P-LOS';
  // This is the ordinary module switch, without a document reload.
  await page.evaluate(() => Router.loadApp('projecten'));
  await frame.locator('#newProject').click();
  await frame.locator('#npNr').fill(number);
  await frame.locator('#npName').fill('Project voor los werk');
  const current = await serverState(request, baseURL, company);
  current.state.projects.byId['P-26041'].client = 'Gewijzigd in ander tabblad';
  await saveState(request,baseURL,company,current.state,current.version);
  await frame.locator('#npSave').click();
  await expect(frame.locator('#npCompare')).toBeVisible();
  await expect(frame.locator('#npName')).toHaveValue('Project voor los werk');
  expect((await serverState(request,baseURL,company)).state.projects.byId[number]).toBeUndefined();
  await frame.locator('#npCompare').click();
  await expect(frame.locator('#npBackdrop')).toBeHidden();
  const after = await serverState(request,baseURL,company);
  expect(after.state.projects.byId[number].name).toBe('Project voor los werk');
  expect(after.state.projects.byId['P-26041'].client).toBe('Gewijzigd in ander tabblad');
  await page.evaluate(() => Router.loadApp('capaciteit-dagplanning'));
  await frame.locator('.dp-toolbar [data-action="add-assignment"]').click();
  const dialog = frame.getByTestId('dp-assignment-dialog');
  await dialog.locator('[name="projectId"]').selectOption(number);
  await dialog.locator('[name="title"]').fill('Los werk na projectaanmaak');
  await dialog.locator('[name="departmentId"]').selectOption('PR');
  await dialog.locator('[name="hours"]').fill('0,8');
  const next = await serverState(request,baseURL,company);
  next.state.projects.byId['P-26042'].client = 'Andere opdrachtgever';
  await saveState(request,baseURL,company,next.state,next.version);
  // No project was added or removed this time. The competing client edit
  // is independent of the assignment and must be preserved on automatic retry.
  const writes=[];
  const track=response=>{
    if(response.request().method()==='PUT'&&new URL(response.url()).pathname==='/api/state')
      writes.push(response.status());
  };
  page.on('response',track);
  await dialog.getByTestId('dp-save').click();
  await expect(dialog).toHaveCount(0);
  page.off('response',track);
  expect(writes).toEqual([409,200]);
  const saved = await serverState(request,baseURL,company);
  expect(saved.version).toBe(next.version+2);
  expect(saved.state.projects.byId['P-26042'].client).toBe('Andere opdrachtgever');
  expect(saved.state.planningAssignments.filter(row => row.projectId === number)).toMatchObject([{title:'Los werk na projectaanmaak',hours:0.8}]);
  await page.reload({waitUntil:'domcontentloaded'});
  const final = (await serverState(request,baseURL,company)).state;
  expect(final.projects.byId[number].name).toBe('Project voor los werk');
  expect(final.projects.byId['P-26041'].client).toBe('Gewijzigd in ander tabblad');
  expect(final.projects.byId['P-26042'].client).toBe('Andere opdrachtgever');
  expect(final.planningAssignments.filter(row => row.projectId === number)).toMatchObject([{title:'Los werk na projectaanmaak',hours:0.8,employeeIds:[],resourceBookings:[]}]);
});

for (const [language, compareLabel, staleMessage, overlapMessage] of [
  ['nl','Opnieuw vergelijken','Je invoer staat nog in dit venster','verschillend gewijzigd'],
  ['en','Compare again','Your entries are still in this window','edited differently'],
  ['de','Erneut vergleichen','Ihre Eingaben stehen weiterhin in diesem Fenster','unterschiedlich geändert']
]) test(`comparing simultaneous edits to the same work package in ${language} preserves the saved value and local draft`, async ({page,context,request,baseURL}) => {
  const company = await fixture(request,baseURL), frame = await openBoard(page,context,baseURL,company,language);
  const dialog = await editWork(frame,'N03');
  await dialog.locator('[name="hours"]').fill('0,8');
  const current = await serverState(request,baseURL,company);
  current.state.planningAssignments.find(row=> row.id==='N03').hours=2;
  await saveState(request,baseURL,company,current.state,current.version);
  await dialog.getByTestId('dp-save').click();
  await expect(dialog.getByTestId('dp-compare')).toHaveText(compareLabel);
  await expect(dialog.getByTestId('dp-dialog-errors')).toContainText(staleMessage);
  await dialog.getByTestId('dp-compare').click();
  await expect(dialog.getByTestId('dp-dialog-errors')).toContainText(overlapMessage);
  await expect(dialog.locator('[name="hours"]')).toHaveValue('0,8');
  const latest = await serverState(request,baseURL,company);
  expect(latest.state.planningAssignments.find(row => row.id==='N03').hours).toBe(2);
  expect(latest.version).toBe(current.version + 1);
});

test('keyboard editing of the planning date keeps its year segment until the date is committed', async ({page,context,request,baseURL}) => {
  const company = await fixture(request, baseURL), frame = await openBoard(page, context, baseURL, company);
  const date = frame.locator('[data-dp="date"]');
  const next = frame.locator('[data-action=next]');
  const currentDate = () => date.evaluate(input => input.ownerDocument.defaultView.CWS_DayPlanningBoard.getState().date);
  const textDate = await date.evaluate(input => input.type === 'text');
  async function focusYear() {
    await date.focus();
    if (textDate) {
      // WebKit on Windows exposes the entire ISO date as one text field.
      await page.keyboard.press('Home');
      for (let i=0;i<4;i++) await page.keyboard.press('Shift+ArrowRight');
    } else {
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('ArrowRight');
    }
  }
  await focusYear();
  await page.keyboard.press('2');
  expect(await currentDate()).toBe(DAYPLANNING_DATE);
  await page.keyboard.type('029');
  await expect(date).toHaveValue('2029-12-07');
  await page.keyboard.press('Enter');
  await expect.poll(currentDate).toBe('2029-12-07');

  await expect(date).toBeFocused();
  await focusYear();
  await page.keyboard.type('2030');
  await page.keyboard.press('Tab');
  // Chromium may make the date picker button its own internal tab stop.
  if (await date.evaluate(input => input === input.ownerDocument.activeElement)) await page.keyboard.press('Tab');
  await expect.poll(currentDate).toBe('2030-12-07');
  await expect(next).toBeFocused();

  await focusYear();
  await page.keyboard.press('2');
  await page.keyboard.press('Escape');
  await expect(date).toHaveValue('2030-12-07');
  await focusYear();
  if (textDate) await date.selectText();
  await page.keyboard.press('Backspace');
  await expect(date).toHaveValue('');
  await date.blur();
  await expect(date).toHaveValue('2030-12-07');
  expect(await currentDate()).toBe('2030-12-07');

  await focusYear();
  await page.keyboard.type('2031');
  await next.click({delay:100});
  await expect.poll(currentDate).toBe('2031-12-08');
  await expect(next).toBeFocused();
});

test('personal lower lists retain layout only and support keyboard selection and search',async({page,context,baseURL,request})=>{
  const company=await fixture(request,baseURL), f=await openBoard(page,context,baseURL,company);
  const lists=f.locator('cws-resource-lists'),people=lists.getByRole('listbox',{name:'Mensen',exact:true});
  const search=lists.getByRole('searchbox').first(),first=people.getByRole('option').first();
  const settings=lists.locator('.settings summary'),machines=lists.locator('[data-list=machines]');
  await search.press('ArrowDown');
  await expect(first).toBeFocused();
  await first.press('Space');
  await first.press('Shift+ArrowDown');
  await expect(people.locator('[aria-selected=true]')).toHaveCount(2);
  await page.keyboard.press('Escape');
  await expect(search).toBeFocused();
  await expect(people.locator('[aria-selected=true]')).toHaveCount(0);
  await first.press('p');
  await expect(search).toBeFocused();
  await search.pressSequentially('iet');
  await expect(people.getByRole('option')).toHaveCount(1);
  await expect(first).toContainText('Piet');
  await settings.click();
  const saved=page.waitForResponse(r=>r.url().includes('/api/preferences?screen=dayplanning')&&r.request().method()==='PUT'&&r.request().postDataJSON().settings.boardLayout.listLayout?.visible?.length===3);
  await machines.uncheck();
  const response=await saved;
  expect(response.status()).toBe(200);
  expect((await response.json()).settings.boardLayout.listLayout).toEqual({visible:['people','resources','projects'],widths:{},height:0,open:true});
  await expect(lists.getByRole('listbox')).toHaveCount(3);
  const resized=page.waitForResponse(r=>r.url().includes('/api/preferences?screen=dayplanning')&&r.request().method()==='PUT'&&r.request().postDataJSON().settings.boardLayout.listLayout?.height===227);
  // Native CSS resize handles set these inline dimensions.
  await lists.locator('.deck').evaluate(deck=>{
    deck.style.height='227px';
    deck.querySelector('section').style.width='361px';
  });
  const result=await resized;
  expect((await result.json()).settings.boardLayout.listLayout.widths).toEqual({people:361});
  await page.reload();
  await expect(lists.getByRole('listbox')).toHaveCount(3);
  await expect(search).toHaveValue('');
  await settings.click();
  await expect(machines).not.toBeChecked();
  await expect(lists.locator('.deck')).toHaveCSS('height','227px');
  await expect(lists.locator('section').first()).toHaveAttribute('style',/width: 361px/);
  await lists.locator('.settings button').click();
  await expect(lists.locator('.deck')).not.toHaveCSS('height','227px');
  await expect(lists.getByRole('listbox')).toHaveCount(4);
  expect((await serverState(request,baseURL,company)).state.ui.dayPlanningBoard?.listLayout).toBeUndefined();
});

test('91002 classic and calendar use the same assignments, project IDs and hours',async({page,context,baseURL,request},info)=>{
  const company=await fixture(request,baseURL), f=await openBoard(page,context,baseURL,company);
  const lists=f.locator('cws-resource-lists');
  await expect(lists.getByRole('listbox')).toHaveCount(4);
  expect(await lists.getByRole('listbox').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('aria-label')))).toEqual(['Mensen','Middelen','Machines','Projecten']);
  await lists.getByRole('searchbox',{name:'Mensen · Zoeken'}).fill('Piet');
  await expect(lists.getByRole('listbox',{name:'Mensen',exact:true}).getByRole('option')).toHaveCount(1);
  await expect(lists.getByRole('listbox',{name:'Machines',exact:true}).getByRole('option').first()).toBeVisible();
  const layout=f.locator('[data-dp="layout"]');
  for(const name of ['classic','calendar']){
    await layout.selectOption(name);
    const day=f.locator('[data-board-day="2026-12-07"]');
    await expect(day.locator('[data-assignment-id]')).toHaveCount(5);
    await expect(day).toContainText('Maatcontrole');
    await expect(f.locator('[data-board-day="2026-12-12"]')).toHaveCount(0);
    await openPlanboardMore(f);
    await f.locator('[data-action="weekend"]').click();
    await expect(f.locator('[data-board-day="2026-12-12"]')).toBeVisible();
    await openPlanboardMore(f);
    await f.locator('[data-action="weekend"]').click();
    await capture(page,info,'91002-'+name);
  }
  await layout.selectOption('table');
  await expect(f.locator('.dp-table [data-assignment-id]')).toHaveCount(5);
  await expectTotals(f,{});
});

test('selected work previews before a move, rejects a stale preview and confirms once after reload', async ({page,context,request,baseURL}) => {
  await page.setViewportSize({width:1600,height:1000});
  const company = await fixture(request,baseURL);
  const frame = await openBoard(page,context,baseURL,company);
  const openScenario = async () => {
    await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
    await expect(frame.getByTestId('dayplanning-board')).toBeVisible();
    await frame.locator('.dp-block[data-assignment-id="N02"]').last().click({position:{x:32,y:15}});
    await frame.locator('.dp-block[data-assignment-id="N01"]').last().click({modifiers:['Control'],position:{x:32,y:15}});
    await frame.locator('[data-action="simulate-move"]').click();
    const dialog = frame.getByTestId('dp-move-scenario');
    await expect(dialog).toBeVisible();
    return dialog;
  };
  let dialog = await openScenario();
  const original = await serverState(request,baseURL,company);
  await dialog.getByTestId('dp-preview-move').click();
  await expect(dialog.locator('[data-scenario-result]')).toContainText('Lassen liggers');
  await expect(dialog.locator('[data-scenario-result]')).toContainText('2026-12-08');
  expect((await serverState(request,baseURL,company)).state.planningAssignments).toEqual(original.state.planningAssignments);
  await dialog.locator('[name=minutes]').fill('15');
  await expect(dialog.getByTestId('dp-confirm-move')).toBeHidden();
  await dialog.locator('[name=minutes]').fill('0');
  await dialog.getByTestId('dp-preview-move').click();
  await expect(dialog.getByTestId('dp-confirm-move')).toBeVisible();
  const competing = await serverState(request,baseURL,company);
  await saveState(request,baseURL,company,competing.state,competing.version);
  await dialog.getByTestId('dp-confirm-move').click();
  await expect(dialog.getByTestId('dp-dialog-errors')).toContainText('De planning is gewijzigd');
  await expect(dialog.getByTestId('dp-confirm-move')).toBeHidden();
  await dialog.getByTestId('dp-reload-scenario').click();
  await expect(dialog).toHaveCount(0);
  dialog = await openScenario();
  await dialog.getByTestId('dp-preview-move').click();
  await dialog.getByTestId('dp-confirm-move').click();
  await expect(dialog).toHaveCount(0);
  const stored = await serverState(request,baseURL,company);
  for (const id of ['N01','N02']) expect(stored.state.planningAssignments.find(a=>a.id===id).date).toBe('2026-12-08');
  expect(stored.state.planningAssignments.map(a=>a.id)).toEqual(original.state.planningAssignments.map(a=>a.id));
  await expect(frame.locator('[data-testid="dayplanning-board"]')).toBeVisible();
  await expect(frame.locator('.dp-block[data-assignment-id="N02"]')).toHaveCount(0);
});

test('lasinspectie uit een werkpakket blijft na opslaan uitsluitend bij het gekozen project',async({page,context,request,baseURL},info)=>{
  await page.setViewportSize({width:1600,height:1000});
  const company=await fixture(request,baseURL),board=await openBoard(page,context,baseURL,company);
  const editor=await editWork(board,'N03');
  await editor.getByRole('button',{name:'+ Benodigdheid',exact:true}).click();
  const row=editor.locator('[data-requirement-index]').last();
  await row.locator('[name="r-label"]').fill('Las 12 – vrijgave');
  await row.locator('[name="r-type"]').selectOption('weld-inspection');
  const url='https://app.weldinspectpro.com/projecten/10000000-0000-4000-8000-000000000001/lassen/20000000-0000-4000-8000-000000000012/inspectie';
  await row.getByLabel('Link naar lasinspectie').fill(url+'?list=archief');
  await expect(row.getByRole('link')).toHaveAttribute('href',url);
  await editor.locator('[name="releaseStatus"]').selectOption('released');
  await editor.getByTestId('dp-save').click();
  await expect(editor.getByTestId('dp-dialog-errors')).toContainText('nog niet bevestigd');
  await row.locator('[name="r-status"]').selectOption('ready');
  await saveDialog(editor);
  const saved=await serverState(request,baseURL,company);
  expect(saved.state.planningAssignments.find(a=>a.id==='N03').requirements[0]).toMatchObject({url,status:'ready'});
  await page.goto('/index.html?app=projecten');
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','projecten');
  const project=page.frameLocator('#appFrame');
  const inspections=async(id)=>{
    await project.locator('[data-cws-row-key="'+id+'"] [data-key="nr"] button.smallbtn').click();
    await project.locator('#npDestinations').getByRole('button',{name:'Inspecties',exact:true}).click();
    return project.locator('.cws-modal');
  };
  let modal=await inspections('P-26041');
  await expect(modal).toContainText('Maatcontrole · Las 12 – vrijgave · Handmatig bevestigd');
  await expect(modal.getByRole('link',{name:'Open in WeldInspectPro'})).toHaveAttribute('href',url);
  await capture(page,info,'project-lasinspectie');
  await modal.getByRole('button',{name:'Sluiten',exact:true}).last().click();
  modal=await inspections('P-26042');
  await expect(modal.getByRole('link')).toHaveCount(0);
  await expect(modal).not.toContainText('Las 12');
});

test('vaste montageploeg boekt een nachtdienst op twee kalenderdagen en bewaart de werkelijke uren', async ({page,context,request,baseURL}, info) => {
  await page.setViewportSize({width:1680,height:1100});
  const seed = dayPlanningB0();
  const members = ['MONTEUR-A','MONTEUR-B'],relief=['MONTEUR-C','MONTEUR-D'];
  for (const id of [...members,...relief]) {
    const person = {id, name:id, dept:'PR', type:'employee', active:true, ma:2,di:6,
      workIntervals:{ma:[{start:'22:00',end:'24:00'}],di:[{start:'00:00',end:'06:00'}]}};
    seed.settings.tables.employees.push(person);
    seed.resources.byId[id] = person;
    seed.resources.order.push(id);
  }
  const company = await fixture(request,baseURL,seed);
  let frame = await openBoard(page,context,baseURL,company);
  await page.goto('/index.html?app=instellingen');
  frame = page.frameLocator('#appFrame');
  await frame.locator('[data-settings-view="tables"]').click();
  await frame.locator('[data-setting-id="teams"]').click();
  await frame.locator('#dsAdd').click();
  const teamRow = frame.locator('#dsRows tr').first();
  const name = teamRow.locator('td').first();
  await name.fill('Montage nacht'); await name.press('Tab');
  await teamRow.getByRole('listbox').selectOption(members);
  const storedState = async () => (await serverState(request,baseURL,company)).state;
  await expect.poll(async()=>Object.values((await storedState()).settings.datasets?.teams?.byId || {}).find(t=>t.name==='Montage nacht')?.employeeIds).toEqual(members);

  await frame.locator('#dsAdd').click();
  const nextRow=frame.locator('#dsRows tr').filter({hasNotText:'Montage nacht'}).first();
  await nextRow.locator('td').first().fill('Montage ochtend');
  await nextRow.locator('td').first().press('Tab');
  await nextRow.getByRole('listbox').selectOption(relief);
  await expect.poll(async()=>Object.values((await storedState()).settings.datasets?.teams?.byId || {}).find(t=>t.name==='Montage ochtend')?.employeeIds).toEqual(relief);
  frame = await openBoard(page,context,baseURL,company);
  await frame.locator('.dp-toolbar [data-action="add-assignment"]').click();
  const dialog = frame.getByTestId('dp-assignment-dialog');
  await dialog.locator('[name=projectId]').selectOption('P-26041');
  await dialog.locator('[name=title]').fill('Spanten plaatsen');
  await dialog.locator('[name=startTime]').fill('22:00');
  await dialog.locator('[name=endTime]').fill('06:00');
  await dialog.locator('[name=overnight]').check();
  await dialog.locator('[name=requiredPeople]').fill('2');
  await dialog.locator('[data-action=calculate-hours]').click();
  await expect(dialog.locator('[name=hours]')).toHaveValue('16');
  await dialog.locator('[name=crew]').selectOption({label:'Montage nacht'});
  await dialog.locator('[name=reliefCrew]').selectOption({label:'Montage ochtend'});
  await dialog.locator('[data-staff-plan] summary').click();
  for(const [key,value] of Object.entries({travelHours:'2',setupHours:'1',overtimeHours:'2'}))
    await dialog.locator('[name="'+key+'"]').fill(value);
  await expect(dialog.locator('[data-shift-day="2026-12-07"]')).toContainText('MONTEUR-A, MONTEUR-B');
  await expect(dialog.locator('[data-shift-day="2026-12-08"]')).toContainText('MONTEUR-C, MONTEUR-D');
  await expect(dialog.locator('[data-shift-day="2026-12-08"]')).toContainText('Overwerk (uur)');
  await dialog.locator('[name=releaseStatus]').selectOption('released');
  await saveDialog(dialog);
  const rows = async () => (await storedState()).planningAssignments.filter(r=>r.title==='Spanten plaatsen').sort((a,b)=>a.date.localeCompare(b.date));
  await expect.poll(rows).toHaveLength(2);
  const [first,second] = await rows();
  const teams=Object.entries((await storedState()).settings.datasets.teams.byId);
  const nightId=teams.find(([,team])=>team.name==='Montage nacht')[0];
  const reliefId=teams.find(([,team])=>team.name==='Montage ochtend')[0];
  expect(first.teamIds).toEqual([nightId]);
  expect(first.teamSnapshots).toEqual([expect.objectContaining({teamId:nightId,name:'Montage nacht',employeeIds:members})]);
  expect(second.teamIds).toEqual([reliefId]);
  expect(second.teamSnapshots).toHaveLength(2);
  expect(second.teamSnapshots).toContainEqual(first.teamSnapshots[0]);
  expect(second.teamSnapshots).toContainEqual(expect.objectContaining({teamId:reliefId,name:'Montage ochtend',employeeIds:relief}));
  expect(first.staffPlan).toMatchObject({travelHours:0.5,setupHours:0.25,overtimeHours:0.5});
  expect(second.staffPlan).toMatchObject({travelHours:1.5,setupHours:0.75,overtimeHours:1.5});
  expect(first).toMatchObject({date:'2026-12-07',startTime:'22:00',endTime:'24:00',hours:4,employeeIds:members,releaseStatus:'released'});
  expect(second).toMatchObject({carriedFromId:first.id,date:'2026-12-08',startTime:'00:00',endTime:'06:00',hours:12,employeeIds:relief,releaseStatus:'released'});
  await page.reload();
  await expect(frame.getByTestId('dp-metric-required')).toHaveText('19');
  await expect(frame.getByTestId('dp-metric-planned')).toHaveText('16');
  const firstDialog = await editWork(frame,first.id);
  await expect(firstDialog.locator('[name=endTime]')).toHaveValue('00:00');
  await firstDialog.locator('[name=actualHours]').fill('3,5');
  await firstDialog.locator('[name=releaseStatus]').selectOption('concept');
  for (const id of members) await firstDialog.locator('[data-employee-id="'+id+'"]').uncheck();
  await saveDialog(firstDialog);
  await expect.poll(async()=>(await rows())[0].employeeIds).toEqual([]);
  await frame.locator('[data-action="people-picker"]').click();
  const crew = frame.locator('.dp-pickcard').filter({hasText:'Montage nacht'});
  const target = frame.locator('.dp-block[data-assignment-id="'+first.id+'"]').last();
  await crew.dragTo(target);
  await expect.poll(async()=>(await rows())[0].employeeIds).toEqual(members);
  await frame.locator('[data-action="close-panel"]').click();
  const date = frame.locator('[data-dp=date]');
  await date.fill(second.date); await date.press('Enter');
  await expect(frame.getByTestId('dp-metric-planned')).toHaveText('12');
  await expect(frame.getByTestId('dp-metric-required')).toHaveText('12');
  const secondDialog=await editWork(frame,second.id);
  for(const id of members)await expect(secondDialog.locator('[data-employee-id="'+id+'"]')).not.toBeChecked();
  for(const id of relief)await expect(secondDialog.locator('[data-employee-id="'+id+'"]')).toBeChecked();
  await saveDialog(secondDialog);
  await page.reload();
  await expect(frame.getByTestId('dp-metric-planned')).toHaveText('12');
  const finalRows=await rows();
  expect(finalRows).toHaveLength(2);
  expect(finalRows[0]).toMatchObject({employeeIds:members,staffPlan:first.staffPlan,hours:4});
  expect(finalRows[1]).toMatchObject({employeeIds:relief,staffPlan:second.staffPlan,hours:12,carriedFromId:first.id});
  expect(finalRows[1].teamIds).toEqual([reliefId]);
  expect(finalRows[1].teamSnapshots).toEqual(second.teamSnapshots);
  expect(finalRows.reduce((n,row)=>n+row.hours,0)).toEqual(16);
  await capture(page,info,'nachtploeg-na-middernacht');
  const persisted=await storedState();
  expect((await rows())[0]).toMatchObject({actualHours:3.5,endTime:'24:00'});
  expect(persisted.projects.deptHours.map(r=>r.hours)).toEqual([12,4]);
  expect(persisted.gantt.hoursByDay[first.date].PR).toBe(15);
  expect(Object.values(persisted.gantt.hoursByDay).reduce((sum,day)=>sum+day.PR,0)).toBe(15);
});

test('zes sectorprojecten doorlopen sjabloonkeuze, genereren en herladen met dezelfde afhankelijkheden', async ({page,context,request,baseURL}) => {
  test.setTimeout(120000);
  await page.setViewportSize({width:1680,height:1100});
  page.on('dialog', d=>d.accept());
  const company=await fixture(request,baseURL);
  await openBoard(page,context,baseURL,company);
  const routes = async app => {
    await page.goto('/index.html?app='+app);
    await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app',app);
    return page.frameLocator('#appFrame');
  };
  const scenarios = [
    ['Bouw','Aanbouw'],['Staalbouw','Bedrijfshal'],['Staalbouw','Bordes'],
    ['Installatietechniek','Ventilatie-installatie'],['Productie','Assemblage'],['Onderhoud','Preventief onderhoud']
  ];
  let frame=await routes('instellingen');
  await frame.locator('[data-settings-view="tables"]').click();
  await frame.locator('[data-setting-id="fasen"]').click();
  await frame.locator('#tplCatalog').click();
  for (const [sector,name] of scenarios) {
    await frame.getByRole('combobox',{name:'Bedrijfstak'}).selectOption(sector);
    const heading=frame.getByText(name+' · '+sector,{exact:true});
    await heading.click();
    const detail=heading.locator('..');
    await expect(detail.locator('p')).toHaveCount(3);
    await detail.getByRole('button',{name:'Activeren',exact:true}).click();
    await expect(frame.getByText(name+' · '+sector,{exact:true})).toBeVisible();
  }
  expect(await page.evaluate(()=>CWS.persistNow('sector-templates'))).toBe(true);
  frame=await routes('projecten');
  for(const [index,[,name]] of scenarios.entries()){
    await frame.locator('#newProject').click();
    await frame.locator('#npNr').fill('PROEF-'+index);
    await frame.locator('#npName').fill(name+' praktijkproef');
    await frame.locator('#npStart').fill('07-12-2026');
    await frame.locator('#npTemplate').selectOption({label:name});
    await frame.locator('#npSave').click();
    await expect(frame.locator('#npBackdrop')).not.toBeVisible();
  }
  frame=await routes('gantt');
  for(const [index] of scenarios.entries()){
    await frame.locator('#projectSel').selectOption('PROEF-'+index);
    const generate=frame.locator('#generateBtn');
    if(!await generate.isVisible())await frame.locator('.r02-menu>summary').filter({hasText:'Taken & fasen'}).click();
    await generate.click();
    await expect(frame.locator('#tableRows tr[data-id]')).toHaveCount(8);
    expect(await page.evaluate(()=>CWS.persistNow('sector-project'))).toBe(true);
  }
  await page.reload();
  const saved=(await serverState(request,baseURL,company)).state;
  for(const [index,[,name]] of scenarios.entries()){
    const id='PROEF-'+index, project=saved.projects.byId[id], model=saved.ganttV2.byProject[id];
    const template=saved.templates.taskSets.find(t=>t.id===project.templateId);
    expect(template.name).toBe(name);
    const tasks=model.rows.filter(row=>row.type!=='summary');
    expect(tasks.map(t=>t.name)).toEqual(template.phases.flatMap(p=>p.tasks.map(t=>t.name)));
    for(let i=1;i<tasks.length;i++)expect(tasks[i].predecessor).toBe(tasks[i-1].id+'FS');
    expect(saved.planningAssignments.filter(a=>a.projectId===id)).toHaveLength(0);
  }
});

test('changing the day-board lens retains its drag target on the next animation frame', async ({page,context,request,baseURL}) => {
  const company=await fixture(request,baseURL);
  const frame=await openBoard(page,context,baseURL,company);
  const stable=await frame.locator('button[data-lens="people"]').evaluate(async button=>{
    button.click();
    const row=document.querySelector('.dp-resource-row[data-resource-id="JAN"]');
    await new Promise(resolve=>requestAnimationFrame(resolve));
    return row?.isConnected;
  });
  expect(stable).toBe(true);
});

test('a change from resources to people immediately before reloading preserves the personal lens', async ({page,context,request,baseURL})=>{
  const company=await fixture(request,baseURL);
  const pref='/api/preferences?screen=dayplanning';
  const load=()=>page.waitForResponse(r=>r.url().includes(pref)&&r.request().method()==='GET');
  const firstRead=load();
  const frame=await openBoard(page,context,baseURL,company);
  const response=await firstRead;
  test.skip(response.status()===404 && !existsSync(new URL('../../../functions/api/preferences.js',import.meta.url)),
    'The standalone 91002 branch does not include the 91001 preferences service.');
  expect(response.ok()).toBe(true);
  const saved=page.waitForResponse(r=>r.url().includes(pref)&&r.request().method()==='PUT');
  await selectPlanningLens(frame,"resources");
  expect((await saved).ok()).toBe(true);
  const nextRead=load();
  await frame.locator('button[data-lens="people"]').evaluate(button=>{
    button.click(); window.top.location.reload();
  });
  expect((await nextRead).ok()).toBe(true);
  await expect(frame.locator('.dp-resource-row[data-resource-id="JAN"]')).toBeVisible();
  await expect.poll(async()=>{
    const result=await request.get(pref,{headers:headers(baseURL,company.id)});
    return (await result.json()).settings.boardLayout?.lens;
  }).toBe('people');
});

test('broncontrole koppelt alleen de gekozen projectreservering en bevestigt geen vrijgave',async({page,context,request,baseURL})=>{
  await page.setViewportSize({width:1600,height:1000});
  const company=await fixture(request,baseURL),board=await openBoard(page,context,baseURL,company);
  const reservation={id:'isolated',version:7,planningProjectId:'P-26041',planningResourceId:'GAS',
    resourceType:'material',status:'active',name:'Lasgas',quantity:3,unit:'liter',startDate:'2026-12-07T08:00:00Z'};
  const checks=[];
  await page.route('**/api/material-planning',route=>route.fulfill({json:{ok:true,link:{id:'fixture'},
    reservations:[reservation,{...reservation,id:'hidden',planningProjectId:'another',name:'Private'}]}}));
  await page.route('**/api/planning/readiness',route=>{
    const body=route.request().postDataJSON();checks.push(body);
    if(checks.length===1)return route.fulfill({status:409,json:{ok:false,code:'RESERVATION_BLOCKED',
      error:'In CWS Materiaal ontbreekt een verplichte uitvoeringscontrole. Beoordeel de activiteit opnieuw.'}});
    return route.fulfill({json:{ok:true,status:'verified',...(body.requirement.type==='weld-inspection'
      ?{revision:'a'.repeat(64)}:{version:7,source:'cws-material',executionStatus:'ready'})}});
  });
  const editor=await editWork(board,'N03');
  const add=editor.getByRole('button',{name:'+ Benodigdheid',exact:true});
  await add.click();
  const gas=editor.locator('[data-requirement-index]').first();
  await expect(editor.locator('[data-r15-source="material"]')).toBeVisible();
  await expect(editor.locator('[data-r15-source="weld-inspection"]')).toBeVisible();
  await gas.locator('[data-reservations]').click();
  await expect(gas.locator('[data-reservation] option')).toHaveCount(2);
  await gas.locator('[data-reservation]').selectOption('0');
  await expect(gas.locator('[name="r-label"]')).toHaveValue('Lasgas');
  await gas.locator('[data-verify]').click();
  await expect(gas.locator('[data-source-result]')).toContainText('In CWS Materiaal ontbreekt een verplichte uitvoeringscontrole');
  await expect(gas.locator('[name="r-status"]')).toHaveValue('pending');
  await gas.locator('[data-verify]').click();
  await expect(gas.locator('[data-source-result]')).toContainText('CWS Materiaal heeft de reservering en de uitvoering gecontroleerd');
  await expect(gas.locator('[name="r-status"]')).toHaveValue('pending');
  await add.click();
  const vt=editor.locator('[data-requirement-index]').last();
  await vt.locator('[name="r-label"]').fill('Las 12');
  await vt.locator('[name="r-type"]').selectOption('weld-inspection');
  const url='https://app.weldinspectpro.com/projecten/10000000-0000-4000-8000-000000000001/lassen/20000000-0000-4000-8000-000000000012/inspectie';
  await vt.getByLabel('Link naar lasinspectie').fill(url);
  await vt.locator('[data-verify]').click();
  await expect(vt.locator('[data-linked-source]')).toContainText('aaaaaaaaaaaa');
  await expect(vt.locator('[name="r-status"]')).toHaveValue('pending');
  await expect(editor.locator('[name="releaseStatus"]')).toHaveValue('concept');
  expect(checks.map(r=>r.projectId)).toEqual(['P-26041','P-26041','P-26041']);
  await saveDialog(editor);
  const saved=await serverState(request,baseURL,company);
  const row=saved.state.planningAssignments.find(a=>a.id==='N03');
  expect(row.releaseStatus).toBe('concept');
  expect(row.requirements[0].materialReservation).toEqual({id:'isolated',version:7,planningResourceId:'GAS',linkId:'fixture'});
  expect(row.requirements[1].weldRevision).toBe('a'.repeat(64));
  expect(row.resourceBookings).toEqual([]);
});

for (const order of ['date first','activity first','edited before date']) test('daily Gantt link when selecting '+order, async ({page,context,request,baseURL}) => {
  const seed=dayPlanningB0(),projectId='P-26041',gantt=seed.ganttV2.byProject[projectId];
  const date='2027-01-04',end='2027-01-08',taskId='T-MONTAGE';
  gantt.rows.push({id:taskId,parentId:gantt.rows[0].id,indent:1,type:'task',name:'Montage',department:'PR',hoursMode:'manual',manualHours:10,hours:10});
  gantt.sched[taskId]={start:date,end,explicitRange:true};
  for(let i=4;i<=8;i++){
    const day='2027-01-0'+i;
    seed.gantt.sourcesByDay[day]={PR:[{projectId,taskId,taskName:'Montage',hours:2}]};
    seed.gantt.hoursByDay[day]={PR:2};
  }
  const company=await fixture(request,baseURL,seed),frame=await openBoard(page,context,baseURL,company);
  await frame.locator('.dp-toolbar [data-action="add-assignment"]').click();
  const dialog=frame.getByTestId('dp-assignment-dialog'),field=name=>dialog.locator('[name="'+name+'"]');
  await field('projectId').selectOption(projectId);
  if(order==='date first')await field('date').fill(date);
  await field('ganttTaskId').selectOption(taskId);
  if(order==='activity first')await field('date').fill(date);
  if(order!=='edited before date')await expect(field('hours')).toHaveValue('2');
  await field('title').fill('Montage ochtend');
  await field('startTime').fill('09:00');
  await field('endTime').fill('10:00');
  await field('hours').fill('1');
  await dialog.locator('[data-employee-id="JAN"]').check();
  await dialog.locator('[data-resource-id="LB1"]').check();
  if(order==='edited before date'){
    await field('date').fill('2027-01-05');
    await field('date').fill(date);
  }
  await saveDialog(dialog);
  const {state}=await serverState(request,baseURL,company);
  expect(state.planningAssignments.filter(row=>row.ganttTaskId===taskId)).toMatchObject([{
    title:'Montage ochtend',date,startTime:'09:00',endTime:'10:00',hours:1,employeeIds:['JAN'],resourceBookings:[{resourceId:'LB1'}],
    sourceAssignmentId:'gantt_2027-01-04_PR_P-26041_T-MONTAGE',sourceHours:2,hoursSource:'gantt-override'
  }]);
  await page.reload({waitUntil:'domcontentloaded'});
  await expect(frame.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
  const hours=await frame.locator('body').evaluate((el,taskId)=>{
    const w=el.ownerDocument.defaultView;
    return w.CWS_DayPlanningModel.list(w.parent.CWS.getState()).filter(row=>row.ganttTaskId===taskId).map(row=>row.hours);
  },taskId);
  expect(hours.sort()).toEqual([1,2,2,2,2]);
  await page.goto('/index.html?app=capaciteit');
  await frame.locator('#periodPreset').selectOption('custom');
  await frame.locator('#periodStart').fill(date);
  await frame.locator('#periodEnd').fill(end);
  await frame.locator('#applyPeriodBtn').click();
  await frame.locator('#deptSel').selectOption('PR');
  await expect(frame.locator('#plannedPill')).toHaveText('9 u');
  // The full project also includes eleven hours in December.
  await expect(frame.locator('[data-row-id="project:P-26041"] [data-summary-planned]')).toHaveText('20');
});

test('moving an existing booking keeps its original daily Gantt link',async({page,context,request,baseURL})=>{
  const seed=dayPlanningB0(), source=seed.planningAssignments.find(row=>row.id==='N03');
  const company=await fixture(request,baseURL,seed),frame=await openBoard(page,context,baseURL,company);
  const dialog=await editWork(frame,source.id);
  await dialog.locator('[name="date"]').fill('2026-12-08');
  await saveDialog(dialog);
  const {state}=await serverState(request,baseURL,company);
  expect(state.planningAssignments.filter(row=>row.ganttTaskId===source.ganttTaskId)).toMatchObject([{
    id:source.id,date:'2026-12-08',sourceAssignmentId:source.sourceAssignmentId,sourceDate:DAYPLANNING_DATE,hours:1,employeeIds:['JAN']
  }]);
});

for (const scenario of ['other tab','night shift','concurrent edit']) test('Material refusal keeps the editor correctable with '+scenario, async ({page,context,request,baseURL})=>{
  const seed=dayPlanningB0();
  seed.resources.byId.LB2.workIntervals=[{start:'00:00',end:'24:00'}];
  const company=await fixture(request,baseURL,seed),frame=await openBoard(page,context,baseURL,company);
  const dialog=await editWork(frame,'N03'),machine=dialog.locator('[data-resource-id="LB2"]');
  await dialog.locator('[name=title]').fill('Montagecontrole');
  if(scenario==='night shift'){
    await dialog.locator('[data-employee-id=JAN]').uncheck();
    await dialog.locator('[name=startTime]').fill('22:00');
    await dialog.locator('[name=endTime]').fill('06:00');
    await dialog.locator('[name=overnight]').check();
    await dialog.locator('[data-action=calculate-hours]').click();
  }
  await machine.check();
  let other;
  const refused='Dit middel is gekoppeld aan CWS Materiaal. Wijzig de inzet via Materiaalplanning.';
  await page.route('**/api/state?*',async route=>{
    const req=route.request();
    if(req.method()!=='PUT'||!req.postDataJSON().planningAssignments.some(row=>row.resourceBookings?.some(b=>b.resourceId==='LB2')))return route.continue();
    if(scenario==='other tab'){
      // An already opening tab may have read the tentative local snapshot.
      other=await context.newPage();
      await openBoard(other,context,baseURL,company);
    }
    if(scenario==='concurrent edit')await page.evaluate(()=>{CWS.mutate('project_renamed',s=>{s.projects.byId['P-26042'].name='Andere wijziging';});});
    await route.fulfill({status:409,json:{code:'MATERIAL_LINK_CANONICAL_REQUIRED',error:refused}});
  });
  await dialog.getByTestId('dp-save').click();
  await expect(dialog.getByTestId('dp-dialog-errors')).toContainText('Materiaalplanning');
  await expect(dialog.getByTestId('dp-compare')).toBeHidden();
  await expect(dialog.locator('[name=title]')).toHaveValue('Montagecontrole');
  await expect(machine).toBeChecked();
  if(scenario==='concurrent edit'){
    await expect(page.locator('#storageWarning')).toContainText('Materiaalplanning');
    expect(await page.evaluate(()=>CWS.hasPendingChanges())).toBe(true);
  }else{
    expect(await page.evaluate(()=>CWS.getState().planningAssignments.filter(r=>r.title==='Montagecontrole'))).toEqual([]);
    expect(await page.evaluate(()=>CWS.hasPendingChanges())).toBe(false);
  }
  await machine.uncheck();
  await saveDialog(dialog);
  if(other){
    expect(await other.evaluate(()=>CWS.storageStatus.conflictActionRequired)).toBe(true);
    await other.evaluate(()=>{CWS.setState(s=>{s.ui.lastApp='projecten';});});
    await other.close();
  }
  const {state}=await serverState(request,baseURL,company);
  if(scenario==='concurrent edit')expect(state.projects.byId['P-26042'].name).toBe('Andere wijziging');
  await page.reload();
  await expect(frame.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
  await expect(page.locator('#storagePill')).toHaveText('Alles opgeslagen');
  const current=await page.evaluate(()=>CWS.getState().planningAssignments.filter(r=>r.title==='Montagecontrole'));
  expect(current).toHaveLength(scenario==='night shift'?2:1);
  expect(current).toEqual(state.planningAssignments.filter(r=>r.title==='Montagecontrole'));
  expect(current.flatMap(r=>r.resourceBookings)).toEqual([]);
});

test('resource filter separates own hours from the department and counts other projects',async({page,context,request,baseURL})=>{
  const company=await fixture(request,baseURL),f=await openBoard(page,context,baseURL,company);
  await expectTotals(f);
  await f.locator('[data-action="filters"]').click();
  const select=f.locator('[data-dp="resourceId"]');
  for(const [id,roster,planned,free] of [['JAN',8,6,2],['LB1',8,5,3],['KLEMMEN',48,8,40]]){
    await select.selectOption(id);
    for(const [key,value] of Object.entries({roster,planned,free}))await expect(f.getByTestId('dp-metric-'+key)).toHaveText(String(value));
  }
  await select.selectOption('');
  await expectTotals(f);
});

test('read-only selection and context menu keep printing without a rejected share action',async({browser,request,baseURL})=>{
  const company=await fixture(request,baseURL), email=unique('reader')+'@example.test';
  const user=await request.put('/api/users',{headers:headers(baseURL,company.id),data:{email,role:'viewer',active:true,displayName:'Lezer'}});
  expect(user.ok(),await user.text()).toBe(true);
  const c=await browser.newContext({baseURL,extraHTTPHeaders:{'X-CWS-Local-User-Email':email}});
  try{
    const page=await c.newPage(), selected=await c.request.post('/api/companies',{headers:headers(baseURL,'',email),data:{action:'select',companyId:company.id}});
    expect(selected.ok(),await selected.text()).toBe(true);
    await page.goto('/index.html?app=capaciteit-dagplanning');
    const f=page.frameLocator('#appFrame');
    await f.locator('.dp-block[data-assignment-id="N03"]').last().click({button:'right'});
    await expect(f.locator('[data-context-action="details"]')).toBeVisible();
    await expect(f.locator('[data-action="print-selection"]')).toBeVisible();
    await expect(f.locator('[data-context-action="share"],[data-action="share"]')).toHaveCount(0);
  }finally{await c.close();}
});

test('free day range and weekend choice follow the planner across all four layouts',async({page,context,request,baseURL})=>{
  const company=await fixture(request,baseURL), f=await openBoard(page,context,baseURL,company);
  await openPlanboardMore(f);
  await f.locator('[data-action="custom-range"]').click();
  await f.locator('[name=rangeStart]').fill('2026-12-04');
  await f.locator('[name=rangeEnd]').fill('2026-12-08');
  await f.locator('[name=rangeWeekend]').uncheck();
  await f.getByRole('button',{name:'Toepassen',exact:true}).click();
  await expect(f.locator('.dp-axis-cell[data-slot-date]')).toHaveCount(3);
  const layout=f.locator('[data-dp="layout"]');
  for(const name of ['table','classic','calendar','board']){
    await layout.selectOption(name);
    await expect(f.locator('.dp-toolbar h2')).toContainText('2026');
    if(name==='classic'||name==='calendar')await expect(f.locator('[data-board-day]')).toHaveCount(3);
  }
  await openPlanboardMore(f);
  await f.locator('[data-action="weekend"]').click();
  await expect(f.locator('.dp-axis-cell[data-slot-date]')).toHaveCount(5);
  await openPlanboardMore(f);
  await f.locator('button[data-scale="day"]').click();
  await expect(f.locator('.dp-axis-cell[data-slot-date]')).toHaveCount(28);
  await openPlanboardMore(f);
  await f.locator('[data-scale="detail"]').click();
  await expect(f.locator('[data-dp="date"]')).toHaveValue('2026-12-04');
});

test('open slots use all reservations and phases restrict the activity choices',async({page,context,request,baseURL})=>{
  const seed=dayPlanningB0(), rows=seed.ganttV2.byProject['P-26041'].rows;
  rows.splice(3,0,{id:'Q',type:'summary',name:'Controle',department:'PR'});
  rows.find(r=>r.id==='T-N03').parentId='Q';
  const company=await fixture(request,baseURL,seed), f=await openBoard(page,context,baseURL,company);
  await f.locator('[data-action="filters"]').click();
  await f.locator('[data-dp="freeFrom"]').fill('08:00');
  await f.locator('[data-dp="freeTo"]').fill('09:00');
  await f.locator('[data-dp="freeOnly"]').check();
  const lists=f.locator('cws-resource-lists');
  await expect(lists.locator('[data-id="JAN"]')).toHaveCount(0);
  await expect(lists.locator('[data-id="LB1"]')).toHaveCount(0);
  await expect(lists.locator('[data-id="LB2"]')).toHaveCount(1);
  await expect(lists.locator('[data-id="KLEMMEN"]')).toContainText('2 vrij');
  await f.locator('[data-action="add-assignment"]').first().click();
  const d=f.getByTestId('dp-assignment-dialog');
  await d.locator('[name=projectId]').selectOption('P-26041');
  await d.locator('[name=planningPhase]').selectOption('Q');
  await expect(d.locator('[name=ganttTaskId] option')).toHaveText(['Los werkpakket','Maatcontrole']);
  await expect(d.locator('.dp-picker-row:has([data-employee-id=JAN])')).toContainText('14:00–15:30');
});

test('Ctrl-drag adds a separate crew copy, blocks overlap and undo restores the source',async({page,context,request,baseURL})=>{
  await page.setViewportSize({width:1680,height:1100});
  const seed=dayPlanningB0(), a=seed.planningAssignments.find(a=>a.id==='N03');
  a.employeeIds.push('PIET');a.requiredPeople=2;a.hours=2;a.actualHours=1;a.resourceBookings=[{resourceId:'BUS',quantity:1}];
  const company=await fixture(request,baseURL,seed), f=await openBoard(page,context,baseURL,company);
  const records=async()=>(await serverState(request,baseURL,company)).state.planningAssignments.filter(a=>a.ganttTaskId==='T-N03');
  const hour=await f.locator('.dp-axis-cell[data-slot-start]').first().boundingBox();
  const copy=async hours=>{
    await page.keyboard.down('Control');
    try{await pointerDrag(page,f.locator('.dp-block[data-assignment-id="N03"]').last(),null,hour.width*hours);}
    finally{await page.keyboard.up('Control');}
  };
  await copy(0.5);
  await expect(f.locator('.dp-notice.is-error')).toBeVisible();
  expect(await records()).toHaveLength(1);
  await copy(1);
  await expect.poll(async()=>(await records()).length).toBe(2);
  const saved=await records(),original=saved.find(r=>r.id==='N03'),duplicate=saved.find(r=>r.id!=='N03');
  expect(original).toMatchObject({startTime:'13:00',actualHours:1,sourceAssignmentId:a.sourceAssignmentId});
  expect(duplicate).toMatchObject({startTime:'14:00',endTime:'15:00',actualHours:null,releaseStatus:'concept',employeeIds:['JAN','PIET'],resourceBookings:[{resourceId:'BUS',quantity:1}]});
  expect(duplicate.sourceAssignmentId).toBeFalsy();
  await f.locator('[data-action="undo"]').click();
  await expect.poll(async()=>(await records()).length).toBe(1);
  expect((await records())[0].id).toBe('N03');
});

test('returning linked work to backlog preserves the source exactly once and frees the crew',async({page,context,request,baseURL})=>{
  const company=await fixture(request,baseURL), f=await openBoard(page,context,baseURL,company);
  const block=f.locator('.dp-block[data-assignment-id="N01"]').last();
  await block.click({button:'right'});
  await f.locator('[data-context-action="return-work"]').click();
  await f.getByRole('button',{name:'Terugzetten',exact:true}).click();
  await expect(f.locator('.dp-palette [data-payload*="N01"]')).toBeVisible();
  await expectTotals(f,{planned:8,unassigned:7});
  await page.reload();
  await expectTotals(f,{planned:8,unassigned:7});
  const {state}=await serverState(request,baseURL,company);
  const rows=state.planningAssignments.filter(a=>a.ganttTaskId==='T-N01');
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({id:'N01',sourceTaskId:'T-N01',hours:4,startTime:'',endTime:'',employeeIds:[],resourceBookings:[]});
});

test('classic installation week repeats personal headings, free notes and blank rows without adding bookings',async({page,context,request,baseURL})=>{
  const seed=dayPlanningB0();
  seed.planningAssignments.find(a=>a.id==='N01').resourceBookings.push({resourceId:'BUS',quantity:1});
  const company=await fixture(request,baseURL,seed), f=await openBoard(page,context,baseURL,company);
  const original=await serverState(request,baseURL,company);
  const layout=f.locator('[data-dp="layout"]');
  await layout.selectOption('classic');
  await f.locator('[data-action="columns"]').click();
  const dialog=f.getByTestId('dp-columns-dialog');
  await dialog.locator('[data-montage]').click();
  await dialog.locator('[data-heading=people]').fill('Montageploeg');
  await dialog.getByRole('button',{name:'Toepassen',exact:true}).click();
  const week=f.locator('[data-board-day]'), first=week.first();
  await expect(week.locator('thead th').filter({hasText:'Montageploeg'})).toHaveCount(5);
  const cells=first.locator('[data-assignment-id=N01] td');
  await expect(cells.nth(1)).toContainText('Jan, Piet');
  await expect(cells.nth(2)).toContainText('Bedrijfsbus 1');
  await expect(cells.nth(5)).toContainText('Lasbank 1, Hijsklemmen × 4');
  for(const text of ['Pauze <vrij>','']){
    await first.locator('header [data-action="classic-line"]').click();
    await expect(f.locator('.cws-modal')).toHaveCount(0);
    const line=first.locator('[data-classic-line]').last();
    await expect(line.locator('.dp-line-value').first()).toBeEmpty();
    if(text){
      await line.locator('[data-action="classic-line"]').click();
      await f.locator('[data-line-column=notes]').fill(text);
      await f.getByRole('button',{name:'Opslaan',exact:true}).click();
    }
  }
  await expect(first.locator('[data-classic-line]')).toHaveCount(2);
  await layout.selectOption('calendar');await layout.selectOption('table');await layout.selectOption('board');
  await layout.selectOption('classic');
  await expect(first.locator('[data-classic-line]').first()).toContainText('Pauze <vrij>');
  await expectTotals(f,{roster:192}); // five 40-hour shifts less eight hours of leave
  expect((await serverState(request,baseURL,company)).state.planningAssignments).toEqual(original.state.planningAssignments);
  await page.reload();
  await expect(first.locator('[data-classic-line]')).toHaveCount(2);
  const preview=f.frameLocator('#cwsPrintPreview'),optIn=f.locator('#cwsPrint-privateWeek');
  await f.locator('[data-print-current]').click();
  await expect(optIn).not.toBeChecked();
  await expect(preview.locator('[data-print-row=N01]')).toHaveCount(1);
  await expect(preview.locator('body')).not.toContainText('Pauze');
  await expect(preview.locator('body')).not.toContainText('Montageploeg');
  await optIn.check();
  await expect(preview.locator('thead th').filter({hasText:'Montageploeg'})).toHaveCount(5);
  await expect(preview.locator('[data-personal-line]')).toHaveCount(2);
  await expect(preview.locator('[data-personal-line]').first()).toContainText('Pauze <vrij>');
  await expect(preview.locator('[data-print-row=N01]')).toContainText('Jan, Piet');
  await expect(preview.locator('[data-print-row=N01]')).toContainText('Bedrijfsbus 1');
  await expect(preview.locator('[data-print-row=N01]')).toContainText('Hijsklemmen × 4');
  await f.locator('#cwsPrint-layout').selectOption('list');
  await expect(optIn).toBeHidden();
  await expect(preview.locator('[data-personal-line]')).toHaveCount(0);
  await f.locator('#cwsPrint-layout').selectOption('week');
  await f.locator('#cwsPrint-projectGroup').selectOption({index:1});
  await expect(optIn).toBeHidden();
  await expect(preview.locator('body')).not.toContainText('Montageploeg');
  await f.locator('#cwsPrintDialog header button').click();
  await f.locator('[data-print-current]').click();
  await expect(optIn).not.toBeChecked();
  await expect(preview.locator('[data-print-row=N01]')).toHaveCount(1);
  await expect(preview.locator('body')).not.toContainText('Pauze');
  expect((await serverState(request,baseURL,company)).state.planningAssignments).toEqual(original.state.planningAssignments);
});

test('extended day report renders two weeks on A4, A3 and A2 in both orientations without publishing personal notes',async({page,context,request,baseURL,browserName},info)=>{
  test.skip(browserName!=='chromium','PDF output requires Chromium');
  const seed=dayPlanningB0();
  seed.planningAssignments.push({id:'extra',projectId:'P-26041',departmentId:'PR',date:'2026-12-15',title:'Montage inspectie',startTime:'08:00',endTime:'09:00',hours:1,employeeIds:['JAN'],requiredPeople:1,notes:'Tekeningen meenemen',source:'manual'});
  const company=await fixture(request,baseURL,seed), f=await openBoard(page,context,baseURL,company);
  const output=await context.newPage();
  try{
    await f.locator('[data-print-current]').click();
    await f.locator('#cwsPrint-period').selectOption('custom');
    await f.locator('#cwsPrint-end').fill('2026-12-15');
    const preview=f.frameLocator('#cwsPrintPreview');
    for(const layout of ['week','list','calendar','timeline']){
      await f.locator('#cwsPrint-layout').selectOption(layout);
      for(const [paper,x,y] of [['A4',210,297],['A3',297,420],['A2',420,594]]){
        await f.locator('#cwsPrint-paper').selectOption(paper);
        for(const orientation of ['portrait','landscape']){
          await f.locator('#cwsPrint-orientation').selectOption(orientation);
          await expect(f.locator('#cwsPrintConfirm')).toBeEnabled();
          await expect(preview.locator('[data-print-row]')).toHaveCount(6);
          await expect(preview.locator('body')).toContainText('Tekeningen meenemen');
          await expect(preview.locator('cws-resource-lists,.dp-lists-slot,[data-classic-line]')).toHaveCount(0);
          const html=await f.locator('#cwsPrintPreview').getAttribute('srcdoc');
          await output.setContent(html);
          await output.evaluate(()=>document.fonts.ready);
          const pdf=await output.pdf({preferCSSPageSize:true,printBackground:true,path:info.outputPath(layout+'-'+paper+'-'+orientation+'.pdf')});
          const media=pdf.toString('latin1').match(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/);
          expect(media).toBeTruthy();
          const [w,h]=orientation==='portrait'?[x,y]:[y,x];
          expect(Math.abs(Number(media[1])*25.4/72-w)).toBeLessThan(0.7);
          expect(Math.abs(Number(media[2])*25.4/72-h)).toBeLessThan(0.7);
        }
      }
    }
  }finally{await output.close();}
});

test('los werkpakket zonder werk of afdeling blijft na herladen leeg en kan later worden aangevuld',async({page,context,request,baseURL})=>{
  await page.setViewportSize({width:1600,height:1000});
  const company=await fixture(request,baseURL),frame=await openBoard(page,context,baseURL,company,'nl');
  await openPlanboardMore(frame);
  await frame.locator('[data-department=""]').first().click();
  await frame.locator('.dp-toolbar [data-action="add-assignment"]').click();
  const draft=frame.getByTestId('dp-assignment-dialog');
  await draft.locator('[name=projectId]').selectOption('P-26041');
  await expect(draft.locator('[name=title]')).toHaveValue('');
  await expect(draft.locator('[name=departmentId] option:checked')).toHaveText('Zonder afdeling');
  await expect(draft.getByTestId('dp-assignment-preview').locator('.dp-error-text:visible')).toHaveCount(0);
  await saveDialog(draft);
  const records=async()=>(await serverState(request,baseURL,company)).state.planningAssignments;
  const rows=await records();
  expect(rows).toHaveLength(6);
  const job=rows.find(row=>!row.ganttTaskId);
  expect(job).toMatchObject({projectId:'P-26041',departmentId:'',title:'',hours:1,releaseStatus:'concept'});
  await page.reload();
  await expect(frame.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
  await expectTotals(frame,{required:16,unassigned:4});
  const edit=await editWork(frame,job.id);
  await expect(edit.locator('[name=title]')).toHaveValue('');
  await expect(edit.locator('[name=departmentId]')).toHaveValue('');
  await edit.locator('[name=releaseStatus]').selectOption('released');
  await edit.getByTestId('dp-save').click();
  await expect(edit.getByTestId('dp-dialog-errors')).toContainText('Kies voor vrijgave een afdeling.');
  await edit.locator('[name=releaseStatus]').selectOption('concept');
  await edit.locator('[name=title]').fill('Aanvullend werk');
  await edit.locator('[name=departmentId]').selectOption('ENG');
  await saveDialog(edit);
  const updated=await records();
  expect(updated).toHaveLength(6);
  expect(updated.find(row=>row.id===job.id)).toMatchObject({title:'Aanvullend werk',departmentId:'ENG',hours:1});
  await openPlanboardMore(frame);
  await frame.locator('[data-department="PR"]').first().click();
  await expectTotals(frame);
});

test('een gekoppeld werkpakket houdt een leeggemaakte afdeling ook na herladen leeg',async({page,context,request,baseURL})=>{
  await page.setViewportSize({width:1600,height:1000});
  const seed=dayPlanningB0(),source=seed.planningAssignments.find(a=>a.id==='N03');
  Object.assign(source,{name:source.title,dept:'PR',departmentId:'Productie'});
  const company=await fixture(request,baseURL,seed),frame=await openBoard(page,context,baseURL,company,'nl');
  const dialog=await editWork(frame,source.id);
  await expect(dialog.locator('[name=departmentId]')).toHaveValue('PR');
  await dialog.locator('[name=departmentId]').selectOption('');
  await dialog.locator('[name=title]').fill('');
  await saveDialog(dialog);
  await page.reload();
  await expect(frame.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
  await openPlanboardMore(frame);
  await frame.locator('[data-department=""]').first().click();
  await expectTotals(frame);
  const reopened=await editWork(frame,source.id);
  await expect(reopened.locator('[name=departmentId]')).toHaveValue('');
  await expect(reopened.locator('[name=title]')).toHaveValue('');
  const {state}=await serverState(request,baseURL,company);
  expect(state.planningAssignments.find(row=>row.id===source.id)).toMatchObject({
    sourceAssignmentId:source.sourceAssignmentId,sourceDepartmentId:'PR',title:'',departmentId:'',hours:1
  });
});
// Field work R15
