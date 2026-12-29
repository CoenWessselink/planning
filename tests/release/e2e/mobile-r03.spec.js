import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { DEFAULT_STATE_JSON } from "../../../functions/api/_shared.js";
import { internalCompanyStorage } from '../helpers/internal-company.mjs';

test.use({storageState: internalCompanyStorage});

const PROJECT="mobile-r03", ANCHOR="2026-11-30";
test.use({viewport:{width:390,height:844}});
function fixture(){
  const s=JSON.parse(DEFAULT_STATE_JSON);
  s.settings.tables.departments=["Engineering","Productie"].map(name=>({id:name,name,active:true}));
  s.departments={order:["Engineering","Productie"],byId:Object.fromEntries(s.settings.tables.departments.map(d=>[d.id,d]))};
  s.settings.tables.employees=s.settings.tables.departments.map(d=>({id:`person-${d.id}`,name:`Medewerker ${d.name}`,dept:d.id,active:true,ma:8,di:8,wo:8,do:8,vr:8,za:0,zo:0}));
  s.settings.calendar={workweek:{1:true,2:true,3:true,4:true,5:true,6:false,7:false},overrides:{}};
  s.projects.order=[PROJECT];s.projects.byId={[PROJECT]:{id:PROJECT,nr:"MOB-001",name:"Mobiele referentie",status:"Ingepland",start:"30-11-2026",needHours:32,deptHours:{Engineering:12,Productie:20}}};
  s.projects.deptHours=[{projectId:PROJECT,deptId:"Engineering",hours:12},{projectId:PROJECT,deptId:"Productie",hours:20}];
  const rows=[{id:"PH",name:"Voorbereiding",type:"summary",level:0,department:"Engineering"},{id:"A",name:"Werkvoorbereiding",type:"task",parent:"PH",level:1,department:"Engineering",hoursMode:"manual",manualHours:12,hours:12,duration:2},{id:"B",name:"Fabricage van staal",type:"task",parent:"PH",level:1,department:"Productie",hoursMode:"manual",manualHours:20,hours:20,duration:2,predecessor:"AFS"}];
  const sched={A:{start:"2026-11-30",end:"2026-12-01",workdays:2,explicitRange:true},B:{start:"2026-12-02",end:"2026-12-03",workdays:2,explicitRange:true}};
  s.ganttV2.byProject={[PROJECT]:{rows,sched,revisions:[{id:"MOBILE-REV",revNo:"R01",revisionDate:"2026-11-30",status:"Definitief",snapshot:{rows:structuredClone(rows),sched:structuredClone(sched)}}]}};
  return s;
}
async function seed(request,baseURL){
  const headers={"X-CWS-Local-User-Email":"local-admin@cws.test",Origin:new URL(baseURL).origin};
  const old=await request.get("/api/state?payload=raw-state",{headers});expect(old.ok()).toBe(true);
  const baseVersion=Number(old.headers()["x-cws-version"]||0);
  const response=await request.put("/api/state",{headers:{...headers,"X-CWS-Destructive-Intent":"import","X-CWS-Destructive-Confirm":String(baseVersion)},data:{baseVersion,state:fixture()}});
  expect(response.ok(),await response.text()).toBe(true);
}
async function enableEditing(page){
  const root=page.locator('html');
  await expect(root).toHaveAttribute('data-mobile-mode','view');
  await page.locator('[data-mobile-action=currentMode]').click();
  await page.locator('#mobileSheet [data-mobile-action=mode]').click();
  await expect(root).toHaveAttribute('data-mobile-mode','edit');
  await expect(page.frameLocator('#appFrame').locator('html')).toHaveAttribute('data-mobile-mode','edit');
}
async function open(page,app){
  await page.addInitScript(anchor=>{if(window.top!==window||sessionStorage.getItem("cws.capacity.r02"))return;sessionStorage.setItem("cws.capacity.r02",JSON.stringify({mode:"week",anchor,weeks:8,status:"Alle",dept:"",open:{},departmentsOpen:{},showHeatmap:true,showProjects:true,showSummaries:true,compact:true}));},ANCHOR);
  await page.goto(`/index.html?app=${app}`,{waitUntil:"domcontentloaded"});
  await expect(page.locator("body")).toHaveAttribute("data-cws-ready","true");
  await expect(page.locator("#appFrame")).toHaveAttribute("data-loaded-app",app);
  const frame=page.frames().find(f=>f.url().includes(app==="gantt"?"laag4_gantt":"laag5_capaciteit"));
  if(page.viewportSize().width<768){
    if(app==='gantt'&&page.viewportSize().width<page.viewportSize().height){
      await expect(frame.locator('#mobileAgenda')).toBeVisible();
      await frame.locator('#agendaSwitch').click();
    }
    await expect(frame.locator(app==='gantt'?'#boardWrap':'#matrixWrap')).toBeVisible();
    await expect(frame.locator(app==='gantt'?'#mobileGanttList':'#capMobileCards')).toBeHidden();
    await enableEditing(page);
  }
  // R21 omits the duplicate hidden phone list on desktop. Check the actual
  // task table before exercising revision, archive and PDF operations there.
  if(app==="gantt" && page.viewportSize().width>=768){
    await expect(frame.locator("#tableRows tr[data-id]").first()).toBeVisible();
    await expect(frame.locator("#mobileGanttList [data-mobile-row]")).toHaveCount(0);
  }else{
    await expect(frame.locator(app==="gantt"?"[data-mobile-row]":"[data-mobile-department]").first()).toBeAttached();
  }
  return frame;
}
test.beforeEach(async({request,baseURL})=>seed(request,baseURL));

