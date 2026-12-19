import {test,expect} from '@playwright/test';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import fs from 'node:fs/promises';

const auth=baseURL=>({'X-CWS-Local-User-Email':'local-admin@cws.test',Origin:new URL(baseURL).origin});
function fixture(){
  const st=JSON.parse(DEFAULT_STATE_JSON);
  st.settings.tables.departments=[{id:'ENG',name:'Engineering',color:'#2563eb',active:true},{id:'MON',name:'Montage',color:'#16a34a',active:true}];st.departments={order:['ENG','MON'],byId:Object.fromEntries(st.settings.tables.departments.map(row=>[row.id,{...row}]))};
  st.projects={order:['KEEP','DONE'],byId:{KEEP:{id:'KEEP',nr:'QA-01',name:'Bestaande planning',client:'Klant A',status:'Ingepland',start:'01-12-2026',needHours:24,deptHours:{ENG:24,MON:0}},DONE:{id:'DONE',nr:'QA-02',name:'Afgerond project',client:'Klant B',status:'Gereed',deptHours:{ENG:0,MON:0},needHours:0}},deptHours:[{id:'H1',projectId:'KEEP',deptId:'ENG',hours:24}]};
  st.ganttV2.byProject={KEEP:{rows:[{id:'PH',type:'summary',name:'Engineering',department:'ENG',level:0},{id:'T',type:'task',name:'Tekenen',department:'ENG',parent:'PH',level:1,hoursMode:'manual',hours:24,manualHours:24,progress:0,colorKey:'c1'}],sched:{T:{start:'2026-12-01',end:'2026-12-03',workdays:3,explicitRange:true}},revisions:[]}};
  st.resources={order:['R1'],byId:{R1:{id:'R1',name:'Jan',dept:'ENG',daily:8}}};st.ui.week={year:2026,week:49};st.ui.lastApp='importexport';return st;
}
async function seed(request,baseURL,state=fixture()){
  const headers=auth(baseURL),before=await request.get('/api/state?payload=raw-state',{headers});const version=Number(before.headers()['x-cws-version']);
  const response=await request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(version)},data:{state,baseVersion:version}});expect(response.ok(),await response.text()).toBe(true);
}
async function open(page,app='importexport'){await page.goto(`/index.html?app=${app}`,{waitUntil:'domcontentloaded'});await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app',app);return page.frameLocator('#appFrame');}
async function module(page,app){await page.evaluate(app=>Router.loadApp(app),app);await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app',app);return page.frameLocator('#appFrame');}
async function saved(page,reason='admin-audit'){expect(await page.evaluate(reason=>CWS.persistNow(reason),reason)).toBe(true);}
async function capture(page,testInfo,name){await testInfo.attach(name,{body:await page.screenshot({fullPage:true}),contentType:'image/png'});}
async function download(page,button){const wait=page.waitForEvent('download');await button.click();const file=await wait;return {name:file.suggestedFilename(),text:await fs.readFile(await file.path(),'utf8')};}
const csv=(name,text)=>({name,mimeType:'text/csv',buffer:Buffer.from(text)});
const tab=(frame,id)=>frame.locator(`[data-io-tab="${id}"]`).click();
const close=frame=>frame.locator('.cws-modal').getByRole('button',{name:'Sluiten',exact:true}).last().click();

// A real minimal XLSX ZIP exercises the file chooser, workbook parser and preview.
function xlsx(rows){
  const xml=s=>String(s).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[ch]));
  const worksheet=values=>`<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${values.map((row,i)=>`<row r="${i+1}">${row.map((value,j)=>`<c r="${String.fromCharCode(65+j)}${i+1}" t="inlineStr"><is><t>${xml(value)}</t></is></c>`).join('')}</row>`).join('')}</sheetData></worksheet>`;
  const entries={
    'xl/workbook.xml':'<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Projecten" sheetId="1" r:id="rId1"/><sheet name="Toelichting" sheetId="2" r:id="rId2"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels':'<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/></Relationships>',
    'xl/worksheets/sheet1.xml':worksheet([['Controlebestand'],[],['Projectnummer','Projectnaam','Opdrachtgever','Status','Startdatum','Actie'],...rows]),
    'xl/worksheets/sheet2.xml':worksheet([['Geen projectlijst'],['Alleen toelichting']])
  };
  const crc=buffer=>{let c=0xffffffff;for(const byte of buffer){c^=byte;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;};
  const local=[],central=[];let offset=0;
  for(const [name,content] of Object.entries(entries)){const n=Buffer.from(name),data=Buffer.from(content),checksum=crc(data),head=Buffer.alloc(30);head.writeUInt32LE(0x04034b50);head.writeUInt16LE(20,4);head.writeUInt32LE(checksum,14);head.writeUInt32LE(data.length,18);head.writeUInt32LE(data.length,22);head.writeUInt16LE(n.length,26);local.push(head,n,data);const index=Buffer.alloc(46);index.writeUInt32LE(0x02014b50);index.writeUInt16LE(20,4);index.writeUInt16LE(20,6);index.writeUInt32LE(checksum,16);index.writeUInt32LE(data.length,20);index.writeUInt32LE(data.length,24);index.writeUInt16LE(n.length,28);index.writeUInt32LE(offset,42);central.push(index,n);offset+=head.length+n.length+data.length;}
  const directory=Buffer.concat(central),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(Object.keys(entries).length,8);end.writeUInt16LE(Object.keys(entries).length,10);end.writeUInt32LE(directory.length,12);end.writeUInt32LE(offset,16);return {name:'beheercontrole.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.concat([...local,directory,end])};
}

test.use({viewport:{width:1440,height:1000}});
test.beforeEach(async({request,baseURL})=>seed(request,baseURL));

test('roles show effective account scope; descriptive roles do not become account roles',async({page,request,baseURL},testInfo)=>{
  const frame=await open(page,'rollenrechten');await expect(frame.locator('[data-roles-tab]')).toHaveText(['Gebruikers','Rechtenmatrix','Uitnodigingen']);
  await frame.locator('[data-roles-tab="rights"]').click();await expect(frame.locator('[data-effective-rights] thead th')).toHaveText(['Bevoegdheid','Beheerder','Planner','Afd.planner','Alleen lezen']);
  const planning=frame.locator('[data-effective-rights] tbody tr').filter({hasText:'Afdelingsplanning en planbord wijzigen'});await expect(planning).toContainText('Toegewezen afdelingen');await expect(planning.locator('td').last()).toHaveText('—');await capture(page,testInfo,'p42-effectieve-rechtenmatrix');
  await frame.locator('[data-new-role]').click();await frame.locator('[data-field="roleId"]').fill('audit_reader');await frame.locator('[data-field="roleName"]').fill('Auditbeschrijving');await capture(page,testInfo,'p43-nieuwe-rol');await frame.getByRole('button',{name:'Aanmaken',exact:true}).click();await saved(page);
  expect(await page.evaluate(()=>CWS.getState().roles.audit_reader.permissions)).toEqual(['view_projects','view_planning']);
  await frame.locator('summary').filter({hasText:'Rolbeschrijvingen'}).click();await expect(frame.locator('[data-role-id="admin"]').first()).toBeDisabled();
  await frame.locator('[data-security-check]').click();await expect(frame.locator('.cws-modal')).toContainText('local-admin@cws.test');await expect(frame.locator('.cws-modal [data-effective-rights] thead th')).toHaveCount(5);await expect(frame.locator('.cws-modal')).not.toContainText('Auditbeschrijving');await capture(page,testInfo,'p43-rechtenoverzicht');await close(frame);
  await frame.locator('[data-roles-tab="users"]').click();await frame.locator('[data-new-account]').click();await frame.locator('[data-account-field="email"]').fill('admin-audit-department@cws.test');await frame.locator('[data-account-field="name"]').fill('Afdeling Engineering');await expect(frame.locator('[data-account-field="role"] option')).toHaveCount(4);await frame.locator('[data-account-field="role"]').selectOption('afdelingsplanner');await frame.getByRole('button',{name:'Account opslaan',exact:true}).click();await expect(frame.locator('[data-account-error]')).toContainText('minimaal één afdeling');await frame.locator('[data-account-dept="ENG"]').check();await frame.getByRole('button',{name:'Account opslaan',exact:true}).click();
  await expect(frame.locator('[data-accounts-list]')).toContainText('admin-audit-department@cws.test');const users=await request.get('/api/users',{headers:auth(baseURL)});const account=(await users.json()).users.find(row=>row.email==='admin-audit-department@cws.test');expect(account.departmentIds).toEqual(['ENG']);expect(account.role).toBe('afdelingsplanner');
  const forbidden=await request.get('/api/users',{headers:{...auth(baseURL),'X-CWS-Local-User-Email':account.email}});expect(forbidden.status()).toBe(403);
  const invalid=await request.put('/api/users',{headers:auth(baseURL),data:{email:'custom-role@cws.test',role:'audit_reader',active:true}});expect(invalid.status()).toBe(400);
});

test('legacy invitation notes remain available and revocable while new invitations use the company workflow',async({page,request,baseURL},testInfo)=>{
  const legacy=fixture();
  legacy.portalInvites=[{id:'legacy-invitation-note',name:'Nieuwe collega',email:'invitation-audit@example.test',departmentId:'MON',role:'viewer',invitedAt:'2026-12-01T10:00:00.000Z',expiresAt:'2026-12-15T10:00:00.000Z',sentAt:null,status:'registered_not_sent',tokenHash:'f'.repeat(64)}];
  await seed(request,baseURL,legacy);
  const outgoing=[];page.on('request',req=>{if(/\/api\/(mail|invite)/.test(new URL(req.url()).pathname))outgoing.push(req.url());});
  const frame=await open(page,'rollenrechten');await expect(frame.locator('[data-company-users]')).toHaveText('Medewerker uitnodigen');await frame.locator('[data-roles-tab="invites"]').click();await frame.locator('[data-invitation-notes] summary').click();
  await expect(frame.locator('[data-new-invite]')).toHaveCount(0);await expect(frame.locator('[data-role-panel="invites"]')).toContainText('Geregistreerd; niet verzonden');await expect(frame.locator('[data-role-panel="invites"]')).toContainText('invitation-audit@example.test');await capture(page,testInfo,'p44-eerdere-uitnodigingsnotitie');
  const invite=await page.evaluate(()=>CWS.getState().portalInvites.at(-1));expect(invite.departmentId).toBe('MON');expect(invite.sentAt).toBeNull();expect(invite.status).toBe('registered_not_sent');expect(invite.token).toBeUndefined();expect(invite.tokenHash).toHaveLength(64);expect(outgoing).toEqual([]);
  await frame.locator('[data-revoke-invite]').click();await saved(page);await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await frame.locator('[data-roles-tab="invites"]').click();await frame.locator('[data-invitation-notes] summary').click();await expect(frame.locator('[data-role-panel="invites"]')).toContainText('Ingetrokken');expect(outgoing).toEqual([]);
});

test('three CSV schemas download and import real values atomically, retaining zero hours and completed status',async({page},testInfo)=>{
  const frame=await open(page);await expect(frame.locator('[data-io-tab]')).toHaveText(['CSV import','Excel projecten','State JSON / SQL','Herstellen','Diagnose']);await capture(page,testInfo,'p55-drie-csv-schemas');
  for(const [id,header] of [['tplProjects','Projectnummer'],['tplResources','UrenPerDag'],['tplAlloc','ResourceNaam']]){const file=await download(page,frame.locator('#'+id));expect(file.name).toMatch(/template\.csv$/);expect(file.text).toContain(header);}
  await frame.locator('#impProjects').setInputFiles(csv('projecten.csv','Projectnummer;Projectnaam;Opdrachtgever;Status;Startdatum\nQA-02;Afgerond bijgewerkt;Klant B;;\nQA-03;"CSV project\nmet tweede regel";Klant C;In uitvoering;02-12-2026'));
  await expect(frame.locator('#ioResult')).toContainText('Projecten geïmporteerd: 2');expect(await page.evaluate(()=>CWS.getState().projects.byId.DONE.status)).toBe('Gereed');expect(await page.evaluate(()=>Object.values(CWS.getState().projects.byId).find(row=>row.nr==='QA-03').status)).toBe('In te plannen');
  await frame.locator('#impResources').setInputFiles(csv('resources.csv','Naam;Afdeling;UrenPerDag\nZoë;Engineering;0\nJan;Engineering;8,5'));
  await expect(frame.locator('#ioResult')).toContainText('Resources geïmporteerd: 2');expect(await page.evaluate(()=>Object.values(CWS.getState().resources.byId).find(row=>row.name==='Zoë').daily)).toBe(0);
  await frame.locator('#impResources').setInputFiles(csv('ongeldig.csv','Naam;Afdeling;UrenPerDag\nMagNietHalf;Engineering;4\nVerkeerd;NietBestaand;8'));
  await expect(frame.locator('#ioResult')).toContainText('Regel 3: Afdeling');expect(await page.evaluate(()=>Object.values(CWS.getState().resources.byId).some(row=>row.name==='MagNietHalf'))).toBe(false);expect(await page.evaluate(()=>CWS.departments.list().map(row=>row.id))).toEqual(['ENG','MON']);
  await frame.locator('#impAlloc').setInputFiles(csv('toewijzingen.csv','Week;Projectnummer;ResourceNaam;Dag;Uren\n2026-W49;QA-01;Jan;2;10'));
  await expect(frame.locator('#ioResult')).toContainText('Toewijzingen geïmporteerd: 1');expect(await page.evaluate(()=>CWS.getState().allocations.byWeek['2026-W49'][0].hours)).toBe(10);
  await frame.locator('#impAlloc').setInputFiles(csv('verkeerde-koppeling.csv','Week;Projectnummer;ResourceNaam;Dag;Uren\n2026-W49;QA-01;Jan;3;2\n2026-W49;ONBEKEND;Jan;4;3'));await expect(frame.locator('#ioResult')).toContainText('Er zijn geen regels geïmporteerd');expect(await page.evaluate(()=>CWS.getState().allocations.byWeek['2026-W49'].length)).toBe(1);
  await saved(page);await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');expect(await page.evaluate(()=>Object.values(CWS.getState().resources.byId).find(row=>row.name==='Zoë').daily)).toBe(0);expect(await page.evaluate(()=>CWS.getState().projects.byId.DONE.status)).toBe('Gereed');
});

test('Excel chooser previews sheet, exact actions and canonical statuses before adding or updating by project number',async({page},testInfo)=>{
  const frame=await open(page);await tab(frame,'excel');await frame.locator('#importExcelBtn').click();
  const rows=[['QA-02','Afgerond aangepast','Klant B','In uitvoering','01-12-2026','Bronnotitie'],['QA-03','Nieuw Excelproject','Klant C','Te plannen','02-12-2026','Andere notitie']];
  await page.locator('#excelImportFile').setInputFiles(xlsx(rows));await expect(page.locator('#excelImportSheetHint')).toContainText('Header op rij 3');await expect(page.locator('#excelPreviewBody tr')).toHaveCount(2);await expect(page.locator('#excelPreviewBody tr').first()).toContainText('Bijwerken');await expect(page.locator('#excelPreviewBody tr').first()).toContainText('Gereed');await expect(page.locator('#excelPreviewBody tr').last()).toContainText('Toevoegen');await expect(page.locator('#excelPreviewBody tr').last()).toContainText('In te plannen');expect(await page.evaluate(()=>CWS.getState().projects.order.length)).toBe(2);await capture(page,testInfo,'p56-excel-werkblad-preview');
  await page.locator('#excelImportSheet').selectOption('Toelichting');await expect(page.locator('#excelImportProjects')).toBeDisabled();await page.locator('#excelImportSheet').selectOption('Projecten');await page.locator('#excelImportProjects').click();await expect(page.locator('#excelImportResult')).toContainText('1 nieuw, 1 bijgewerkt');await saved(page);
  rows[1][1]='Nieuwe naam zelfde nummer';await page.locator('#excelImportFile').setInputFiles(xlsx(rows));await expect(page.locator('#excelPreviewBody tr').last()).toContainText('Bijwerken');await page.locator('#excelImportProjects').click();await expect(page.locator('#excelImportResult')).toContainText('0 nieuw, 2 bijgewerkt');await saved(page);
  const result=await page.evaluate(()=>({projects:Object.values(CWS.getState().projects.byId),depts:CWS.departments.list().map(row=>row.id)}));expect(result.projects).toHaveLength(3);expect(result.projects.find(p=>p.nr==='QA-03').name).toBe('Nieuwe naam zelfde nummer');expect(result.projects.find(p=>p.nr==='QA-02').status).toBe('Gereed');expect(result.depts).toEqual(['ENG','MON']);
});

test('JSON and SQL analysis bind to exact text, preserve quoted names and require confirmed import',async({page},testInfo)=>{
  const frame=await open(page);await tab(frame,'state');const before=await page.evaluate(()=>CWS.getState()),incoming=structuredClone(before);incoming.projects.byId.KEEP.name='O\'Neill "Hal A"';incoming.settings.tables.departments.push({id:'FOREIGN',name:'Foreign',active:true});
  const sql="INSERT INTO app_state(state_json) VALUES ('"+JSON.stringify(incoming).replaceAll("'","''")+"');";
  await frame.locator('#v67ImportText').fill(sql);await frame.locator('#v67PreviewBtn').click();await expect(frame.locator('#v67ImportBtn')).toBeEnabled();await expect(frame.locator('#ioImportAnalysis')).toContainText('Geen blokkade');await capture(page,testInfo,'p57-json-sql-analyse');
  await frame.locator('#v67ImportText').fill(sql+'\n');await expect(frame.locator('#v67ImportBtn')).toBeDisabled();await expect(frame.locator('#ioImportAnalysis')).toContainText('opnieuw');await frame.locator('#v67PreviewBtn').click();
  page.once('dialog',dialog=>dialog.accept('verkeerd'));await frame.locator('#v67ImportBtn').click();expect(await page.evaluate(()=>CWS.getState().projects.byId.KEEP.name)).toBe(before.projects.byId.KEEP.name);
  page.once('dialog',dialog=>dialog.accept('IMPORTEREN'));await frame.locator('#v67ImportBtn').click();await expect(frame.locator('#ioResult')).toContainText('Planning geïmporteerd');await saved(page,'import:admin-audit');
  expect(await page.evaluate(()=>CWS.getState().projects.byId.KEEP.name)).toBe('O\'Neill "Hal A"');expect(await page.evaluate(()=>CWS.departments.list().map(row=>row.id))).toEqual(['ENG','MON']);expect(await page.evaluate(()=>CWS.recovery.getRecoveryLock().minProjects)).toBe(2);
  await frame.locator('#v67ImportText').fill('{ongeldig');await frame.locator('#v67PreviewBtn').click();await expect(frame.locator('#v67ImportBtn')).toBeDisabled();await expect(frame.locator('#ioImportAnalysis')).toContainText('Geen bruikbare');
  await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');expect(await page.evaluate(()=>CWS.getState().projects.byId.KEEP.name)).toBe('O\'Neill "Hal A"');
});

test('small planning snapshots, real baseline lock, confirmed restore and diagnostic downloads work',async({page},testInfo)=>{
  const frame=await open(page);await tab(frame,'recovery');await frame.locator('#v67Snapshot').click();await expect(frame.locator('#ioSnapshotStatus')).toContainText('Beschikbaar');await frame.locator('#v68LockBtn').click();await expect(frame.locator('#ioRecoveryLock')).toContainText('minimaal 2');expect(await page.evaluate(()=>CWS.validateState().valid)).toBe(true);await capture(page,testInfo,'p58-herstelstatus-met-echte-aantallen');
  page.once('dialog',dialog=>dialog.dismiss());await frame.locator('#clearBtn').click();expect(await page.evaluate(()=>CWS.getState().projects.order.length)).toBe(2);await frame.locator('#v68UnlockBtn').click();
  const reset=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/state-reset'&&response.request().method()==='POST');page.once('dialog',dialog=>dialog.accept('DATA LEEGMAKEN'));await frame.locator('#clearBtn').click();expect((await reset).ok()).toBe(true);expect(await page.evaluate(()=>CWS.getState().projects.order.length)).toBe(0);
  page.once('dialog',dialog=>dialog.accept('HERSTELLEN'));await frame.locator('#v67Restore').click();await saved(page,'restore-admin-audit');expect(await page.evaluate(()=>CWS.getState().projects.order)).toEqual(['KEEP','DONE']);await frame.locator('#v68UnlockBtn').click();
  const exported=await download(page,frame.locator('#expJson'));expect(JSON.parse(exported.text).projects.order).toEqual(['KEEP','DONE']);await tab(frame,'diagnostics');
  const diagnosis=JSON.parse((await download(page,frame.locator('#v68DoctorBtn'))).text);expect(diagnosis.metrics.projectCount).toBe(2);expect(diagnosis.validation.valid).toBe(true);expect(diagnosis.checks.some(check=>check.ok===false)).toBe(true);expect(diagnosis.ok).toBe(false);
  const readiness=JSON.parse((await download(page,frame.locator('#v70ReadinessBtn'))).text);expect(readiness.metrics.projectCount).toBe(2);await frame.locator('#v78BootDiagnoseBtn').click();await expect(frame.locator('#v78BootDiagnose')).toContainText('Projecten: 2');await capture(page,testInfo,'p59-diagnose-en-opstartcontrole');
});

test('local fixture remains isolated across edits, iframe API attempts and reload, then returns to shared data',async({page,request,baseURL},testInfo)=>{
  let frame=await open(page);await tab(frame,'recovery');await frame.locator('#v67Snapshot').click();
  const initial=await request.get('/api/state?payload=raw-state',{headers:auth(baseURL)}),version=initial.headers()['x-cws-version'];
  const originalLocal=await page.evaluate(()=>Object.fromEntries(Object.keys(localStorage).filter(key=>/state\.snapshot|recoveryLock|pending-base/.test(key)).map(key=>[key,localStorage.getItem(key)])));
  const writes=[];page.on('request',req=>{if(new URL(req.url()).pathname.startsWith('/api/')&&!['GET','HEAD','OPTIONS'].includes(req.method()))writes.push(req.method()+' '+new URL(req.url()).pathname);});
  await tab(frame,'diagnostics');page.once('dialog',dialog=>dialog.accept('TESTGEGEVENS LADEN'));await frame.locator('#v67Fixture').click();await expect(frame.locator('#ioLocalTest')).toBeVisible();await expect(page.locator('#storagePill')).toContainText('Lokale testmodus');expect(await page.evaluate(()=>CWS.getStateMetrics().projectCount)).toBe(76);await capture(page,testInfo,'p59-lokale-testmodus');
  frame=await module(page,'projecten');await frame.locator('#newProject').click();await frame.locator('#npNr').fill('ONLY-LOCAL');await frame.locator('#npName').fill('Uitsluitend lokale test');await frame.locator('#npSave').click();await saved(page);expect(await page.evaluate(()=>CWS.getStateMetrics().projectCount)).toBe(77);
  const isolated=await frame.locator('body').evaluate(async()=>{const r=await fetch('/api/users',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'must-not-exist@example.test',role:'admin'})});return {status:r.status,...await r.json()};});expect(isolated.code).toBe('LOCAL_TEST_MODE');expect(isolated.status).toBe(409);
  await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');expect(await page.evaluate(()=>CWS.recovery.isLocalTestMode())).toBe(true);expect(await page.evaluate(()=>CWS.getStateMetrics().projectCount)).toBe(77);frame=await module(page,'importexport');await tab(frame,'recovery');page.once('dialog',dialog=>dialog.accept('DATA LEEGMAKEN'));await frame.locator('#clearBtn').click();expect(await page.evaluate(()=>CWS.getStateMetrics().projectCount)).toBe(0);page.once('dialog',dialog=>dialog.accept('DEMO OVERSCHRIJVEN'));await frame.locator('#demoBtn').click();expect(await page.evaluate(()=>CWS.getStateMetrics().projectCount)).toBe(5);expect(await page.evaluate(()=>Object.values(CWS.getState().projects.byId).some(project=>project.status==='In uitvoering'))).toBe(false);expect(await page.evaluate(()=>Object.fromEntries(Object.keys(localStorage).filter(key=>/state\.snapshot|recoveryLock|pending-base/.test(key)).map(key=>[key,localStorage.getItem(key)])))).toEqual(originalLocal);
  const unchanged=await request.get('/api/state?payload=raw-state',{headers:auth(baseURL)});expect(unchanged.headers()['x-cws-version']).toBe(version);expect((await unchanged.json()).projects.order).toEqual(['KEEP','DONE']);expect(writes).toEqual([]);
  frame=await module(page,'importexport');await frame.locator('#ioLeaveTest').click();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await expect.poll(()=>page.evaluate(()=>CWS.recovery.isLocalTestMode())).toBe(false);expect(await page.evaluate(()=>CWS.getStateMetrics().projectCount)).toBe(2);expect(await page.evaluate(()=>CWS.getState().projects.order)).toEqual(['KEEP','DONE']);expect(writes).toEqual([]);
});

test('P38 CSV resource and assignment imports reject ambiguous hours and extra decimal columns atomically',async({page})=>{
  const frame=await open(page);await tab(frame,'csv');
  const before=await page.evaluate(()=>[CWS.getState().resources,CWS.getState().allocations]);
  await frame.locator('#impResources').setInputFiles(csv('resources.csv','Naam;Afdeling;UrenPerDag\nJan;Engineering;1,250'));
  await expect(frame.locator('#ioResult')).toContainText('Onduidelijk aantal uren');
  await frame.locator('#impAlloc').setInputFiles(csv('uren.csv','Week;Projectnummer;ResourceNaam;Dag;Uren\n2026-W49;QA-01;Jan;2;1.250'));
  await expect(frame.locator('#ioResult')).toContainText('Onduidelijk aantal uren');
  await frame.locator('#impAlloc').setInputFiles(csv('uren.csv','Week,Projectnummer,ResourceNaam,Dag,Uren\n2026-W49,QA-01,Jan,2,1,250'));
  await expect(frame.locator('#ioResult')).toContainText('Meer waarden dan kolommen');
  expect(await page.evaluate(()=>[CWS.getState().resources,CWS.getState().allocations])).toEqual(before);
});
