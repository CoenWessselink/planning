import { test, expect } from "@playwright/test";

import { DEFAULT_STATE_JSON } from "../../../functions/api/_shared.js";
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage});

const HEADERS = { "X-CWS-Local-User-Email": "local-admin@cws.test" };
const PROJECT = "department-project";
const NOTE = "Niet verliezen: montageuren bron";

async function serverState(request) {
  const response = await request.get("/api/state?payload=raw-state", {
    headers: { ...HEADERS, "X-CWS-State-Response": "raw-state" }
  });
  expect(response.ok()).toBe(true);
  return { version: Number(response.headers()["x-cws-version"]), state: await response.json() };
}

async function seedPlanning(request, baseURL) {
  const before = await serverState(request);
  const state = JSON.parse(DEFAULT_STATE_JSON);
  state.settings.tables.departments = [
    { id: "Engineering", name: "Engineering", code: "ENG", active: true },
    { id: "Montage", name: "Montage", code: "MON", active: true }
  ];
  state.departments = {
    order: ["Engineering", "Montage"],
    byId: Object.fromEntries(state.settings.tables.departments.map(row => [row.id, { ...row }]))
  };
  state.projects.order = [PROJECT];
  state.projects.byId[PROJECT] = {
    id: PROJECT, nr: "TEST-DEPARTMENTS", name: "Project met gebruikte afdeling", client: "Testklant",
    status: "Ingepland", start: "07-12-2026", needHours: 24, deptHours: { Engineering: 8, Montage: 16 }
  };
  state.projects.deptHours = [
    { projectId: PROJECT, deptId: "Engineering", hours: 8, note: "Engineering bron", source: "manual" },
    { projectId: PROJECT, deptId: "Montage", hours: 16, note: NOTE, source: "manual" }
  ];
  state.ganttV2.byProject[PROJECT] = {
    rows: [
      { id: "department-phase", name: "Bouwfase 1", type: "summary", level: 0, department: "Montage" },
      {
        id: "department-task", name: "Montagetaak behouden", type: "task", level: 1,
        parent: "department-phase", department: "Montage", hoursMode: "auto", hoursSource: "project-dept-hours",
        hours: 0, manualHours: 0, duration: 2, colorKey: "c1", progress: 0, locked: false
      }
    ],
    sched: { "department-task": { start: "2026-12-07", end: "2026-12-08", workdays: 2, explicitRange: true } },
    revisions: []
  };
  state.tasks.byProject[PROJECT] = { phases: [{ id: "legacy-phase", name: "Bouwfase 1", tasks: [] }] };
  state.resources.order = ["department-resource"];
  state.resources.byId["department-resource"] = { id: "department-resource", name: "Monteur test", dept: "Montage", daily: 8 };
  state.settings.tables.employees = [{ id: "department-employee", name: "Monteur test", dept: "Montage", active: true, ma: 8, di: 8 }];
  const response = await request.put("/api/state", {
    headers: { ...HEADERS, Origin: new URL(baseURL).origin, "X-CWS-Destructive-Intent": "import", "X-CWS-Destructive-Confirm": String(before.version) },
    data: { baseVersion: before.version, state }
  });
  expect(response.ok()).toBe(true);
}

async function openPlanning(page, app = "projecten") {
  await page.goto(`/index.html?app=${app}`, { waitUntil: "domcontentloaded" });
  await expect(page.locator("body")).toHaveAttribute("data-cws-ready", "true");
  await expect(page.locator("#appFrame")).toHaveAttribute("data-active-app", app);
}

async function openModule(page, app) {
  await page.evaluate(id => Router.loadApp(id), app);
  await expect(page.locator("#appFrame")).toHaveAttribute("data-active-app", app);
  return page.frameLocator("#appFrame");
}

async function departmentSettings(page) {
  const frame = await openModule(page, "instellingen");
  await expect(page.locator("#appFrame")).toHaveAttribute("data-loaded-app", "instellingen");
  await frame.getByRole("button", { name: "Open Afdelingen", exact: true }).click();
  const dialog = frame.locator('.cws-modal[role="dialog"]').last();
  await expect(dialog).toBeVisible();
  return dialog;
}

