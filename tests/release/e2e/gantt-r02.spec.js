import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { DEFAULT_STATE_JSON } from "../../../functions/api/_shared.js";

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
async function seed(request,baseURL){
  const headers={"X-CWS-Local-User-Email":"local-admin@cws.test",Origin:new URL(baseURL).origin};
  const existing=await request.get("/api/state?payload=raw-state",{headers});expect(existing.ok()).toBe(true);
  const baseVersion=Number(existing.headers()["x-cws-version"]||0);
  const saved=await request.put("/api/state",{headers:{...headers,"X-CWS-Destructive-Intent":"import","X-CWS-Destructive-Confirm":String(baseVersion)},data:{baseVersion,state:fixture()}});expect(saved.ok()).toBe(true);
}
async function open(page){
  await page.goto("/index.html?app=gantt",{waitUntil:"domcontentloaded"});
  await expect(page.locator("body")).toHaveAttribute("data-cws-ready","true");
  await expect(page.frameLocator("#appFrame").locator("#tableRows tr")).toHaveCount(7);
  return page.frames().find(frame=>frame.url().includes("laag4_gantt.html"));
}
async function menu(frame,label){await frame.locator(".r02-menu>summary").filter({hasText:label}).click();}
async function model(frame){return frame.evaluate(()=>window.CWS_GanttFrameAPI.getModel());}

test.describe("R02 Gantt scherm en opslag",()=>{
  test.use({viewport:{width:1440,height:1000}});
  test.beforeEach(async({request,baseURL})=>seed(request,baseURL));

  test("R02 compacte weergave, dag/week/maand, baseline, mijlpaal en fase-collapse",async({page},testInfo)=>{
    const errors=[];page.on("pageerror",error=>errors.push(error.message));
    const f=await open(page);
    expect(await f.locator("#ganttHead th").evaluateAll(nodes=>nodes.map(n=>n.dataset.col))).toEqual(["rowno","name","start","end","hours"]);
    await expect(f.locator("#timeline .tl-row")).toHaveCount(3);
    await expect(f.locator('.bar[data-id="M"] .milestone-diamond')).toHaveCount(1);
    await expect(f.locator(".baseline")).toHaveCount(0);
    await f.locator("#baselineBtn").click();await expect(f.locator(".baseline")).toHaveCount(1);
    await f.locator("#baselineBtn").click();await expect(f.locator(".baseline")).toHaveCount(0);
    await f.locator('[data-zoom="month"]').click();await expect(f.locator("#timeline .tl-row")).toHaveCount(2);await expect(f.locator("#timeline .day")).toHaveCount(0);
    await f.locator('[data-zoom="day"]').click();await expect(f.locator("#timeline .day").first()).toContainText(/ma|di|wo|do|vr|za|zo/);
    await f.locator('[data-zoom="week"]').click();
    await f.locator('[data-collapse="PH"]').click();await expect(f.locator("#tableRows tr")).toHaveCount(3);await expect(f.locator("#lanes .lane")).toHaveCount(3);
    expect((await model(f)).rows).toHaveLength(7);
    await f.locator('[data-collapse="PH"]').click();await expect(f.locator("#tableRows tr")).toHaveCount(7);
    await testInfo.attach("Gantt-R02-desktop",{body:await page.screenshot(),contentType:"image/png"});
    const geometry=await f.evaluate(()=>{const row=document.querySelector("#tableRows tr"),lane=document.querySelector("#lanes .lane"),board=document.querySelector("#boardWrap");return {tableLeft:document.querySelector("#ganttTable").getBoundingClientRect().left,tablePaneLeft:document.querySelector(".table-pane").getBoundingClientRect().left,row:row.getBoundingClientRect().height,drift:Math.abs(row.getBoundingClientRect().top-lane.getBoundingClientRect().top),bottom:board.getBoundingClientRect().bottom,viewport:innerHeight};});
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

  test("R02 bulk verschuiven gaat over weekend en behoudt duur",async({page})=>{
    const f=await open(page);
    await f.locator('#tableRows tr[data-id="E"] .r02-row-select').click();
    await expect(f.locator("#bulkCount")).toHaveText("1 geselecteerd");
    page.once("dialog",dialog=>dialog.accept("2"));await f.locator("#bulkShiftBtn").click();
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
    await expect.poll(async()=>(await model(f)).sched.E.start).toBe("2026-12-07");
    expect((await model(f)).sched.E.workdays).toBe(1);
    const handle=await f.locator('.bar[data-id="A"] .handle.right').boundingBox();
    await page.mouse.move(handle.x+handle.width/2,handle.y+handle.height/2);await page.mouse.down();await page.mouse.move(handle.x+handle.width/2+dayWidth*2,handle.y+handle.height/2,{steps:5});await page.mouse.up();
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
    await menu(f,"Taken & fasen");await expect(f.locator("#generateBtn")).toBeDisabled();await expect(f.locator("#templateSel")).toBeDisabled();
    expect(await model(f)).toEqual(before);
    await f.locator(".r02-menu>summary").filter({hasText:"Taken & fasen"}).click();await f.locator("#liveBtn").click();await expect(f.locator("#addTaskBtn")).toBeEnabled();
  });

  test("R02 afdelingsplanner ziet Gantt alleen-lezen en context blijft bij terugkeer",async({page})=>{
    const f=await open(page);
    await f.locator('[data-zoom="month"]').click();await f.locator('[data-collapse="PH"]').click();
    await page.reload({waitUntil:"domcontentloaded"});
    const again=page.frameLocator("#appFrame");await expect(again.locator("#tableRows tr")).toHaveCount(3);await expect(again.locator('[data-zoom="month"]')).toHaveClass(/active/);
    const current=page.frames().find(frame=>frame.url().includes("laag4_gantt.html"));
    await current.evaluate(()=>{const original=CWS.getCurrentUser;CWS.getCurrentUser=()=>({...original(),role:"afdelingsplanner"});window.CWS_GanttFrameAPI.render();});
    await expect(current.locator("#addTaskBtn")).toBeDisabled();await menu(current,"Taken & fasen");await expect(current.locator("#generateBtn")).toBeDisabled();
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
