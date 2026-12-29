import { test, expect } from "@playwright/test";

import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { DEFAULT_STATE_JSON } from "../../../functions/api/_shared.js";
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage});

const PROJECT="gantt-r02-project";
const working=iso=>![0,6].includes(new Date(iso+"T00:00:00Z").getUTCDay());
const task=(id,duration,predecessor="")=>({id,name:id,type:"task",duration,predecessor});
async function engine(){
  const context=vm.createContext({});
  vm.runInContext(await readFile(new URL("../../../js/core/gantt-r02-engine.js",import.meta.url),"utf8"),context);
  return context.CWS_GanttR02;
}

test("R02 kalender rekent inclusieve werkdagen en echte ondertekende verschuiving",async()=>{
  const e=await engine();
  expect([...e.dates("2026-12-01","2026-12-01",working)]).toEqual(["2026-12-01"]);
  expect([...e.dates("2026-12-04","2026-12-08",working)]).toEqual(["2026-12-04","2026-12-07","2026-12-08"]);
  expect([...e.dates("2026-12-08","2026-12-04",working)]).toEqual([]);
  expect(e.shift("2026-12-04",2,working)).toBe("2026-12-08");
  expect(e.shift("2026-12-07",-2,working)).toBe("2026-12-03");
  const withExceptions=iso=>iso==="2026-12-05"||iso!=="2026-12-07"&&working(iso);
  expect(e.shift("2026-12-04",2,withExceptions)).toBe("2026-12-08");
});

test("R02 herberekening bewaart FS SS FF SF en werkdaglag en weigert cycli zonder inputmutatie",async()=>{
  const e=await engine();
  const model={rows:[task("A",2),task("FS",2,"AFS+1"),task("SS",2,"ASS+1"),task("FF",2,"AFF+2"),task("SF",2,"ASF-1")],sched:{A:{start:"2026-12-01",end:"2026-12-02",workdays:2}}};
  for(const id of ["FS","SS","FF","SF"])model.sched[id]={start:"2026-11-23",end:"2026-11-24",workdays:2};
  const before=JSON.stringify(model),result=e.recalculate(model,working);
  expect(result.ok).toBe(true);expect(JSON.stringify(model)).toBe(before);
  expect(result.model.sched.FS.start).toBe("2026-12-04");
  expect(result.model.sched.SS.start).toBe("2026-12-02");
  expect(result.model.sched.FF.start).toBe("2026-12-03");
  expect(result.model.sched.SF.start).toBe("2026-11-27");
  expect(e.encode(e.parse("AFS+1;BSS-2;CFF;DSF+3"))).toBe("AFS+1;BSS-2;CFF;DSF+3");
  model.rows[0].predecessor="FSFS";
  expect(e.recalculate(model,working).ok).toBe(false);
  expect(e.criticalPath(model,working).errors.join(" ")).toContain("Circulaire");
});

test("R02 kritisch pad berekent speling op een parallelle tak en mijlpaal",async()=>{
  const e=await engine();
  const model={rows:[task("A",1),task("B",3,"AFS"),task("C",1,"AFS"),{...task("D",0,"BFS"),milestone:true}],sched:{A:{start:"2026-12-01",end:"2026-12-01",workdays:1},B:{start:"2026-12-02",end:"2026-12-04",workdays:3},C:{start:"2026-12-02",end:"2026-12-02",workdays:1},D:{start:"2026-12-07",end:"2026-12-07",workdays:0}}};
  const result=e.criticalPath(model,working);
  expect(result.ok).toBe(true);expect([...result.ids].sort()).toEqual(["A","B","D"]);
  expect(result.tasks.find(r=>r.id==="C").totalFloat).toBe(3);
});

