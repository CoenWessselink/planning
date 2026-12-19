import { internalCompanyStorage } from '../helpers/internal-company.mjs';
import { test, expect } from "@playwright/test";
import { selectApp } from '../helpers/app-navigation.mjs';
import { readFile } from "node:fs/promises";
import { DEFAULT_STATE_JSON } from "../../../functions/api/_shared.js";

const ANCHOR="2026-11-30";
test.use({storageState:internalCompanyStorage,viewport:{width:1440,height:900}});
async function seed(request,baseURL){
  const headers={"X-CWS-Local-User-Email":"local-admin@cws.test",Origin:new URL(baseURL).origin};
  const old=await request.get("/api/state?payload=raw-state",{headers});const version=Number(old.headers()["x-cws-version"]||0),s=JSON.parse(DEFAULT_STATE_JSON);
  s.settings.tables.departments=["Productie","Montage"].map(name=>({id:name,name,active:true}));
  s.settings.tables.employees=[{id:"prod1",name:"Medewerker 1",dept:"Productie",active:true,ma:8,di:8,wo:8,do:8,vr:8,za:0,zo:0},{id:"prod2",name:"Medewerker 2",dept:"Productie",active:true,ma:8,di:8,wo:8,do:8,vr:8,za:0,zo:0},{id:"mont1",name:"Monteur",dept:"Montage",active:true,ma:10,di:10,wo:10,do:10,vr:10,za:0,zo:0}];
  s.settings.employeeWork={prod1:{overrides:{"2026-12-01":false}}};
  s.projects.order=["p1","p2"];s.projects.byId={p1:{id:"p1",nr:"CAP-001",name:"Nieuwe hal",status:"Ingepland",start:"30-11-2026",needHours:36},p2:{id:"p2",nr:"CAP-002",name:"Afgeronde hal",status:"Gereed",start:"01-12-2026",needHours:12}};
  s.projects.deptHours=[{projectId:"p1",deptId:"Productie",hours:16},{projectId:"p1",deptId:"Montage",hours:20},{projectId:"p2",deptId:"Productie",hours:12}];
  s.ganttV2.byProject={p1:{rows:[{id:"t1",name:"Productie staal",type:"task",department:"Productie",hoursMode:"manual",manualHours:16,hours:16},{id:"t2",name:"Montage staal",type:"task",department:"Montage",hoursMode:"manual",manualHours:20,hours:20}],sched:{t1:{start:"2026-11-30",end:"2026-12-01",explicitRange:true},t2:{start:"2026-12-01",end:"2026-12-01",explicitRange:true}},revisions:[]},p2:{rows:[{id:"t3",name:"Gereed werk",type:"task",department:"Productie",hoursMode:"manual",manualHours:12,hours:12}],sched:{t3:{start:"2026-12-01",end:"2026-12-01",explicitRange:true}},revisions:[]}};
  const saved=await request.put("/api/state",{headers:{...headers,"X-CWS-Destructive-Intent":"import","X-CWS-Destructive-Confirm":String(version)},data:{baseVersion:version,state:s}});expect(saved.ok(),await saved.text()).toBe(true);
}
async function open(page){
  await page.addInitScript(anchor=>{if(window.top!==window)return;try{sessionStorage.setItem("cws.capacity.r02",JSON.stringify({mode:"week",anchor,weeks:8,status:"Alle",dept:"",open:{p1:true},departmentsOpen:{},showHeatmap:true,showProjects:true,showSummaries:true,compact:true}));}catch(_){}},ANCHOR);
  await page.goto("/index.html?app=capaciteit",{waitUntil:"domcontentloaded"});await expect(page.locator("body")).toHaveAttribute("data-cws-ready","true");
  const f=page.frameLocator("#appFrame");await expect(f.locator("body")).toHaveAttribute("data-capacity-ready","true");return page.frames().find(frame=>frame.url().includes("laag5_capaciteit.html"));
}
async function cleanCapacity(page){return page.evaluate(()=>JSON.stringify(CWS.getState().capacity));}
async function saveComplete(page){await page.evaluate(()=>CWS.persistNow("capacity-e2e"));await expect.poll(()=>page.evaluate(()=>CWS.storageStatus.unsynced)).toBe(false);}
async function openStaffing(frame,department="Productie"){
  await frame.locator("#staffingBtn").click();
  const chooser=frame.locator(`[data-capacity-department="${department}"]`);if(await chooser.count())await chooser.click();
  await expect(frame.locator("#modalTitle")).toHaveText(`Personeelscapaciteit · ${department}`);
}

