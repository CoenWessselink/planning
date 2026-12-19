import { test, expect } from "@playwright/test";
import { DEFAULT_STATE_JSON } from "../../../functions/api/_shared.js";
import { internalCompanyStorage } from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage});

const PROJECT = "scroll-project";
test.use({ viewport:{ width:1600, height:1100 } });

async function seedPlanning(request, baseURL){
  const headers = { "X-CWS-Local-User-Email":"local-admin@cws.test", Origin:new URL(baseURL).origin };
  const response = await request.get("/api/state?payload=raw-state", { headers });
  expect(response.ok()).toBe(true);
  const baseVersion = Number(response.headers()["x-cws-version"] || 0);
  const state = JSON.parse(DEFAULT_STATE_JSON);
  state.settings.tables.departments = [{ id:"Engineering", name:"Engineering", code:"ENG", active:true }];
  state.departments = { order:["Engineering"], byId:{ Engineering:{ ...state.settings.tables.departments[0] } } };
  state.projects.order = [PROJECT];
  state.projects.byId[PROJECT] = {
    id:PROJECT, nr:"SCROLL-001", name:"Scrollregressie", status:"Ingepland", start:"01-12-2026",
    needHours:400, deptHours:{ Engineering:400 }
  };
  state.projects.deptHours = [{ projectId:PROJECT, deptId:"Engineering", hours:400, note:"Scrollen verandert deze bronuren niet." }];
  const model = { rows:[], sched:{}, revisions:[] };
  const date = new Date(Date.UTC(2026, 11, 1));
  for(let index = 0; index < 50; index += 1){
    const id = `scroll-task-${index}`;
    const iso = date.toISOString().slice(0, 10);
    model.rows.push({
      id, name:`Scrolltaak ${index + 1}`, type:"task", level:0, department:"Engineering",
      duration:1, hours:0, hoursMode:"auto", colorKey:"c1", progress:0, locked:false
    });
    model.sched[id] = { start:iso, end:iso, workdays:1, explicitRange:true };
    for(let days = 0; days < 2; days += 1){
      date.setUTCDate(date.getUTCDate() + 1);
      while([0, 6].includes(date.getUTCDay())) date.setUTCDate(date.getUTCDate() + 1);
    }
  }
  state.ganttV2.byProject[PROJECT] = model;
  const saved = await request.put("/api/state", {
    headers:{ ...headers, "X-CWS-Destructive-Intent":"import", "X-CWS-Destructive-Confirm":String(baseVersion) },
    data:{ baseVersion, state }
  });
  expect(saved.ok()).toBe(true);
}

async function openGantt(page){
  await page.goto("/index.html?app=gantt", { waitUntil:"domcontentloaded" });
  await expect(page.locator("body")).toHaveAttribute("data-cws-ready", "true");
  await expect(page.locator("#appFrame")).toHaveAttribute("data-active-app", "gantt");
  await expect(page.frameLocator("#appFrame").locator("#tableRows tr[data-id]")).toHaveCount(50);
  await expect(page.locator("#appFrame")).toHaveAttribute("data-loaded-app", "gantt");
  const frame = page.frames().find(frame => frame.url().includes("laag4_gantt.html"));
  await frame.evaluate(() => document.fonts.ready.then(() => undefined));
  await settle(frame);
  return frame;
}

async function showAllColumns(frame){
  // R02 opens with the five compact reference columns. Exercise the retained
  // 16-column mode explicitly for the nested horizontal-scroll regressions.
  await frame.locator("#columnsBtn").click();
  await frame.locator("#colsAll").click();
  await frame.locator("#modalSave").click();
  await expect(frame.locator("#ganttHead th")).toHaveCount(16);
}