test("R02 legacy-ID normalisatie leest kopieën zonder live data of revisies te muteren",async()=>{
  const original={rows:[{id:12,type:"task"},{id:13,parent:12,predecessor:"12SS+2"}],sched:{12:{start:"2026-12-01",end:"2026-12-01"}},revisions:[{id:"R",snapshot:{rows:[{id:12}],sched:{12:{start:"2026-12-01"}}}}]};
  const before=JSON.stringify(original);let writes=0;
  const fakeWindow={CWS:{gantt:{getProjectGantt:()=>structuredClone(original)},getState:()=>({ganttV2:{byProject:{P:original}}}),setState:()=>writes++}};
  vm.runInContext(await readFile(new URL("../../../js/core/gantt_interaction_hydration_guard.js",import.meta.url),"utf8"),vm.createContext({window:fakeWindow,document:{addEventListener(){}}}));
  const copy=fakeWindow.CWS.gantt.getProjectGantt("P");
  expect(copy.rows[0].id).toBe("12");expect(copy.rows[1].parent).toBe("12");expect(copy.rows[1].predecessor).toBe("12SS+2");
  expect(copy.revisions[0].snapshot.rows[0].id).toBe(12);
  expect(JSON.stringify(original)).toBe(before);expect(writes).toBe(0);
});

function fixture(){
  const state=JSON.parse(DEFAULT_STATE_JSON);
  state.settings.tables.departments=[{id:"Engineering",name:"Engineering",code:"ENG",active:true}];
  state.departments={order:["Engineering"],byId:{Engineering:{...state.settings.tables.departments[0]}}};
  state.settings.calendar={workweek:{1:true,2:true,3:true,4:true,5:true,6:false,7:false},overrides:{}};
  state.projects.order=[PROJECT];state.projects.byId={[PROJECT]:{id:PROJECT,nr:"R02-001",name:"Referentieplanning",status:"Ingepland",start:"01-12-2026",needHours:80,deptHours:{Engineering:80}}};
  state.projects.deptHours=[{projectId:PROJECT,deptId:"Engineering",hours:80}];
  const rows=[{id:"PH",name:"Engineering",type:"summary",level:0,department:"Engineering"},{...task("A",2),name:"Voorbereiding",level:1,parent:"PH",department:"Engineering",baselineStart:"2026-12-01",baselineEnd:"2026-12-02",colorKey:"c1"},{...task("B",2,"AFS"),name:"Uitwerking",level:1,parent:"PH",department:"Engineering",colorKey:"c3"},{...task("C",1),name:"Parallel werk",level:1,parent:"PH",department:"Engineering",colorKey:"c2"},{...task("M",0,"BFS"),name:"Ontwerp gereed",level:1,parent:"PH",department:"Engineering",milestone:true,colorKey:"c5"},{id:"PH2",name:"Realisatie",type:"summary",level:0,department:"Engineering"},{...task("E",1),name:"Overdracht",level:1,parent:"PH2",department:"Engineering",colorKey:"c1"}];
  const sched={A:{start:"2026-12-01",end:"2026-12-02",workdays:2,explicitRange:true},B:{start:"2026-12-03",end:"2026-12-04",workdays:2,explicitRange:true},C:{start:"2026-12-01",end:"2026-12-01",workdays:1,explicitRange:true},M:{start:"2026-12-07",end:"2026-12-07",workdays:0,explicitRange:true},E:{start:"2026-12-04",end:"2026-12-04",workdays:1,explicitRange:true}};
  const revision={id:"REV-R02",revNo:"R02",revisionDate:"2026-11-30",status:"Definitief",snapshot:{rows:structuredClone(rows),sched:structuredClone(sched)}};
  state.ganttV2.byProject={[PROJECT]:{rows,sched,revisions:[revision]}};
  return state;
}
async function seed(request,baseURL,state=fixture()){
  const headers={"X-CWS-Local-User-Email":"local-admin@cws.test",Origin:new URL(baseURL).origin};
  const existing=await request.get("/api/state?payload=raw-state",{headers});expect(existing.ok(),await existing.text()).toBe(true);
  const baseVersion=Number(existing.headers()["x-cws-version"]||0);
  const saved=await request.put("/api/state",{headers:{...headers,"X-CWS-Destructive-Intent":"import","X-CWS-Destructive-Confirm":String(baseVersion)},data:{baseVersion,state}});expect(saved.ok()).toBe(true);
}
async function open(page){
  await page.goto("/index.html?app=gantt",{waitUntil:"domcontentloaded"});
  return readyGantt(page);
}
async function readyGantt(page){
  await expect(page.locator("body")).toHaveAttribute("data-cws-ready","true");
  const host=page.locator("#appFrame");
  await expect(host).toHaveAttribute("data-loaded-app","gantt");
  await expect(host.contentFrame().locator("#tableRows tr[data-id]")).toHaveCount(7);
  const frame=await (await host.elementHandle()).contentFrame();
  expect(frame?.url()).toContain("laag4_gantt.html");
  return frame;
}
async function menu(frame,label){await frame.locator(".r02-menu>summary").filter({hasText:label}).click();}
async function model(frame){return frame.evaluate(()=>window.CWS_GanttFrameAPI.getModel());}
async function confirmDates(frame){
  const review=frame.locator('#r17-dialog[data-mode="review"]');
  await expect(review).toBeVisible();
  await review.locator('[data-apply="full"]').click();
  await expect(review).toBeHidden();
}