test.beforeEach(async({request,baseURL})=>seed(request,baseURL));

test("status en afdeling begrenzen projectbudget, benodigde uren, tijdlijn en WHY zonder personeelsuren als budget",async({page})=>{
  const errors=[];page.on("pageerror",e=>errors.push(String(e)));const f=await open(page);
  expect(await f.evaluate(()=>CWS_CapacityR02.getModel().plannedTotal)).toBe(36);
  await f.locator("#deptSel").selectOption("Productie");await f.locator("#statusSel").selectOption("Ingepland");
  await expect(f.locator("#plannedPill")).toHaveText("16 u");await expect(f.locator("#availablePill")).toHaveText("632 u");
  expect(await f.evaluate(()=>CWS_CapacityR02.getModel().availableTotal)).toBe(632);
  await expect(f.locator('[data-row-id="department:Productie"] [data-col="0"]')).toHaveText("16");await expect(f.locator('[data-row-id="department:Productie"] [data-summary-available]')).toHaveAttribute('data-summary-available','16');await expect(f.locator('[data-row-id="department:Productie"] [data-summary-remaining]')).toHaveAttribute('data-summary-remaining','0');
  await f.locator('[data-row-id="total"] [data-col="0"]').click({button:"right"});await f.locator("#contextMenu").getByRole("menuitem",{name:"Daguren wijzigen",exact:true}).click();await expect(f.locator("#modalTitle")).toHaveText("Daguren wijzigen");await expect(f.locator('[data-demand-hours]')).toHaveCount(2);await f.getByRole("button",{name:"Bronregels / WHY",exact:true}).click();await expect(f.locator("#whyTotal")).toHaveText("16 u");await expect(f.locator("#modalBody")).not.toContainText("Afgeronde hal");await expect(f.locator("#modalBody")).not.toContainText("Montage staal");
  expect(await f.locator("[data-why-hours]").evaluateAll(cells=>cells.reduce((s,c)=>s+Number(c.dataset.whyHours),0))).toBe(16);await f.locator("#modalOk").click();
  await page.evaluate(()=>CWS.setUi(ui=>{ui.globalDepartment="Montage";ui.globalDepartmentChangedAt="2026-12-01T10:00:00.000Z";}));await expect(f.locator("#deptSel")).toHaveValue("Montage");await expect(f.locator("#plannedPill")).toHaveText("20 u");
  await page.evaluate(()=>CWS.setUi(ui=>{ui.globalDepartment="";ui.globalDepartmentChangedAt="2026-12-01T10:00:01.000Z";}));await expect(f.locator("#deptSel")).toHaveValue("");await expect(f.locator("#plannedPill")).toHaveText("36 u");await expect(f.locator("#availablePill")).toHaveText("1.032 u");expect(await f.evaluate(()=>CWS_CapacityR02.getModel().availableTotal)).toBe(1032);expect(errors).toEqual([]);
});

test("personeelscapaciteit annuleren gevolgd door WHY sluiten schrijft nooit nul-overrides",async({page})=>{
  const f=await open(page);await saveComplete(page);const before=await cleanCapacity(page);
  for(const close of ["escape","backdrop","close","cancel"]){
    await openStaffing(f);await f.locator('[data-cap-hours="2026-12-01"]').fill("0");
    if(close==="escape")await f.locator("#modalBox").press("Escape");else if(close==="backdrop")await f.locator("#modalBack").click({position:{x:1,y:1}});else await f.locator(close==="cancel"?"#modalCancel":"#modalClose").click();
    await expect(f.locator("#modalBack")).toBeHidden();await f.locator('[data-row-id="total"] [data-col="0"]').click({button:"right"});await f.locator("#contextMenu").getByRole("menuitem",{name:"Bronregels / WHY",exact:true}).click();await expect(f.locator("#modalTitle")).toContainText("WHY");await f.locator("#modalOk").click();expect(await cleanCapacity(page)).toBe(before);
  }
});