async function showGanttDepartmentColumn(frame) {
  // R02 starts with five compact columns. Open the retained department column
  // explicitly before checking the deleted-reference option in its editor.
  await frame.locator("#columnsBtn").click();
  await frame.locator('#modalBody input[data-col="department"]').check();
  await frame.locator("#modalSave").click();
}

async function persist(page) {
  expect(await page.evaluate(() => CWS.persistNow("department-browser-test"))).toBe(true);
  await expect.poll(() => page.evaluate(() => ({
    pending: CWS.storageStatus.unsynced, conflict: CWS.storageStatus.conflictActionRequired,
    saving: CWS.storageStatus.remoteSaveInFlight, queued: CWS.storageStatus.remoteSaveQueued
  }))).toEqual({ pending: false, conflict: false, saving: false, queued: false });
}

async function activeNames(page) {
  return page.evaluate(() => CWS.departments.list().map(row => row.name).sort());
}

async function removeDepartment(page, dialog, name) {
  const row = dialog.locator("tbody tr").filter({ hasText: name });
  await expect(row).toHaveCount(1);
  const remove = row.getByRole('button', { name: 'Verwijder', exact: true });
  const question = page.getByRole('alertdialog', { name: 'Afdeling verwijderen?' });
  await remove.click();
  await expect(question.locator('#cws-delete-name')).toHaveText(name);
  await expect(question.locator('#cws-delete-detail')).toContainText(name);
  await question.getByRole('button', { name: 'Annuleren' }).click();
  await expect(question).toHaveCount(0);
  expect(await activeNames(page)).toContain(name);
  await remove.click();
  await expect(question.locator('#cws-delete-name')).toHaveText(name);
  await question.getByRole('button', { name: 'Verwijderen' }).click();
  await expect(dialog.locator('td[data-key="name"]').getByText(name, { exact: true })).toHaveCount(0);
  await persist(page);
}

function retainedPlanning(state) {
  const project = state.projects.byId[PROJECT];
  const model = state.ganttV2.byProject[PROJECT];
  return {
    montageHours: project.deptHours.Montage,
    totalHours: project.needHours,
    rawHours: state.projects.deptHours.filter(row => row.projectId === PROJECT && row.deptId === "Montage"),
    task: model.rows.find(row => row.id === "department-task"),
    schedule: model.sched["department-task"]
  };
}

test.beforeEach(async ({ request, baseURL }) => { await seedPlanning(request, baseURL); });

test("nieuwe afdeling via Instellingen wordt actief en blijft na opslaan en reload beschikbaar", async ({ page, request }) => {
  await openPlanning(page);
  const dialog = await departmentSettings(page);
  await dialog.getByRole("button", { name: "Nieuw", exact: true }).click();
  const name = dialog.locator('tbody tr').last().locator('td[data-key="name"]');
  await name.fill("Afwerking test");
  await name.press("Tab");
  await persist(page);
  expect(await activeNames(page)).toEqual(["Afwerking test", "Engineering", "Montage"]);
  expect((await serverState(request)).state.settings.tables.departments.some(row => row.name === "Afwerking test")).toBe(true);

  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator("body")).toHaveAttribute("data-cws-ready", "true");
  expect(await activeNames(page)).toEqual(["Afwerking test", "Engineering", "Montage"]);
  const newId = await page.evaluate(() => CWS.departments.list().find(row => row.name === "Afwerking test").id);
  const projects = await openModule(page, "projecten");
  await expect(projects.locator(`th[data-key="dept:${newId}"]`)).toBeVisible();
  const gantt = await openModule(page, "gantt");
  await expect(gantt.locator(`#deptSel option[value="${newId}"]`)).toHaveText("Afwerking test");
});