test("mobiele Gantt bewaart losse tijdschaal en lijst/tijdlijn, taaknamen en alle acties",async({page},testInfo)=>{
  const errors=[],writes=[];page.on("pageerror",e=>errors.push(String(e)));page.on("request",r=>{if(r.method()==="PUT"&&new URL(r.url()).pathname==="/api/state")writes.push(r.url());});
  const f=await open(page,"gantt");
  await f.locator('[data-mobile-view="list"]').click();await expect(f.locator("#mobileGanttList")).toBeVisible();
  for(const zoom of ["day","month","week"]){
    await f.locator(`[data-mobile-zoom="${zoom}"]`).click();
    expect(await f.evaluate(()=>CWS_GanttFrameAPI.getUi())).toMatchObject({zoom,mobileView:"list",view:"both"});
    await expect(f.locator("#boardWrap")).toBeHidden();await expect(f.locator("#mobileGanttList")).toBeVisible();
  }
  await page.screenshot({path:testInfo.outputPath("mobile-gantt-list.png")});
  await f.locator('[data-mobile-view="timeline"]').click();
  await expect(f.locator("#boardWrap")).toBeVisible();await expect(f.locator("#mobileGanttList")).toBeHidden();
  await expect(f.locator('[data-id="A"] .mobile-gantt-timeline-name')).toHaveText("Werkvoorbereiding");
  const geometry=await f.evaluate(()=>{const row=document.querySelector('#tableRows tr[data-id="B"]'),lane=document.querySelector('#lanes .lane[data-id="B"]');return{drift:Math.abs(row.getBoundingClientRect().top-lane.getBoundingClientRect().top),sameCalendar:document.querySelector("#timeline").innerHTML===document.querySelector("#timelineBottom").innerHTML};});
  expect(geometry.drift).toBeLessThan(1);expect(geometry.sameCalendar).toBe(true);
  await page.screenshot({path:testInfo.outputPath("mobile-gantt-timeline.png")});
  await f.locator('[data-mobile-view="list"]').click();await f.locator('[data-mobile-select="A"]').check();await f.locator('[data-mobile-select="B"]').check();await expect(f.locator("#bulkCount")).toHaveText("2 geselecteerd");await f.locator("#bulkClearBtn").click();
  await f.locator('[data-mobile-collapse="PH"]').click();await expect(f.locator('[data-mobile-row="A"]')).toHaveCount(0);await f.locator('[data-mobile-collapse="PH"]').click();
  await f.locator('[data-mobile-menu="A"]').click();await expect(f.locator("#ganttContextMenu.show")).toBeVisible();await f.locator('[data-ctx-action="open"]').click();await expect(f.locator("#mName")).toHaveValue("Werkvoorbereiding");await f.locator("#modalClose").click();
  await f.locator("#mobileGanttMore").click();await expect(f.locator("details.r02-menu")).toHaveCount(5);await expect(f.locator("#addTaskBtn")).toBeVisible();await f.locator("#deptSel").selectOption("Productie");await f.locator("#mobileGanttMore").click();await expect(f.locator('[data-mobile-row="A"]')).toHaveCount(0);
  await f.locator("#mobileGanttMore").click();await f.locator("#deptSel").selectOption("");await f.locator("#mobileGanttMore").click();
  await f.evaluate(()=>CWS_GanttFrameAPI.setRevisionId("MOBILE-REV"));await expect(f.locator("#mobileGanttRevision")).toContainText("alleen lezen");
  await expect(page.locator('html')).toHaveAttribute('data-mobile-mode','view');
  await page.locator('[data-mobile-action=currentMode]').click();
  await expect(page.locator('#mobileSheet [data-mobile-action=mode]')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await f.locator('#tableRows tr[data-id=A] .mobile-gantt-timeline-name').click();
  const reader=f.locator('#ganttViewSheet');
  await expect(reader).toBeVisible();
  await expect(reader.locator('#ganttViewTitle')).toHaveText('Werkvoorbereiding');
  await expect(reader.locator('input,textarea,select,[contenteditable=true]')).toHaveCount(0);
  await expect(f.locator('#modalSave')).toBeHidden();
  await reader.getByRole('button',{name:'Sluiten'}).click();
  await expect(reader).toBeHidden();
  await f.locator('#mobileGanttRevision [data-trigger="liveBtn"]').click();
  await page.setViewportSize({width:1440,height:1000});await expect(f.locator("#ganttToolbar")).toBeVisible();await expect(f.locator("#mobileGanttList")).toBeHidden();expect(await f.evaluate(()=>CWS_GanttFrameAPI.getUi().view)).toBe("both");
  expect(writes).toEqual([]);expect(errors).toEqual([]);
});

test("mobiele taakeditor bewaart een wijziging na serveropslag en herladen",async({page})=>{
  const f=await open(page,"gantt");await f.locator('[data-mobile-view="list"]').click();await f.locator('[data-mobile-open="A"]').click();await f.locator("#mName").fill("Werkvoorbereiding mobiel gewijzigd");await f.locator("#modalSave").click();
  await page.evaluate(()=>CWS.persistNow("mobile-edit-e2e"));await expect.poll(()=>page.evaluate(()=>CWS.storageStatus.unsynced)).toBe(false);
  await page.reload({waitUntil:"domcontentloaded"});await expect(page.locator("body")).toHaveAttribute("data-cws-ready","true");
  await enableEditing(page);
  const updated=page.frameLocator("#appFrame");await expect(updated.locator('[data-mobile-open="A"]')).toContainText("Werkvoorbereiding mobiel gewijzigd");
  expect(await page.evaluate(()=>CWS.getState().ganttV2.byProject["mobile-r03"].rows.length)).toBe(3);
});

test("mobiele capaciteitskaarten delen filters, WHY, matrix en CSV met desktop",async({page},testInfo)=>{
  const f=await open(page,"capaciteit");
  for(const mode of ["week","day","month"]){
    await f.locator(`[data-cap-mobile-view="${mode}"]`).click();
    const totals=await f.evaluate(()=>{const m=CWS_CapacityR02.getModel(),cards=[...document.querySelectorAll(".cap-mobile-card")];return{needed:cards.reduce((n,el)=>n+Number(el.dataset.needed),0),available:cards.reduce((n,el)=>n+Number(el.dataset.available),0),remaining:cards.reduce((n,el)=>n+Number(el.dataset.remaining),0),model:{needed:m.plannedTotal,available:m.availableTotal,remaining:m.remainingTotal},projectTotals:m.projectTotals};});
    expect(totals.needed).toBeCloseTo(totals.model.needed,2);expect(totals.available).toBeCloseTo(totals.model.available,2);expect(totals.remaining).toBeCloseTo(totals.model.remaining,2);
    expect(totals.available).toBe({week:640,day:160,month:2080}[mode]);expect(totals.projectTotals).toMatchObject({available:32,needed:32,remaining:0});await expect(f.locator("#matrixWrap")).toBeHidden();
  }
  await f.locator('[data-cap-mobile-view="week"]').click();await page.screenshot({path:testInfo.outputPath("mobile-capacity-cards.png")});
  await f.locator("#capMobileMore>summary").click();await f.locator("#capMobileDept").selectOption("Productie");await f.locator("#capMobileStatus").selectOption("Ingepland");await f.locator("#capMobileMore>summary").click();await expect(f.locator("#capMobileMore")).not.toHaveAttribute("open","");
  await expect(f.locator(".cap-mobile-card")).toHaveCount(1);await expect(f.locator(".cap-mobile-card")).toHaveAttribute("data-needed","20");await expect(f.locator(".cap-mobile-card")).toHaveAttribute("data-available","320");await expect(f.locator(".cap-mobile-card")).toHaveAttribute("data-remaining","300");
  await f.locator('[data-mobile-why="Productie"]').click();await expect(f.locator("#whyTotal")).toHaveText("20 u");await expect(f.locator("#modalBody")).toContainText("Fabricage van staal");await expect(f.locator("#modalBody")).not.toContainText("Werkvoorbereiding");await f.locator("#modalClose").click();
  const before=await page.evaluate(()=>JSON.stringify(CWS.getState().capacity));
  await f.locator('[data-mobile-dept-menu="Productie"]').click();
  await f.getByRole("menuitem",{name:"Personeelscapaciteit wijzigen",exact:true}).click();
  await expect(f.locator("#modalTitle")).toHaveText("Personeelscapaciteit · Productie");
  await expect(f.locator("[data-capacity-scope]")).toHaveAttribute("data-start","2026-11-30");await expect(f.locator("[data-capacity-scope]")).toHaveAttribute("data-end","2027-01-24");
  await expect(f.locator("[data-cap-hours]")).toHaveCount(7);
  await f.locator('[data-cap-hours="2026-11-30"]').fill("0");
  await f.locator("#modalCancel").click();await expect(f.locator("#modalBack")).toBeHidden();
  expect(await page.evaluate(()=>JSON.stringify(CWS.getState().capacity))).toBe(before);
  await f.locator("#capMobileMore>summary").click();await f.locator("#capMobileMatrix").click();await expect(f.locator("#matrixWrap")).toBeVisible();await expect(f.locator("#capMobileCards")).toBeHidden();
  await f.locator("#capMobileMore>summary").click();const pending=page.waitForEvent("download");await f.locator("#capMobileCsv").click();const download=await pending,csv=await readFile(await download.path(),"utf8");expect(csv).toContain("Totaal projecten");expect(csv).toContain('Beschikbaar (projectbudget),Benodigd (hele planning),Verschil');expect(csv).toContain("20");expect(download.suggestedFilename()).toContain("Ingepland_Productie");
});

test("revisiedialoog leest zonder statemutatie en het archief blijft na herstel en herladen behouden",async({page})=>{
  await page.setViewportSize({width:1440,height:1000});const f=await open(page,"gantt");
  const openRevisions=async frame=>{await frame.locator(".r02-menu>summary").filter({hasText:"Revisies"}).click();await frame.locator("#revisionsBtn").click();await expect(frame.locator('[data-r02-rev-action="view"]')).toBeVisible();};
  const calls=[];page.on("request",r=>{if(new URL(r.url()).pathname==="/api/revisions")calls.push(r.url());});
  const before=await page.evaluate(()=>JSON.stringify(CWS.getState()));
  await openRevisions(f);expect(await page.evaluate(()=>JSON.stringify(CWS.getState()))).toBe(before);
  await f.locator('[data-r02-rev-action="view"]').click();await expect(f.locator("#modalBack")).not.toHaveClass(/show/);expect(await f.evaluate(()=>CWS_GanttFrameAPI.getUi().revisionId)).toBe("MOBILE-REV");expect(await page.evaluate(()=>JSON.stringify(CWS.getState()))).toBe(before);expect(calls).toHaveLength(1);
  await f.locator("#liveBtn").click();
  await f.locator('#tableRows tr[data-id="A"] .r02-row-menu').click();await f.locator('[data-ctx-action="open"]').click();await f.locator("#mName").fill("Actuele wijziging");await f.locator("#modalSave").click();
  await page.evaluate(()=>CWS.persistNow("revision-live-change"));await expect.poll(()=>page.evaluate(()=>CWS.storageStatus.unsynced)).toBe(false);
  await openRevisions(f);page.once("dialog",d=>d.accept());await f.locator('[data-r02-rev-action="restore"]').click();await expect(f.locator("#modalBack")).not.toHaveClass(/show/);
  await expect.poll(()=>page.evaluate(()=>CWS.storageStatus.unsynced)).toBe(false);expect(await f.evaluate(()=>CWS_GanttFrameAPI.getModel().rows.find(r=>r.id==="A").name)).toBe("Werkvoorbereiding");
  await openRevisions(f);await expect(f.locator('[data-r02-rev-action="delete"]')).toHaveCount(0);
  await expect.poll(()=>page.evaluate(()=>CWS.storageStatus.unsynced)).toBe(false);await page.reload({waitUntil:"domcontentloaded"});await expect(page.locator("body")).toHaveAttribute("data-cws-ready","true");
  expect(await page.evaluate(()=>CWS.getState().ganttV2.byProject["mobile-r03"].revisions.length)).toBe(1);
});

test("lokale revisieacties lezen of schrijven nooit het serverarchief",async({page})=>{
  await page.setViewportSize({width:1440,height:1000});const f=await open(page,"gantt");
  expect(await page.evaluate(()=>CWS.recovery.loadRestoredD1Fixture().ok)).toBe(true);
  await expect.poll(()=>f.evaluate(()=>CWS_GanttFrameAPI.getProjectId())).not.toBe(PROJECT);
  await f.evaluate(()=>{const project=CWS_GanttFrameAPI.getProjectId(),model=CWS.gantt.getProjectGantt(project);model.revisions=[{id:"LOCAL-ONLY-REV",revNo:"T01",revisionDate:"2026-12-01",status:"Concept",snapshot:{rows:structuredClone(model.rows),sched:structuredClone(model.sched)}}];CWS.gantt.saveProjectGantt(project,model,{action:"gantt_revision_save"});CWS_GanttFrameAPI.render();});
  const calls=[];page.on("request",r=>{if(new URL(r.url()).pathname.includes("revision"))calls.push({url:r.url(),method:r.method()});});
  await f.locator(".r02-menu>summary").filter({hasText:"Revisies"}).click();await f.locator("#revisionsBtn").click();await expect(f.locator('[data-r02-rev-action="view"]')).toBeVisible();await expect(f.locator("#modalBody tr[data-rev]")).toHaveCount(1);
  await f.locator('[data-r02-rev-action="view"]').click();expect(await f.evaluate(()=>CWS_GanttFrameAPI.getUi().revisionId)).toBe("LOCAL-ONLY-REV");await f.locator("#liveBtn").click();
  await f.locator(".r02-menu>summary").filter({hasText:"Revisies"}).click();await f.locator("#revisionsBtn").click();await expect(f.locator('[data-r02-rev-action="view"]')).toBeVisible();await expect(f.locator('[data-r02-rev-action="delete"]')).toHaveCount(0);
  expect((await f.evaluate(()=>CWS_GanttFrameAPI.getModel())).revisions).toHaveLength(1);expect(calls).toEqual([]);
});

test('één revisie bewaren en tweemaal delen met behoud van ontvangers en revisienummer',async({page,request})=>{
  const available=await request.get('/api/revision-deliveries?projectId='+PROJECT+'&revisionId=MOBILE-REV');
  test.skip(available.status()===404,'Requires revision dispatch migration 0025.');
  const pdf=Buffer.from('%PDF-1.4\n91002 revision bytes\n%%EOF');
  const uploaded=await request.post('/api/files?'+new URLSearchParams({projectId:PROJECT,name:'91002.pdf',category:'planning'}),{
    headers:{'Content-Type':'application/pdf','X-CWS-Company':'internal',Origin:new URL(available.url()).origin},data:pdf});
  expect(uploaded.status(),await uploaded.text()).toBe(201);
  const file=(await uploaded.json()).file;
  await page.setViewportSize({width:1400,height:950});
  const f=await open(page,'gantt');
  await f.locator('#saveRevisionBtn').click();
  await f.locator('#revDesc').fill('Revisieproef 91002');
  await f.locator('#revStart').fill('2026-11-30');
  await f.locator('#revEnd').fill('2026-11-29');
  await f.locator('#modalSave').click();
  expect(await f.locator('#revEnd').evaluate(el=>el.validity.rangeUnderflow)).toBe(true);
  await f.locator('#revEnd').fill('2026-12-01');
  await f.locator('#revPdf').selectOption(file.id);
  const self=f.locator('#revRecipients label').filter({hasText:'local-admin@cws.test'}).getByRole('checkbox');
  await self.check();
  await expect(f.locator('#modalSave')).toHaveText('Delen en revisie maken');
  const posted=page.waitForResponse(r=>r.url().includes('/api/revision-deliveries')&&r.request().method()==='POST');
  await f.locator('#modalSave').click();expect((await posted).status()).toBe(201);
  await expect(f.locator('#modalBack')).not.toHaveClass(/show/);
  const archives=async()=>(await (await request.get('/api/revisions?projectId='+PROJECT)).json()).revisions;
  const before=await archives(),revision=before.find(r=>r.description==='Revisieproef 91002');
  expect(revision.hasPdf).toBe(true);
  const delivery=(await (await request.get('/api/revision-deliveries?projectId='+PROJECT+'&revisionId='+revision.id)).json()).deliveries[0];
  expect(revision.presentation.period).toEqual({start:'2026-11-30',end:'2026-12-01'});
  const target=new URL(delivery.url);
  expect(target.pathname).toBe('/revisie/');
  expect(target.searchParams.get('id')).toBe(delivery.id);
  target.searchParams.set('lang','nl');
  const reader=await page.context().newPage();
  try{
    const projection=reader.waitForResponse(r=>new URL(r.url()).pathname==='/api/revision-deliveries');
    await reader.goto(target.pathname+target.search);
    expect((await projection).status()).toBe(200);
    await expect(reader.locator('#meta')).toContainText(revision.revNo);
    await expect(reader.locator('#schedule .revision-period')).toHaveText('30 nov 2026 – 1 dec 2026');
    await expect(reader.locator('#schedule li strong')).toHaveCount(2);
    await expect(reader.locator('#schedule li strong')).toContainText(['Voorbereiding','Werkvoorbereiding']);
    await expect(reader.locator('#schedule li .reader-col-no')).toHaveText(['1','1.1']);
    await expect(reader.locator('#schedule .reader-print')).toBeVisible();
    await expect(reader.locator('#actions a')).toHaveCount(0);
  }finally{await reader.close();}
  const archivedPdf=await request.get('/api/revision-deliveries?id='+delivery.id+'&format=pdf');
  expect(archivedPdf.status()).toBe(200);expect(await archivedPdf.body()).toEqual(pdf);
  expect(revision.originalRecipients).toEqual(['local-admin@cws.test']);expect(revision.presentation.layout.zoom).toBeTruthy();
  await f.locator('.r02-menu>summary').filter({hasText:'Revisies'}).click();await f.locator('#revisionsBtn').click();
  await f.locator('tr[data-rev="'+revision.id+'"] [data-r02-rev-action="share"]').click();
  const dialog=f.getByRole('dialog',{name:''}).filter({hasText:'Verzendhistorie'});
  await dialog.locator('label').filter({hasText:'local-admin@cws.test'}).getByRole('checkbox').check();
  await dialog.getByRole('button',{name:'Delen',exact:true}).click();
  await expect.poll(async()=>{const r=await request.get('/api/revision-deliveries?projectId='+PROJECT+'&revisionId='+revision.id);return (await r.json()).deliveries?.length;}).toBe(2);
  expect((await archives()).map(r=>[r.id,r.revNo])).toEqual(before.map(r=>[r.id,r.revNo]));
});

test('projectcockpit opent documenten en revisies van hetzelfde project', async({page,request,baseURL})=>{
  await page.setViewportSize({width:1400,height:950});
  const documentName='Werktekening-MOB-001.pdf';
  const uploaded=await request.post('/api/files?'+new URLSearchParams({projectId:PROJECT,name:documentName,category:'planning'}),{
    headers:{'Content-Type':'application/pdf','X-CWS-Company':'internal',Origin:new URL(baseURL).origin},
    data:Buffer.from('%PDF-1.4\nprojectdocument\n%%EOF')
  });
  expect(uploaded.status(),await uploaded.text()).toBe(201);
  await page.goto('/index.html?app=projecten');
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','projecten');
  const project=page.frameLocator('#appFrame');
  const openCockpit=()=>project.locator('[data-cws-row-key="'+PROJECT+'"] [data-key="nr"] button.smallbtn').click();
  await openCockpit();
  await project.locator('#npDestinations').getByRole('button',{name:'Documenten',exact:true}).click();
  const modal=project.locator('.cws-modal');
  await expect(modal.locator('.cws-modal-title')).toContainText('Mobiele referentie');
  await expect(modal.getByRole('link',{name:documentName})).toHaveAttribute('href',/\/api\/files\?id=/);
  await modal.locator('.cws-modal-ftr button').click();
  await openCockpit();
  await project.locator('#npDestinations').getByRole('button',{name:'Revisies',exact:true}).click();
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','gantt');
  await expect(project.locator('#modalBack')).toHaveClass(/show/);
  expect(await project.locator('body').evaluate(()=>CWS_GanttFrameAPI.getUi().projectId)).toBe(PROJECT);
});

test('gedeelde revisie maakt een vector-PDF voor de gekozen periode en bewaart de originele bytes',async({page,request},testInfo)=>{
  await page.setViewportSize({width:1400,height:950});
  const f=await open(page,'gantt');
  await f.locator('#saveRevisionBtn').click();
  await f.locator('#revStart').fill('2026-11-30');
  await f.locator('#revEnd').fill('2026-12-01');
  await f.locator('#revDesc').fill('Automatische PDF');
  await f.locator('#revRecipients label').filter({hasText:'local-admin@cws.test'}).getByRole('checkbox').check();
  const archives=async()=>(await (await request.get('/api/revisions?projectId='+PROJECT)).json()).revisions;
  // A second planner saves after the dialog opened. The PDF must carry the
  // number assigned by the database, including when a rerender is required.
  for(let i=0;i<2;i++){
    const response=await request.post('/api/revision-save',{headers:{Origin:new URL(page.url()).origin,'X-CWS-Company':'internal'},
      data:{projectId:PROJECT,revision:{id:crypto.randomUUID(),description:'Parallel opgeslagen',snapshot:{rows:[]}}}});
    expect(response.ok(),await response.text()).toBe(true);
  }
  const posted=page.waitForResponse(r=>r.url().includes('/api/revision-deliveries')&&r.request().method()==='POST');
  const saves=[];
  page.on('response',response=>{if(new URL(response.url()).pathname==='/api/revision-save')saves.push(response.status());});
  await f.locator('#modalSave').click();
  expect((await posted).status()).toBe(201);
  expect(saves).toContain(409);expect(saves.at(-1)).toBe(200);
  const revision=(await archives()).find(r=>r.description==='Automatische PDF');
  expect(revision.hasPdf).toBe(true);
  const delivery=(await (await request.get('/api/revision-deliveries?projectId='+PROJECT+'&revisionId='+revision.id)).json()).deliveries[0];
  const url='/api/revision-deliveries?id='+delivery.id+'&format=pdf';
  const pdf=await request.get(url),bytes=await pdf.body();expect(pdf.ok()).toBe(true);
  expect(bytes.subarray(0,5).toString()).toBe('%PDF-');expect(bytes.length).toBeGreaterThan(3000);
  expect(bytes.toString('latin1')).toContain('/Subject ('+revision.revNo+')');
  expect(await (await request.get(url)).body()).toEqual(bytes);
  const projection=await request.get('/api/revision-deliveries?id='+delivery.id);
  expect(projection.ok()).toBe(true);
  const {snapshot}= (await projection.json()).revision;
  expect(snapshot.rows.map(row=>row.id)).toEqual(['PH','A']);
  expect(snapshot.rows[1]).toMatchObject({no:'1.1',level:1,parent:'PH',department:'Engineering',workdays:2,
    labels:{inside:'2 d',after:'Werkvoorbereiding'}});
  expect(snapshot.nonWorkingDates).toContain('2026-11-29');
  expect(snapshot.logo).toMatch(/^data:image\/png;base64,iVBORw0KGgo/);
  expect(snapshot.internalLogo).toBe(true);
  expect(snapshot.dependencies).toEqual([]);
  expect(JSON.stringify(snapshot)).not.toContain('Fabricage van staal');
  const file=await import('node:fs/promises');
  await file.writeFile(testInfo.outputPath('gedeelde-revisie.pdf'),bytes);
});

test('een eerder zonder PDF opgeslagen revisie opent later met dezelfde Gantt-afdrukgegevens',async({page,request,baseURL})=>{
  await page.setViewportSize({width:1400,height:950});
  const f=await open(page,'gantt');
  await f.locator('#saveRevisionBtn').click();
  await f.locator('#revStart').fill('2026-11-30');
  await f.locator('#revEnd').fill('2026-12-03');
  const saved=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/revision-save'&&r.request().method()==='POST');
  await f.locator('#modalSave').click();
  const response=await saved;
  expect(response.status(),await response.text()).toBe(200);
  const {revisionId}=await response.json();
  await expect(f.locator('#modalBack')).not.toHaveClass(/show/);
  const headers={'X-CWS-Company':'internal',Origin:new URL(baseURL).origin};
  const delivery=await request.post('/api/revision-deliveries',{headers,data:{projectId:PROJECT,revisionId,action:'share',
    requestId:crypto.randomUUID(),recipient:'local-admin@cws.test',sendEmail:false}});
  expect(delivery.status(),await delivery.text()).toBe(201);
  const id=(await delivery.json()).delivery.id;
  const {revision}=await (await request.get('/api/revision-deliveries?id='+id)).json();
  expect(revision.hasPdf).toBe(false);
  expect(revision.snapshot.rows.map(r=>r.no)).toEqual(['1','1.1','1.2']);
  expect(revision.snapshot.dependencies).toEqual([{from:'A',to:'B',type:'FS',lag:0}]);
  await page.goto('/revisie/?id='+id+'&lang=nl');
  await expect(page.locator('.reader-logo')).toBeVisible();
  await page.locator('.reader-print').click();
  const preview=page.frameLocator('#cwsPrintPreview');
  await expect(preview.locator('[data-print-cell="name"]')).toHaveCount(3);
  await expect(preview.locator('svg image')).toHaveAttribute('href',/^data:image\/png;base64,/);
  await expect(preview.locator('[data-print-cell="department"]')).toHaveText(['Engineering','Engineering','Productie']);
});

test('gericht delen houdt andere Gantt-taken buiten de persoonlijke link en de PDF',async({page,request,baseURL})=>{
  await page.setViewportSize({width:1400,height:950});
  const f=await open(page,'gantt');
  await f.locator('#tableRows tr[data-id="B"] .r02-row-select').check();
  await f.locator('#saveRevisionBtn').click();
  await f.locator('#revStart').fill('2026-11-30');
  await f.locator('#revEnd').fill('2026-12-03');
  await f.locator('#revSelectedOnly').check();
  await expect(f.locator('#revPdf')).toBeDisabled();
  await f.locator('#revRecipients label').filter({hasText:'local-admin@cws.test'}).getByRole('checkbox').check();
  const posted=page.waitForResponse(r=>r.url().includes('/api/revision-deliveries')&&r.request().method()==='POST',{timeout:10000});
  const saved=page.waitForResponse(r=>r.url().includes('/api/revision-save')&&r.request().method()==='POST',{timeout:10000});
  await f.locator('#modalSave').click();
  const save=await saved;
  expect(save.status(),await save.text()).toBe(200);
  const response=await posted;
  expect(response.status(),await response.text()).toBe(201);
  const {delivery}=await response.json();
  const url='/api/revision-deliveries?id='+delivery.id;
  const read=await (await request.get(url)).json();
  expect(read.revision.snapshot.rows.map(r=>r.name)).toEqual(['Fabricage van staal']);
  expect(JSON.stringify(read)).not.toContain('Werkvoorbereiding');
  expect(read.revision.snapshot.rows[0].parent).toBeUndefined();
  const pdf=await request.get(url+'&format=pdf');
  expect(pdf.ok()).toBe(true);
  const bytes=await pdf.body();
  expect(bytes.subarray(0,5).toString()).toBe('%PDF-');
  const {pdfLayout}=await import('../../../functions/api/_billing_pdf.js');
  const rendered=bytes.toString('latin1');
  expect(rendered.includes('<'+pdfLayout.text('Fabricage van staal',false)+'> Tj')).toBe(true);
  for(const name of ['Werkvoorbereiding','Voorbereiding']){
    expect(rendered.includes(pdfLayout.text(name,false))).toBe(false);
  }
  for(const path of [url,url+'&format=pdf']){
    const wrong=await request.get(path,{headers:{'X-CWS-Local-User-Email':'other@cws.test'}});
    expect(wrong.status()).toBe(404);
  }
  const body=save.request().postDataJSON(),revision=body.revision;
  expect(revision.snapshot.rows.map(row=>row.id)).toEqual(['PH','A','B']);
  expect(revision.presentation.selection).toEqual(['B']);
  expect(body.archivePdf).toBeUndefined();
  const headers={'X-CWS-Company':'internal',Origin:new URL(baseURL).origin};
  const post=patch=>request.post('/api/revision-save',{headers,data:{projectId:PROJECT,revision:{...revision,...patch}}});
  expect((await (await post({})).json()).replayed).toBe(true);
  expect((await post({id:crypto.randomUUID(),pdfFileId:'unrelated'})).status()).toBe(403);
  const snapshot={...revision.snapshot,printRows:[{id:'A',start:'2026-11-30',end:'2026-12-01'}]};
  expect((await post({id:crypto.randomUUID(),snapshot})).status()).toBe(400);
  const newSelection=patch=>post({id:crypto.randomUUID(),...patch});
  expect((await newSelection({snapshot:{...revision.snapshot,printRows:undefined}})).status()).toBe(400);
  const scope=revision.presentation;
  expect((await newSelection({presentation:{...scope,shareScope:'unknown'}})).status()).toBe(400);
  expect((await newSelection({presentation:{...scope,period:{start:'2026-11-30',end:'2026-12-01'}}})).status()).toBe(400);
  const supplied=await request.post('/api/revision-save',{headers:{...headers,'X-CWS-Revision-Pdf':'1'},data:{
    projectId:PROJECT,revision:{...revision,id:crypto.randomUUID()},archivePdf:{name:'unrelated.pdf',base64:bytes.toString('base64'),sequence:2}
  }});
  expect(supplied.status()).toBe(403);
  const revoke=await request.post('/api/revision-deliveries',{headers,data:{action:'revoke',id:delivery.id}});
  expect(revoke.ok(),await revoke.text()).toBe(true);
  expect((await request.get(url)).status()).toBe(404);
  expect((await request.get(url+'&format=pdf')).status()).toBe(404);
});