test("bewust nul opslaan, herladen en leeg naar standaard herstellen behouden andere dagen",async({page})=>{
  const f=await open(page);await openStaffing(f);await f.locator('[data-cap-hours="2026-12-01"]').fill("0");await f.locator('[data-cap-note="2026-12-01"]').fill("Geen bezetting");await f.locator("#modalOk").click();
  await expect.poll(()=>page.evaluate(()=>CWS.getState().capacity.availabilityOverrides.Productie?.["2026-12-01"]?.hours)).toBe(0);await saveComplete(page);
  await page.reload();await expect(page.locator("body")).toHaveAttribute("data-cws-ready","true");const f2=page.frameLocator("#appFrame");await expect(f2.locator("body")).toHaveAttribute("data-capacity-ready","true");
  expect(await page.evaluate(()=>CWS.getState().capacity.availabilityOverrides.Productie["2026-12-01"].hours)).toBe(0);
  await openStaffing(f2);await f2.locator('[data-cap-hours="2026-12-01"]').fill("");await f2.locator("#modalOk").click();await saveComplete(page);
  expect(await page.evaluate(()=>Object.keys(CWS.getState().capacity.availabilityOverrides))).toEqual([]);
  await f2.locator("#deptSel").selectOption("Productie");await expect(f2.locator("#availablePill")).toHaveText("632 u");await expect.poll(()=>f2.locator('body').evaluate(()=>CWS_CapacityR02.getModel().availableTotal)).toBe(632);
});

test("dag, week en kalendermaand tellen dezelfde grensdatums eenmaal en volgen persoonlijke kalender",async({page})=>{
  const f=await open(page);await f.locator("#deptSel").selectOption("Productie");await f.locator('[data-cap-view="day"]').click();
  await expect(f.locator("#plannedPill")).toHaveText("16 u");await expect(f.locator("#availablePill")).toHaveText("152 u");expect(await f.evaluate(()=>CWS_CapacityR02.getModel().availableTotal)).toBe(152);
  await expect(f.locator('[data-row-id="department:Productie"] [data-col="1"]')).toHaveText("8");await expect(f.locator('[data-row-id="department:Productie"] [data-col="5"]')).toHaveText("");await expect(f.locator('[data-row-id="department:Productie"] [data-col="5"]')).toHaveAttribute('data-value','0');await expect(f.locator('[data-row-id="department:Productie"] [data-col="5"]')).toHaveAttribute('data-nonworking','true');
  await openStaffing(f);await expect(f.locator('[data-cap-hours="2026-12-01"]')).toHaveAttribute('placeholder','8');await expect(f.locator('[data-cap-hours="2026-12-05"]')).toHaveAttribute('placeholder','0');await f.locator('#modalCancel').click();
  await f.locator('[data-cap-view="month"]').click();await expect(f.locator('[data-row-id="total"] [data-col="0"]')).toHaveText("8");await expect(f.locator('[data-row-id="total"] [data-col="1"]')).toHaveText("8");
  expect(await f.evaluate(()=>CWS_CapacityR02.getModel().columns.map(c=>[c.start,c.end]).slice(0,2))).toEqual([["2026-11-01","2026-11-30"],["2026-12-01","2026-12-31"]]);
  await f.locator('[data-cap-view="week"]').click();await f.locator('#periodPreset').selectOption('6');await f.locator("#afterTodayBtn").click();await expect(f.locator('#periodPreset')).toHaveValue('26');expect(await f.evaluate(()=>CWS_CapacityR02.getModel().columns.length)).toBe(26);
});

test("matrix behoudt kop en rijlabels en voldoende hoogte op 1280 bij 720",async({page},testInfo)=>{
  await page.setViewportSize({width:1280,height:720});const f=await open(page);await f.locator('#periodPreset').selectOption('26');
  const before=await f.evaluate(()=>({height:document.getElementById("matrixWrap").clientHeight,headerY:document.querySelector("#headRow th").getBoundingClientRect().top,labelX:document.querySelector("#bodyRows .sticky").getBoundingClientRect().left}));
  await testInfo.attach('capacity-1280-geometry',{body:JSON.stringify(before),contentType:'application/json'});
  expect(before.height).toBeGreaterThan(300);
  await page.screenshot({path:testInfo.outputPath("capacity-r02-1280.png")});
  await f.locator("#matrixWrap").evaluate(el=>{el.scrollLeft=400;el.scrollTop=150;});const after=await f.evaluate(()=>({x:document.querySelector("#bodyRows .sticky").getBoundingClientRect().left,y:document.querySelector("#headRow th").getBoundingClientRect().top,left:document.getElementById("matrixWrap").scrollLeft}));expect(after.left).toBeGreaterThan(300);expect(Math.abs(after.x-before.labelX)).toBeLessThan(1);expect(Math.abs(after.y-before.headerY)).toBeLessThan(1);
});