test("gebruikte afdeling verwijderen en projectnaam wijzigen behoudt geplande taken en bronuren", async ({ page, request }) => {
  await openPlanning(page);
  const dialog = await departmentSettings(page);
  await persist(page);
  const before = retainedPlanning((await serverState(request)).state);
  expect(before.montageHours).toBe(16);
  expect(before.rawHours[0].note).toBe(NOTE);
  await removeDepartment(page, dialog, "Montage");
  expect(await activeNames(page)).toEqual(["Engineering"]);
  expect(retainedPlanning((await serverState(request)).state)).toEqual(before);

  const projects = await openModule(page, "projecten");
  await expect(projects.locator('th[data-key="dept:Montage"]')).toHaveCount(0);
  const projectRow = projects.locator("#rows tr").filter({ hasText: "TEST-DEPARTMENTS" });
  await projectRow.locator('td[data-key="nr"]').dblclick();
  await expect(projects.locator("#npBackdrop")).toBeVisible();
  await expect(projects.locator('#npDeptHours input[data-dept-id="Montage"]')).toHaveCount(0);
  await projects.locator("#npName").fill("Naam gewijzigd na verwijderen");
  await projects.locator("#npSave").click();
  await persist(page);
  const renamed = (await serverState(request)).state;
  expect(renamed.projects.byId[PROJECT].name).toBe("Naam gewijzigd na verwijderen");
  expect(retainedPlanning(renamed)).toEqual(before);

  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator("body")).toHaveAttribute("data-cws-ready", "true");
  expect(await activeNames(page)).toEqual(["Engineering"]);
  const gantt = await openModule(page, "gantt");
  await expect(gantt.locator('#deptSel option[value="Montage"]')).toHaveCount(0);
  await expect(gantt.getByRole("textbox", { name: "Taaknaam Montagetaak behouden", exact: true })).toHaveValue("Montagetaak behouden");
  await showGanttDepartmentColumn(gantt);
  const departmentName = "Afdeling voor Montagetaak behouden";
  const departmentSelect = gantt.locator(`select[aria-label="${departmentName}"]`);
  await expect(departmentSelect).toHaveValue("Montage");
  await expect(departmentSelect.locator('option[value="Montage"]')).toHaveText("Zonder afdeling");
  const departmentPicker = gantt.getByRole("button", { name: departmentName, exact: true });
  await expect(departmentPicker).toContainText("Zonder afdeling");
  await expect(departmentPicker).not.toContainText("Montage");
  await departmentPicker.click();
  await expect(gantt.getByRole("listbox", { name: departmentName, exact: true }).getByRole("option", { name: "Zonder afdeling", exact: true })).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Escape");
  expect(retainedPlanning((await serverState(request)).state)).toEqual(before);
});

test("lege afdelingenlijst blijft leeg en Excel-import vraagt eerst om een ingestelde afdeling", async ({ page, request }) => {
  await openPlanning(page);
  const dialog = await departmentSettings(page);
  await removeDepartment(page, dialog, "Montage");
  await removeDepartment(page, dialog, "Engineering");
  expect(await activeNames(page)).toEqual([]);
  const before = retainedPlanning((await serverState(request)).state);

  const gantt = await openModule(page, "gantt");
  await expect(gantt.locator("#deptSel option")).toHaveCount(1);
  await expect(gantt.getByRole("textbox", { name: "Taaknaam Montagetaak behouden", exact: true })).toHaveValue("Montagetaak behouden");
  const projects = await openModule(page, "projecten");
  await expect(projects.locator('th[data-key^="dept:"]')).toHaveCount(0);
  await persist(page);
  const beforeImport = await serverState(request);
  const imported = await page.evaluate(() => {
    try {
      const summary = CWS_ExcelImport.importRows([{
        nr: "TEST-IMPORT-DEPT", name: "Excel zonder nieuwe afdeling", client: "Testklant", status: "Te plannen",
        hours: 12, start: "07-12-2026", importKey: "test-department-no-auto-create", sourceRow: 2
      }], { fileName: "departments-test.xlsx", sheetName: "Projecten" });
      return { ok: true, summary };
    } catch (error) { return { ok: false, error: error.message }; }
  });
  expect(imported.ok).toBe(false);
  expect(imported.error).toContain("Engineering");
  expect(imported.error).toContain("Instellingen → Afdelingen");
  expect(await page.evaluate(() => CWS.getState().projects.order.length)).toBe(1);
  expect((await serverState(request)).version).toBe(beforeImport.version);
  expect(await activeNames(page)).toEqual([]);
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator("body")).toHaveAttribute("data-cws-ready", "true");
  expect(await activeNames(page)).toEqual([]);
  const reopened = await departmentSettings(page);
  await expect(reopened.locator("tbody tr")).toHaveCount(0);
  expect(await activeNames(page)).toEqual([]);
  expect(retainedPlanning((await serverState(request)).state)).toEqual(before);
});