test.describe("R02 Gantt scherm en opslag",()=>{
  test.use({viewport:{width:1440,height:1000}});
  test.beforeEach(async({request,baseURL})=>seed(request,baseURL));

  test("R02 compacte weergave, dag/week/maand, baseline, mijlpaal en fase-collapse",async({page},testInfo)=>{
    const errors=[];page.on("pageerror",error=>errors.push(error.message));
    const f=await open(page);
    expect(await f.locator("#ganttHead th").evaluateAll(nodes=>nodes.map(n=>n.dataset.col))).toEqual(["actions","rowno","name","start","end","hours"]);
    await expect(f.locator("#timeline .tl-row")).toHaveCount(3);
    await expect(f.locator('.bar[data-id="M"] .milestone-diamond')).toHaveCount(1);
    await expect(f.locator(".baseline")).toHaveCount(0);
    await f.locator("#baselineBtn").click();await expect(f.locator(".baseline")).toHaveCount(1);
    await f.locator("#baselineBtn").click();await expect(f.locator(".baseline")).toHaveCount(0);
    await f.locator('[data-zoom="month"]').click();await expect(f.locator("#timeline .tl-row")).toHaveCount(2);await expect(f.locator("#timeline .day")).toHaveCount(0);
    await f.locator('[data-zoom="day"]').click();await expect(f.locator("#timeline .day").first()).toHaveAttribute('data-iso','2026-11-17');await expect(f.locator("#timeline .day").first()).toHaveAttribute('title',/17 november 2026/);
    await f.locator('[data-zoom="week"]').click();
    await f.locator('[data-collapse="PH"]').click();await expect(f.locator("#tableRows tr[data-id]")).toHaveCount(3);await expect(f.locator("#lanes .lane[data-id]")).toHaveCount(3);
    expect((await model(f)).rows).toHaveLength(7);
    await f.locator('[data-collapse="PH"]').click();await expect(f.locator("#tableRows tr[data-id]")).toHaveCount(7);
    await testInfo.attach("Gantt-R02-desktop",{body:await page.screenshot(),contentType:"image/png"});
    const geometry=await f.evaluate(()=>{const row=document.querySelector("#tableRows tr[data-id]"),lane=document.querySelector("#lanes .lane[data-id]"),board=document.querySelector("#boardWrap");return {tableLeft:document.querySelector("#ganttTable").getBoundingClientRect().left,tablePaneLeft:document.querySelector(".table-pane").getBoundingClientRect().left,row:row.getBoundingClientRect().height,drift:Math.abs(row.getBoundingClientRect().top-lane.getBoundingClientRect().top),bottom:board.getBoundingClientRect().bottom,viewport:innerHeight};});
    expect(Math.abs(geometry.tableLeft-geometry.tablePaneLeft)).toBeLessThan(1);expect(geometry.row).toBe(34);expect(geometry.drift).toBeLessThan(1);expect(geometry.bottom).toBeLessThan(geometry.viewport);expect(errors).toEqual([]);
  });

  test("R02 voorgangers behouden type/lag en herberekenen via werkdagen",async({page})=>{
    const f=await open(page);
    await f.locator('#tableRows tr[data-id="B"] input.taskname').dblclick();
    await expect(f.locator("#modalBack")).toHaveClass(/show/);
    const predecessor=f.locator('[data-pred-for="mPredSel"] tr[data-pred-id="A"]');
    await predecessor.locator("select").selectOption("SS");await predecessor.locator('input[type="number"]').fill("3");
    await f.locator("#modalSave").click();
    await expect.poll(async()=>(await model(f)).rows.find(r=>r.id==="B").predecessor).toBe("ASS+3");
    await menu(f,"Planning");await f.locator("#recalcBtn").click();
    await expect.poll(async()=>(await model(f)).sched.B.start).toBe("2026-12-04");
    expect((await model(f)).sched.B.end).toBe("2026-12-07");
    await f.locator("#depsBtn").click();
    await expect(f.locator('#depSvg .dep-line[data-from="A"][data-to="B"]')).toHaveAttribute("data-relation","SS");
  });

  test("Vroeger plannen via tabel, dialoog en selectie waarschuwt en bewaart de datum en koppeling",async({page})=>{
    const f=await open(page);
    const row=f.locator('#tableRows tr[data-id="B"]');
    const verifyEarly=async (day)=>{
      await confirmDates(f);
      await expect(f.locator("#toast.show")).toContainText(`Uitwerking’ start op ${day}-12-2026. Volgens de voorganger is de vroegste start 03-12-2026.`);
      const current=await model(f);
      expect(current.sched.B.start).toBe(`2026-12-${day}`);
      expect(current.rows.find(r=>r.id==="B").predecessor).toBe("AFS");
      expect(current.sched.A.end).toBe("2026-12-02");
    };
    const start=row.locator('input[data-k="start"]');
    await start.fill("02-12-2026");
    await start.press("Tab");
    await verifyEarly("02");
    await row.locator("input.taskname").dblclick();
    await f.locator("#mStart").fill("2026-12-01");
    await f.locator("#modalSave").click();
    await verifyEarly("01");
    if(!await row.locator(".r02-row-select").isChecked())await row.locator(".r02-row-select").click();
    page.once("dialog",dialog=>dialog.accept("1"));
    await f.locator("#bulkShiftBtn").click();
    await verifyEarly("02");
    expect(await page.evaluate(()=>CWS.persistNow("linked-date-proof"))).toBe(true);
    const reopened=await open(page);
    const current=await model(reopened);
    expect(current.sched.B.start).toBe("2026-12-02");
    expect(current.rows.find(r=>r.id==="B").predecessor).toBe("AFS");
    expect(current.revisions[0].snapshot.sched.B.start).toBe("2026-12-03");
  });

  test("R02 bulk verschuiven gaat over weekend en behoudt duur",async({page})=>{
    const f=await open(page);
    await f.locator('#tableRows tr[data-id="E"] .r02-row-select').click();
    await expect(f.locator("#bulkCount")).toHaveText("1 geselecteerd");
    page.once("dialog",dialog=>dialog.accept("2"));await f.locator("#bulkShiftBtn").click();
    await confirmDates(f);
    await expect.poll(async()=>(await model(f)).sched.E.start).toBe("2026-12-08");
    expect((await model(f)).sched.E.end).toBe("2026-12-08");
    expect((await model(f)).sched.E.workdays).toBe(1);
  });

  test("R02 slepen volgt kalenderafstand en resize behoudt werkdagen",async({page})=>{
    const f=await open(page);
    const dayWidth=await f.evaluate(()=>parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--dayW")));
    const task=await f.locator('.bar[data-id="E"]').boundingBox();
    const x=task.x+task.width/2,y=task.y+task.height/2;
    await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+dayWidth*3,y,{steps:5});await page.mouse.up();
    await confirmDates(f);
    await expect.poll(async()=>(await model(f)).sched.E.start).toBe("2026-12-07");
    expect((await model(f)).sched.E.workdays).toBe(1);
    const handle=await f.locator('.bar[data-id="A"] .handle.right').boundingBox();
    await page.mouse.move(handle.x+handle.width/2,handle.y+handle.height/2);await page.mouse.down();await page.mouse.move(handle.x+handle.width/2+dayWidth*2,handle.y+handle.height/2,{steps:5});await page.mouse.up();
    await confirmDates(f);
    await expect.poll(async()=>(await model(f)).sched.A.end).toBe("2026-12-04");expect((await model(f)).sched.A.workdays).toBe(4);
  });

  test("R02 revisie beschermt knop, contextmenu, editor en toetsenbord",async({page})=>{
    const f=await open(page);const before=await model(f);
    await f.evaluate(()=>window.CWS_GanttFrameAPI.setRevisionId("REV-R02"));
    await expect(f.locator("#addTaskBtn")).toBeDisabled();
    await f.locator('#tableRows tr[data-id="B"] .r02-row-menu').click();
    await expect(f.locator('[data-ctx-action="delete"]')).toBeDisabled();
    await f.locator('[data-ctx-action="open"]').click();
    for(const id of ["mName","mStart","mEnd","mDur","mPredSel","mHoursMode","mLock"])await expect(f.locator("#"+id)).toBeDisabled();
    await f.locator("#modalSave").click();await f.locator("#boardWrap").click({position:{x:650,y:290}});await page.keyboard.press("Control+z");
    await expect(f.locator(".r02-menu>summary").filter({hasText:"Taken & fasen"})).toBeHidden();await expect(f.locator("#generateBtn")).toBeDisabled();await expect(f.locator("#templateSel")).toBeDisabled();
    expect(await model(f)).toEqual(before);
    await f.locator("#liveBtn").click();await expect(f.locator("#addTaskBtn")).toBeEnabled();
  });

  test("R02 afdelingsplanner ziet Gantt alleen-lezen en context blijft bij terugkeer",async({page})=>{
    const f=await open(page);
    await f.locator('[data-zoom="month"]').click();await f.locator('[data-collapse="PH"]').click();
    await page.reload({waitUntil:"domcontentloaded"});
    const again=page.frameLocator("#appFrame");await expect(again.locator("#tableRows tr[data-id]")).toHaveCount(3);await expect(again.locator('[data-zoom="month"]')).toHaveClass(/active/);
    const current=page.frames().find(frame=>frame.url().includes("laag4_gantt.html"));
    await current.evaluate(()=>{const original=CWS.getCurrentUser;CWS.getCurrentUser=()=>({...original(),role:"afdelingsplanner"});window.CWS_GanttFrameAPI.render();});
    await expect(current.locator("#addTaskBtn")).toBeDisabled();await expect(current.locator(".r02-menu>summary").filter({hasText:"Taken & fasen"})).toBeHidden();await expect(current.locator("#generateBtn")).toBeDisabled();
  });

  test("exacte kalenderuitlijning, minimale planmarges, identieke onderschaal en één lege slotrij",async({page},testInfo)=>{
    const f=await open(page);
    for(const mode of ["day","week","month"]){
      await f.locator(`[data-zoom="${mode}"]`).click();
      const geometry=await f.evaluate(()=>{
        const top=document.querySelector('#timeline'),bottom=document.querySelector('#timelineBottom'),lanes=document.querySelector('#lanes'),grid=document.querySelector('.gantt-grid');
        const start=top.dataset.rangeStart,w=Number(top.dataset.dayWidth),day=iso=>(Date.parse(iso+'T00:00:00Z')-Date.parse(start+'T00:00:00Z'))/86400000;
        return {start,end:top.dataset.rangeEnd,identical:top.innerHTML===bottom.innerHTML,gridCount:document.querySelectorAll('.gantt-grid').length,emptyRows:document.querySelectorAll('#tableRows tr.gantt-empty-row').length,emptyLanes:document.querySelectorAll('#lanes .lane.gantt-empty-row').length,bottomY:bottom.getBoundingClientRect().top,lanesBottom:lanes.getBoundingClientRect().bottom,
          alignment:Array.from(document.querySelectorAll('.bar.bar-continuous-task')).map(bar=>({left:bar.getBoundingClientRect().left-grid.getBoundingClientRect().left,expectedLeft:day(bar.dataset.start)*w,right:bar.getBoundingClientRect().right-grid.getBoundingClientRect().left,expectedRight:(day(bar.dataset.end)+1)*w})),
          lines:Array.from(grid.querySelectorAll('.day-grid-line')).map(line=>({actual:line.getBoundingClientRect().left-grid.getBoundingClientRect().left,expected:day(line.dataset.iso)*w})),weekWidth:parseFloat(getComputedStyle(grid.querySelector('.week-grid-line')).width),dayWidth:parseFloat(getComputedStyle(grid.querySelector('.day-grid-line:not(.week-grid-line)')).width)};
      });
      expect(geometry.start).toBe('2026-11-17');expect(geometry.end).toBe({day:'2026-12-21',week:'2027-03-08',month:'2027-11-16'}[mode]);expect(geometry.identical).toBe(true);expect(geometry.gridCount).toBe(1);expect(geometry.emptyRows).toBe(1);expect(geometry.emptyLanes).toBe(1);expect(Math.abs(geometry.bottomY-geometry.lanesBottom)).toBeLessThan(1);
      for(const row of geometry.alignment){expect(Math.abs(row.left-row.expectedLeft)).toBeLessThan(1);expect(Math.abs(row.right-row.expectedRight)).toBeLessThan(1);}
      for(const line of geometry.lines)expect(Math.abs(line.actual-line.expected)).toBeLessThan(1);
      expect(geometry.weekWidth).toBeGreaterThan(geometry.dayWidth);
    }
    await f.locator('[data-zoom="week"]').click();await f.locator('#r02Next').click();await expect(f.locator('#timeline')).toHaveAttribute('data-range-start','2026-11-17');
    await f.locator('#depsBtn').click();const before=await f.locator('#depSvg .dep-line[data-to="B"]').getAttribute('d'),bar=await f.locator('.bar[data-id="B"]').boundingBox(),w=await f.locator('#timeline').getAttribute('data-day-width');
    await page.mouse.move(bar.x+bar.width/2,bar.y+bar.height/2);await page.mouse.down();await page.mouse.move(bar.x+bar.width/2+Number(w)*4,bar.y+bar.height/2,{steps:8});
    await expect.poll(()=>f.locator('#depSvg .dep-line[data-to="B"]').getAttribute('d')).not.toBe(before);expect((await model(f)).sched.B.start).toBe('2026-12-03');await page.mouse.up();
    await confirmDates(f);
    await expect.poll(async()=>(await model(f)).sched.B.start).toBe('2026-12-07');await expect(f.locator('#timeline')).toHaveAttribute('data-range-end','2027-03-08');
    await testInfo.attach('Gantt-raster-onderzijde-afhankelijkheden',{body:await page.screenshot(),contentType:'image/png'});
  });

  test("weekendmarkering is onafhankelijk van planbaarheid en kleurkeuzes tonen echte kleuren",async({page})=>{
    const f=await open(page);
    await page.evaluate(()=>CWS.mutate('calendar_test',st=>{st.settings.calendar.workweek[6]=true;st.settings.calendar.workweek[7]=true;st.settings.calendar.overrides['2026-12-06']=true;st.settings.preferences={...st.settings.preferences,ganttHighlightWeekends:false};st.settings.tables.departments[0].color='#123456';}));
    await expect(f.locator('.gantt-grid .weekend-shade')).toHaveCount(0);await expect(f.locator('.gantt-grid .nonwork-shade[data-iso="2026-12-06"]')).toHaveCount(1);await expect(f.locator('.gantt-grid .nonwork-shade[data-iso="2026-12-05"]')).toHaveCount(0);
    expect(await page.evaluate(()=>CWS.departments.color('Engineering',CWS.getState()))).toBe('#123456');
    const bar=await f.locator('.bar[data-id="E"]').boundingBox(),w=Number(await f.locator('#timeline').getAttribute('data-day-width'));
    await page.mouse.move(bar.x+bar.width/2,bar.y+bar.height/2);await page.mouse.down();await page.mouse.move(bar.x+bar.width/2+w,bar.y+bar.height/2,{steps:6});await page.mouse.up();
    await confirmDates(f);await expect.poll(async()=>(await model(f)).sched.E.start).toBe('2026-12-05');
    await f.locator('#tableRows tr[data-id="A"] input.taskname').dblclick();const picker=f.locator('[data-k="mColor"]').locator('..').locator('.cws-color-trigger');await picker.click();
    const red=f.locator('.cws-color-menu [role="option"][data-value="c4"]');await expect(red).toContainText('Rood');await expect(red.locator('.cws-color-swatch')).toHaveCSS('background-color','rgb(220, 38, 38)');await red.click();await f.locator('#modalSave').click();
    await expect.poll(async()=>(await model(f)).rows.find(row=>row.id==='A').colorKey).toBe('c4');await expect(f.locator('.bar[data-id="A"]')).toHaveCSS('background-color','rgb(220, 38, 38)');
  });

  test("R02 CSV bevat scope/IDs en print toont mijlpaal, baseline en relaties",async({page})=>{
    const f=await open(page);
    await f.evaluate(()=>{window.__r02Csv=[];window.UI.downloadCSV=(name,rows)=>window.__r02Csv.push({name,rows});});
    await f.locator('#tableRows tr[data-id="A"] .r02-row-select').click();
    await menu(f,"Uitvoer");await f.locator("#r02ExportSelection").click();
    const csv=await f.evaluate(()=>window.__r02Csv[0]);expect(csv.name).toContain("selection");expect(csv.rows).toHaveLength(2);expect(csv.rows[1][3]).toBe("A");
    await f.locator("#baselineBtn").click();await f.locator("#depsBtn").click();await f.locator("#criticalBtn").click();
    const html=await f.evaluate(()=>window.CWS_BWS_A3_PRINT.buildPrintHtml(window.CWS_BWS_A3_PRINT.buildPrintModel()));
    expect(html).toContain('data-milestone="M"');expect(html).toContain('data-baseline="A"');expect(html).toContain('data-dependency="FS"');expect(html).toContain("Bouwkundig");
    await f.locator('[data-collapse="PH"]').click();
    expect(await f.evaluate(()=>window.CWS_BWS_A3_PRINT.buildPrintModel().rows.length)).toBe(7);
  });
});