test("CSV volgt gerenderde scope en actuele afdruk behoudt dezelfde cijfers en logo",async({page})=>{
  const f=await open(page);await f.locator("#deptSel").selectOption("Productie");await f.locator("#statusSel").selectOption("Ingepland");const pending=page.waitForEvent("download");await f.locator("#exportBtn").click();const download=await pending,text=await readFile(await download.path(),"utf8");expect(text).toContain("Totaal projecten");expect(text).toContain('Beschikbaar (projectbudget),Benodigd (hele planning),Verschil');expect(text).not.toContain("Afgeronde hal");expect(text).not.toContain("Montage staal");expect(download.suggestedFilename()).toContain("Ingepland_Productie");
  const html=await f.evaluate(()=>CWS_CapacityR02.currentPrintHtml());expect(html).toContain('tasche-logo.png');expect(html).toContain('<td class="metric">16</td><td class="metric">16</td><td class="metric">0</td>');expect(html).toContain('>632</td>');expect(html).toContain('<td>Projectstatus</td><td>Ingepland</td>');expect(html).not.toContain("D1");
  const legacy=await f.evaluate(()=>{const m=CWS_CapacityPrintTascheA3.buildPrintModel({selectedDept:"Productie",today:"2026-12-01"});return{start:m.period.startDate,end:m.period.endDate,weeks:m.period.weeks.length,available:m.grandTotals.availableTotal,planned:m.grandTotals.plannedTotal,departments:m.selectedDepartments.map(d=>d.name)};});
  expect(legacy).toEqual({start:"2026-11-09",end:"2027-05-30",weeks:29,available:28,planned:28,departments:["Productie"]});
  await f.locator("#printBtn").click();await expect(f.locator("#cwsPrintDialog")).toBeVisible();await expect(f.locator("#cwsPrint-range")).toHaveValue("current");await expect(f.locator("#cwsPrint-range")).toContainText("29 weken");await expect(f.locator("#cwsPrintStatus")).toHaveText("Capaciteit 632 u · Benodigd 16 u · Verschil 616 u");await expect(f.frameLocator("#cwsPrintPreview").locator("body")).toContainText("CAPACITEIT PER AFDELING");
  await expect(f.locator("#cwsPrintPreview")).toHaveAttribute("data-preview-fit","paper");
  for(const paper of ["A3","A4"]){
    await f.locator("#cwsPrint-paper").selectOption(paper);
    const preview=f.frameLocator("#cwsPrintPreview");await expect(preview.locator(".meta")).toContainText(`${paper} liggend`);await expect(preview.locator(".top")).toBeVisible();
    const edges=await preview.locator(".top").evaluate(el=>({contentRight:Math.max(...[...el.querySelectorAll("*")].map(node=>node.getBoundingClientRect().right)),pageRight:el.closest(".page").getBoundingClientRect().right}));
    expect(edges.contentRight).toBeLessThanOrEqual(edges.pageRight+1);
    const fitted=await f.locator("#cwsPrintPreview").evaluate(el=>({width:el.getBoundingClientRect().width,available:el.parentElement.clientWidth}));expect(fitted.width).toBeLessThanOrEqual(fitted.available+1);
  }
});