test("geimporteerde fasen en onbekende afdelingreferenties maken geen afdelingsstam aan", async ({ page, request }) => {
  await openPlanning(page);
  const result = await page.evaluate(() => {
    const raw = JSON.parse(JSON.stringify(CWS.getState()));
    raw.settings.tables.departments.push({ id: "ImportedMaster", name: "Import-afdeling", code: "IMP", active: true });
    raw.departments.order.push("ImportedMaster");
    raw.departments.byId.ImportedMaster = { id: "ImportedMaster", name: "Import-afdeling", active: true };
    raw.tasks.byProject["department-project"].phases.push({
      id: "unexpected-phase", name: "Fase bronmodel 99", tasks: [
        { id: "unexpected-task", name: "Bronactiviteit", dept: "Bronafdeling", department: "Bronafdeling" }
      ]
    });
    raw.projects.byId["department-project"].deptHours.Bronafdeling = 3;
    raw.projects.deptHours.push({ projectId: "department-project", deptId: "Bronafdeling", hours: 3, note: "Onbekende bron behouden" });
    raw.resources.order.push("unmapped-resource");
    raw.resources.byId["unmapped-resource"] = { id: "unmapped-resource", name: "Bronresource", dept: "Onbekende ploeg" };
    raw.ganttV2.byProject["department-project"].rows.push({
      id: "unmapped-task", name: "Onbekende taak", type: "task", parent: "department-phase", level: 1,
      department: "Bronafdeling", hoursMode: "manual", manualHours: 3, hours: 3
    });
    raw.ganttV2.byProject["department-project"].sched["unmapped-task"] = {
      start: "2026-12-09", end: "2026-12-09", workdays: 1, explicitRange: true
    };
    const imported = CWS.recovery.importRawState(raw, "department-reference-browser-test");
    return { ok: imported.ok, errors: imported.errors || [] };
  });
  expect(result).toEqual({ ok: true, errors: [] });
  await persist(page);
  expect(await activeNames(page)).toEqual(["Engineering", "Montage"]);
  const saved = (await serverState(request)).state;
  expect(saved.settings.tables.departments.some(row => row.name === "Import-afdeling")).toBe(false);
  expect(saved.tasks.byProject[PROJECT].phases.some(phase => phase.name === "Fase bronmodel 99")).toBe(true);
  expect(saved.projects.deptHours.find(row => row.deptId === "Bronafdeling").hours).toBe(3);
  expect(saved.ganttV2.byProject[PROJECT].rows.find(row => row.id === "unmapped-task").department).toBe("Bronafdeling");
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator("body")).toHaveAttribute("data-cws-ready", "true");
  expect(await activeNames(page)).toEqual(["Engineering", "Montage"]);
  const projects = await openModule(page, "projecten");
  await expect(projects.locator('th[data-key="dept:Bronafdeling"]')).toHaveCount(0);
  const gantt = await openModule(page, "gantt");
  await expect(gantt.locator('#deptSel option[value="Bronafdeling"]')).toHaveCount(0);
  await expect(gantt.locator('#deptSel option[value="Onbekende ploeg"]')).toHaveCount(0);
});