test('captured baseline remains fixed while dates, notes and the critical chain change through the real Gantt controls',async({page,request,baseURL})=>{
 await seed(request,baseURL);page.on('dialog',dialog=>dialog.accept());const f=await open(page);
 await menu(f,'Planning');await f.locator('#setBaselineBtn').click();
 const initial=await model(f),baseline=initial.rows.map(row=>({id:row.id,start:row.baselineStart,end:row.baselineEnd,captured:row.baselineCapturedAt}));
 expect(baseline.filter(row=>row.start)).toHaveLength(5);
 await f.locator('#criticalBtn').click();await expect.poll(async()=>await f.evaluate(()=>[...CWS_GanttFrameAPI.getUi().critical.ids])).toContain('B');
 const end=f.locator('#tableRows tr[data-id="C"] input[data-k="end"]');await end.fill('18-12-2026');await end.press('Tab');
 await confirmDates(f);
 await expect.poll(async()=>await f.evaluate(()=>[...CWS_GanttFrameAPI.getUi().critical.ids])).toContain('C');expect(await f.evaluate(()=>[...CWS_GanttFrameAPI.getUi().critical.ids])).not.toContain('B');
 await f.locator('#tableRows tr[data-id="C"] input.taskname').dblclick();await f.locator('#mNotes').fill('Dakrand controleren & terugmelden');await f.locator('#modalSave').click();
 expect((await model(f)).rows.map(row=>({id:row.id,start:row.baselineStart,end:row.baselineEnd,captured:row.baselineCapturedAt}))).toEqual(baseline);
 expect(await page.evaluate(()=>CWS.persistNow('baseline-critical-proof'))).toBe(true);
 await page.locator('#projectHistoryButton').click();await page.locator('.cws-project-history select').first().selectOption(PROJECT);await page.locator('.cws-project-history select').nth(1).selectOption('C');await expect(page.locator('.cws-project-history')).toContainText('Dakrand controleren & terugmelden');await expect(page.locator('.cws-project-history')).toContainText('local-admin@cws.test');await page.locator('.cws-project-history').locator('..').locator('..').locator('.cws-modal-ftr').getByRole('button',{name:'Sluiten',exact:true}).click();
 await page.reload();const frame=await readyGantt(page);
 const persisted=await model(frame);expect(persisted.rows.find(row=>row.id==='C').notes).toBe('Dakrand controleren & terugmelden');expect(persisted.sched.C.end).toBe('2026-12-18');expect(persisted.rows.map(row=>({id:row.id,start:row.baselineStart,end:row.baselineEnd,captured:row.baselineCapturedAt}))).toEqual(baseline);
});