async function positions(frame){
  return frame.evaluate(() => {
    const board = document.getElementById("boardWrap");
    const table = document.querySelector(".table-pane");
    const bounds = board.getBoundingClientRect();
    const lanes = document.querySelectorAll("#lanes .lane");
    return {
      top:board.scrollTop, left:board.scrollLeft, tableLeft:table.scrollLeft,
      maxY:board.scrollHeight - board.clientHeight, maxX:board.scrollWidth - board.clientWidth,
      tableMaxX:table.scrollWidth - table.clientWidth,
      boardTop:bounds.top + board.clientTop, boardBottom:bounds.bottom, viewportHeight:innerHeight,
      headerTop:document.querySelector("#ganttHead th").getBoundingClientRect().top,
      calendarTop:document.getElementById("timeline").getBoundingClientRect().top,
      rowTop:document.querySelector("#tableRows tr").getBoundingClientRect().top,
      laneTop:document.querySelector("#lanes .lane").getBoundingClientRect().top,
      headerLeft:document.querySelector("#ganttHead th").getBoundingClientRect().left,
      cellLeft:document.querySelector("#tableRows tr td").getBoundingClientRect().left,
      timelineLeft:document.getElementById("timeline").getBoundingClientRect().left,
      lanesLeft:document.getElementById("lanes").getBoundingClientRect().left,
      rowDrift:Math.max(...Array.from(document.querySelectorAll("#tableRows tr"), (row, index) => {
        const lane = lanes[index];
        return Math.abs(row.getBoundingClientRect().top - lane.getBoundingClientRect().top);
      }))
    };
  });
}

async function pointAtBoard(page, area="chart"){
  // A row count alone does not guarantee that the iframe is painted and receives
  // pointer events. Hit-test the intended pane before sending the single wheel.
  const board = page.frameLocator("#appFrame").locator("#boardWrap");
  const box = await board.boundingBox();
  expect(box).not.toBeNull();
  await board.hover({ position:{ x:area === "table" ? 150 : box.width - 130, y:150 } });
  await expect.poll(() => board.evaluate(el => [el.matches(":hover"),el.querySelector(".table-pane").matches(":hover")]))
    .toEqual([true,area === "table"]);
}