test("modulewissel bewaart filters en scroll, en Open Gantt schrijft alleen navigatiecontext",async({page})=>{
  const errors=[],writes=[];page.on("pageerror",e=>errors.push(String(e)));page.on("request",r=>{if(r.method()==="PUT"&&new URL(r.url()).pathname==="/api/state")writes.push(r.url());});
  const f=await open(page);await f.locator("#deptSel").selectOption("Productie");await f.locator("#statusSel").selectOption("Ingepland");await f.locator('#periodPreset').selectOption('26');await f.locator("#matrixWrap").evaluate(el=>{el.scrollLeft=400;});
  await selectApp(page, 'projecten');await expect(page.locator("#appFrame")).toHaveAttribute("data-loaded-app","projecten");
  let projectFrame=page.frameLocator("#appFrame");await projectFrame.locator("#search").fill("Nieuwe");await projectFrame.locator("#tabs .tab").filter({hasText:/^Ingepland$/}).click();
  const before=await page.evaluate(()=>JSON.stringify(CWS.getState()));await page.evaluate(()=>{CWS_DefaultEmptyProjectFilter.enhanceFrame();CWS_DefaultEmptyProjectFilter.enhanceFrame();});expect(await page.evaluate(()=>JSON.stringify(CWS.getState()))).toBe(before);
  await expect(projectFrame.locator("#search")).toHaveValue("Nieuwe");await expect(projectFrame.locator("#tabs .tab.active")).toHaveText("Ingepland");
  await selectApp(page, 'capaciteit');await expect(page.locator("#appFrame")).toHaveAttribute("data-loaded-app","capaciteit");
  const cap=page.frameLocator("#appFrame");await expect(cap.locator("#deptSel")).toHaveValue("Productie");await expect(cap.locator("#statusSel")).toHaveValue("Ingepland");await expect(cap.locator('#periodPreset')).toHaveValue('26');await expect.poll(()=>cap.locator("#matrixWrap").evaluate(el=>el.scrollLeft)).toBeGreaterThan(300);
  await cap.locator('[data-row-id="project:p1"] .sticky').click({button:"right"});await cap.locator("#contextMenu button").filter({hasText:"Open Gantt"}).click();
  await expect(page.locator("#appFrame")).toHaveAttribute("data-loaded-app","gantt");await expect(page.frameLocator("#appFrame").locator("#projectSel")).toHaveValue("p1");
  await selectApp(page, 'projecten');await expect(page.locator("#appFrame")).toHaveAttribute("data-loaded-app","projecten");projectFrame=page.frameLocator("#appFrame");await expect(projectFrame.locator("#search")).toHaveValue("Nieuwe");await expect(projectFrame.locator("#tabs .tab.active")).toHaveText("Ingepland");
  expect(writes).toEqual([]);expect(errors).toEqual([]);
});

test("pure rekenbasis bewaart de handmatige inzet tot het heropenen van een sluitingsdag; verplaatste bron telt één keer",async({page})=>{
  const f=await open(page);const result=await f.evaluate(()=>{
    const s=structuredClone(CWS.getState()),m=CWS_CapacityModel;s.settings.calendar={workweek:{1:true,2:true,3:true,4:true,5:true,6:false,7:false},overrides:{"2026-12-01":true}};s.settings.employeeWork.prod1.overrides["2026-12-01"]=true;const closed=m.available(s,"Productie","2026-12-01");s.capacity.availabilityOverrides={Productie:{"2026-12-01":{hours:12}}};const override=m.available(s,"Productie","2026-12-01");s.settings.calendar.overrides["2026-12-01"]=false;const reopened=m.available(s,"Productie","2026-12-01");
    const modern=structuredClone(CWS.getState()),employee=modern.settings.tables.employees.find(e=>e.id==="prod1");employee.overrides={"2026-12-01":false};const modernDate=m.available(modern,"Productie","2026-12-01");employee.workweek={3:false};modern.settings.employeeWork.prod1.weekPattern={wed:true};const modernWeek=m.available(modern,"Productie","2026-12-02");
    const movedState=structuredClone(CWS.getState());movedState.gantt={hoursByDay:{},sourcesByDay:{}};
    movedState.planningAssignments=[{id:"moved1",sourceAssignmentId:"gantt_2026-11-30_Productie_p1_t1",sourceDate:"2026-11-30",sourceDepartmentId:"Productie",sourceProjectId:"p1",sourceTaskId:"t1",sourceHours:8,projectId:"p1",ganttTaskId:"t1",departmentId:"Productie",date:"2026-12-02",hours:8,hoursSource:"gantt-override"}];
    const duplicated=structuredClone(CWS.getState());duplicated.ganttV2={byProject:{}};duplicated.gantt={sourcesByDay:{"2026-12-01":{Productie:[{projectId:"p1",taskId:"t1",resourceId:"prod1",hours:8},{projectId:"p1",taskId:"t1",resourceId:"prod2",hours:8}]}},hoursByDay:{"2026-12-01":{Productie:8}}};const deduped=m.sourceRows(duplicated).reduce((n,r)=>n+r.hours,0);
    const before=JSON.stringify(movedState),facts=m.sourceRows(movedState);return{closed,override,reopened,modernDate,modernWeek,deduped,total:facts.reduce((sum,r)=>sum+r.hours,0),old:facts.filter(r=>r.date==="2026-11-30").reduce((sum,r)=>sum+r.hours,0),moved:facts.filter(r=>r.date==="2026-12-02").reduce((sum,r)=>sum+r.hours,0),unchanged:JSON.stringify(movedState)===before};
  });expect(result).toEqual({closed:0,override:0,reopened:12,modernDate:16,modernWeek:8,deduped:8,total:48,old:0,moved:8,unchanged:true});
});