test('clearing both dates returns work to backlog and replacing a baseline removes its obsolete reference with cancel, undo and reload intact',async({page,request,baseURL})=>{
  await seed(request,baseURL);const f=await open(page),original=await model(f);
  const capture=async accept=>{page.once('dialog',dialog=>accept?dialog.accept():dialog.dismiss());await menu(f,'Planning');await f.locator('#setBaselineBtn').click();};
  await capture(true);const captured=await model(f),reference=captured.rows.find(row=>row.id==='C');
  expect(reference.baselineStart).toBe('2026-12-01');expect(reference.baselineCapturedAt).toBeTruthy();
  const edit=f.locator('#tableRows tr[data-id="C"] input.taskname');await edit.dblclick();
  await f.locator('#mStart').fill('');await f.locator('#mName').fill('Do not persist an invalid edit');await f.locator('#modalSave').click();
  await expect(f.locator('#modalBack')).toHaveClass(/show/);expect(await model(f)).toEqual(captured);
  await f.locator('#modalClose').click();await edit.dblclick();await f.locator('#mEnd').fill('');await f.locator('#modalSave').click();
  await expect(f.locator('#modalBack')).toHaveClass(/show/);expect(await model(f)).toEqual(captured);
  await f.locator('#mStart').fill('');await f.locator('#modalSave').click();await expect(f.locator('#modalBack')).not.toHaveClass(/show/);
  await confirmDates(f);
  const unplanned=await model(f);expect(unplanned.rows.find(row=>row.id==='C').unscheduled).toBe(true);expect(unplanned.sched.C).toBeUndefined();
  await expect(f.locator('.lane[data-id="C"] .gantt-unplanned-label')).toHaveText('Nog in te plannen');
  expect(unplanned.rows.find(row=>row.id==='C').baselineStart).toBe(reference.baselineStart);
  await capture(false);expect(await model(f)).toEqual(unplanned);
  await capture(true);const replaced=await model(f),cleared=replaced.rows.find(row=>row.id==='C');
  for(const key of ['baselineStart','baselineEnd','baselineCapturedAt'])expect(Object.hasOwn(cleared,key)).toBe(false);
  expect(replaced.rows.filter(row=>row.baselineStart)).toHaveLength(4);expect(replaced.revisions).toEqual(captured.revisions);
  expect(replaced.revisions.map(revision=>({rows:revision.snapshot.rows,sched:revision.snapshot.sched}))).toEqual(original.revisions.map(revision=>({rows:revision.snapshot.rows,sched:revision.snapshot.sched})));
  expect(replaced.rows.map(row=>({id:row.id,predecessor:row.predecessor,hours:row.hours,manualHours:row.manualHours,duration:row.duration}))).toEqual(original.rows.map(row=>({id:row.id,predecessor:row.predecessor,hours:row.hours,manualHours:row.manualHours,duration:row.duration})));
  await f.locator('#undoBtn').click();expect(await model(f)).toEqual(unplanned);await f.locator('#redoBtn').click();expect(await model(f)).toEqual(replaced);
  expect(await page.evaluate(()=>CWS.persistNow('baseline-backlog-proof'))).toBe(true);await page.reload();
  const restored=await readyGantt(page);
  expect(await model(restored)).toEqual(replaced);await expect(restored.locator('.lane[data-id="C"] .gantt-unplanned-label')).toHaveText('Nog in te plannen');
});
test('P07 the old November baseline has positive geometry before the December schedule',async({page,request,baseURL})=>{
 const state=fixture();Object.assign(state.ganttV2.byProject[PROJECT].rows.find(r=>r.id==='A'),{baselineStart:'2026-11-02',baselineEnd:'2026-11-04'});
 await seed(request,baseURL,state);const f=await open(page);
 await menu(f,'Planning');await f.locator('#baselineBtn').click();
 const geometry=await f.locator('.lane[data-id="A"] .baseline').evaluate(el=>({left:el.offsetLeft,width:el.offsetWidth,right:el.parentElement.scrollWidth}));
 expect(geometry.left).toBeGreaterThan(0);expect(geometry.width).toBeGreaterThan(0);expect(geometry.left+geometry.width).toBeLessThan(geometry.right);
 expect((await model(f)).sched.A.start).toBe('2026-12-01');
});