async function settle(frame){
  await frame.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

test.beforeEach(async ({ request, baseURL }) => { await seedPlanning(request, baseURL); });

test("diagonale trackpadbeweging boven het diagram behoudt beide scrollassen", async ({ page }) => {
  const frame = await openGantt(page);
  await pointAtBoard(page);
  await page.mouse.wheel(60, 200);
  await expect.poll(async () => (await positions(frame)).top, { timeout:3000 }).toBeGreaterThan(100);
  await expect.poll(async () => (await positions(frame)).left).toBeGreaterThan(40);
});

test("verticaal scrollen aan het einde verspringt niet naar de tijdlijn-as", async ({ page }) => {
  const frame = await openGantt(page);
  await frame.evaluate(() => {
    const board = document.getElementById("boardWrap");
    board.scrollTop = board.scrollHeight;
    board.scrollLeft = 100;
    board.addEventListener("wheel", () => { window.__scrollWheelObserved = true; }, { once:true });
  });
  await pointAtBoard(page);
  await page.mouse.wheel(0, 200);
  await expect.poll(() => frame.evaluate(() => window.__scrollWheelObserved)).toBe(true);
  await settle(frame);
  const result = await positions(frame);
  expect(result.left).toBe(100);
  expect(result.top).toBe(result.maxY);
});

test("horizontaal scrollen boven de tabel verplaatst de eigen kolommen en hun koppen", async ({ page }) => {
  const frame = await openGantt(page);
  await showAllColumns(frame);
  expect((await positions(frame)).tableMaxX).toBeGreaterThan(120);
  await pointAtBoard(page, "table");
  await page.mouse.wheel(180, 0);
  await expect.poll(async () => (await positions(frame)).tableLeft, { timeout:3000 }).toBeGreaterThan(100);
  const result = await positions(frame);
  expect(result.left).toBe(0);
  expect(Math.abs(result.headerLeft - result.cellLeft)).toBeLessThan(1);
});

test("diagonale trackpadbeweging boven de tabel behoudt kolom- en takenscroll", async ({ page }) => {
  const frame = await openGantt(page);
  await showAllColumns(frame);
  await pointAtBoard(page, "table");
  await page.mouse.wheel(60, 200);
  await expect.poll(async () => (await positions(frame)).tableLeft, { timeout:3000 }).toBeGreaterThan(40);
  await expect.poll(async () => (await positions(frame)).top).toBeGreaterThan(100);
  expect((await positions(frame)).left).toBe(0);
});

test("kolomkoppen en kalender blijven vast en uitgelijnd tijdens verticaal scrollen", async ({ page }, testInfo) => {
  const frame = await openGantt(page);
  await pointAtBoard(page);
  await page.mouse.wheel(0, 220);
  await expect.poll(async () => (await positions(frame)).top).toBeGreaterThan(150);
  await settle(frame);
  const result = await positions(frame);
  await testInfo.attach("gantt-scroll-220px", { body:await page.screenshot(), contentType:"image/png" });
  expect(Math.abs(result.headerTop - result.boardTop)).toBeLessThan(1);
  expect(Math.abs(result.calendarTop - result.boardTop)).toBeLessThan(1);
  expect(Math.abs(result.rowTop - result.laneTop)).toBeLessThan(1);
  expect(result.rowDrift).toBeLessThan(1);
  expect(Math.abs(result.timelineLeft - result.lanesLeft)).toBeLessThan(1);
});

test("scrollbalken blijven binnen de werkruimte na wijzigen van venstergrootte", async ({ page }) => {
  const frame = await openGantt(page);
  for(const viewport of [{ width:1600, height:1100 }, { width:1280, height:900 }]){
    await page.setViewportSize(viewport);
    await expect.poll(async () => {
      const current = await positions(frame);
      return current.boardBottom - current.viewportHeight;
    }, { timeout:3000 }).toBeLessThanOrEqual(1);
    expect((await positions(frame)).maxY).toBeGreaterThan(500);
  }
});

test("opnieuw tekenen behoudt de zichtbare taakpositie en horizontale kolompositie", async ({ page }) => {
  const frame = await openGantt(page);
  await showAllColumns(frame);
  await frame.evaluate(() => {
    const board = document.getElementById("boardWrap");
    board.scrollTop = 300;
    board.scrollLeft = 200;
    document.querySelector(".table-pane").scrollLeft = 160;
  });
  await settle(frame);
  const before = await positions(frame);
  await frame.evaluate(() => window.CWS_GanttFrameAPI.render());
  await settle(frame);
  const after = await positions(frame);
  expect([after.top, after.left, after.tableLeft]).toEqual([before.top, before.left, before.tableLeft]);
});

test("later toegepaste schermstijl houdt alle taakrijen en diagramregels uitgelijnd", async ({ page }) => {
  const frame = await openGantt(page);
  const beforeHeight = await frame.locator("#tableRows tr").first().evaluate(row => row.getBoundingClientRect().height);
  // The shell injects shared control styles after frame startup. Apply the same
  // kind of height change explicitly so this regression does not rely on cache
  // timing or on Chromium coalescing the shell and iframe stylesheet requests.
  await frame.addStyleTag({ content:`html body.r02-gantt:not(.printing) #ganttTable input,html body.r02-gantt:not(.printing) #ganttTable select{min-height:${Math.ceil(beforeHeight) + 20}px!important}` });
  await expect.poll(() => frame.locator("#tableRows tr").first().evaluate(row => row.getBoundingClientRect().height)).toBeGreaterThan(beforeHeight);
  await expect.poll(async () => (await positions(frame)).rowDrift).toBeLessThan(1);
  await frame.evaluate(() => { document.getElementById("boardWrap").scrollTop = 500; });
  await settle(frame);
  expect((await positions(frame)).rowDrift).toBeLessThan(1);
});

test("Gantt-rechtsklik werkt op invoervelden, keuzelijsten en de lege slotrij", async ({page})=>{
  const f = await openGantt(page);
  const row = f.locator('#tableRows tr[data-id="scroll-task-1"]');
  const menu = f.locator('#ganttContextMenu');
  const first = f.locator('#tableRows tr[data-id="scroll-task-0"] [data-k=name]');
  await first.fill('Gewijzigde taak');
  for(const field of ["name", "start", "end", "hours"]){
    const box = await row.locator(`[data-k="${field}"]`).boundingBox();
    await page.mouse.click(box.x+box.width/2, box.y+box.height/2, {button:"right"});
    await expect(menu).toBeVisible();
    await expect(menu).toHaveAttribute('data-row-id','scroll-task-1');
    await expect(menu.locator('[data-ctx-action=open]')).toBeFocused();
    await page.keyboard.press('Escape');
  }
  await expect(first).toHaveValue('Gewijzigde taak');
  await row.locator('[data-k=name]').press('Shift+F10');
  await menu.locator('[data-ctx-action=open]').click();
  await expect(f.locator('#mName')).toHaveValue('Scrolltaak 2');
  await f.locator('#modalClose').click();
  await showAllColumns(f);
  await row.locator('[data-k=status]').click({button:'right'});
  await expect(menu.locator('[data-ctx-action=open]')).toBeVisible();
  await page.keyboard.press('Escape');
  await f.locator('#tableRows .gantt-empty-row td').first().click({button:'right'});
  await expect(menu.locator('[data-ctx-action=add-task]')).toBeVisible();
});

for(const target of ["tabelrij", "balk"]){
  test(`rechtermuisknop op een geselecteerde ${target} behoudt de bestaande taakselectie`, async ({ page }) => {
    const frame = await openGantt(page);
    const cell = id => frame.locator(`#tableRows tr[data-id="scroll-task-${id}"] td[data-col="rowno"]`);
    await cell(0).click();
    await cell(1).click({ modifiers:["Control"] });
    await expect(frame.locator("#bulkCount")).toHaveText("2 geselecteerd");
    const clicked = target === "tabelrij" ? cell(1) : frame.locator('.bar[data-id="scroll-task-1"]');
    await clicked.click({ button:"right" });
    await expect(frame.locator("#ganttContextMenu")).toBeVisible();
    await expect(frame.locator("#ganttContextMenu")).toHaveAttribute("data-row-id", "scroll-task-1");
    await expect(frame.locator("#bulkCount")).toHaveText("2 geselecteerd");
    await expect(frame.locator("#tableRows tr.multi-selected")).toHaveCount(2);
    await expect(frame.locator(".bar.multi-selected")).toHaveCount(2);

    // An unselected task becomes the sole target of its existing row actions.
    await page.keyboard.press("Escape");
    await cell(2).click({ button:"right" });
    await expect(frame.locator("#bulkCount")).toHaveText("1 geselecteerd");
    await expect(frame.locator('#tableRows tr[data-id="scroll-task-2"]')).toHaveClass(/multi-selected/);
  });
}

test("Ctrl-klik op een taaknaam schakelt die rij één keer in de selectie", async ({ page }) => {
  const frame = await openGantt(page);
  await frame.locator('#tableRows tr[data-id="scroll-task-0"] td[data-col="rowno"]').click();
  const taskName = frame.locator('#tableRows tr[data-id="scroll-task-1"] input.taskname');
  await taskName.click({ modifiers:["Control"] });
  await expect(frame.locator("#bulkCount")).toHaveText("2 geselecteerd");
  await expect(frame.locator("#tableRows tr.multi-selected")).toHaveCount(2);
  await taskName.click({ modifiers:["Control"] });
  await expect(frame.locator("#bulkCount")).toHaveText("1 geselecteerd");
});
