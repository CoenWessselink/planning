import { test, expect } from "@playwright/test";
import { DEFAULT_STATE_JSON } from "../../../functions/api/_shared.js";
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage});

const ORIGIN = (process.env.CWS_TEST_BASE_URL || "http://127.0.0.1:8788");
const LOCAL_USER = "local-admin@cws.test";
const HEADERS = { "X-CWS-Local-User-Email": LOCAL_USER, Origin: ORIGIN };

async function serverState(request) {
  const response = await request.get("/api/state?payload=raw-state", {
    headers: { ...HEADERS, "X-CWS-State-Response": "raw-state" }
  });
  expect(response.ok()).toBe(true);
  return { version: Number(response.headers()["x-cws-version"]), state: await response.json() };
}

async function seedPlanning(request) {
  const current = await serverState(request);
  const state = JSON.parse(DEFAULT_STATE_JSON);
  state.settings.tables.departments = [
    { id: "Engineering", name: "Engineering", code: "ENG", active: true },
    { id: "Productie", name: "Productie", code: "PROD", active: true }
  ];
  state.projects.order = ["conflict-a", "conflict-b"];
  for (const [index, id] of state.projects.order.entries()) {
    state.projects.byId[id] = {
      id, nr: `TEST-CONFLICT-${index + 1}`, name: `Basis ${index + 1}`,
      client: "Testklant", status: "Te plannen", needHours: 30,
      deptHours: { Engineering: 10, Productie: 20 }
    };
    state.projects.deptHours.push(
      { projectId: id, deptId: "Engineering", dept: "Engineering", hours: 10 },
      { projectId: id, deptId: "Productie", dept: "Productie", hours: 20 }
    );
  }
  const response = await request.put("/api/state", {
    headers: {
      ...HEADERS, "X-CWS-Destructive-Intent": "import",
      "X-CWS-Destructive-Confirm": String(current.version)
    },
    data: { baseVersion: current.version, state }
  });
  expect(response.ok()).toBe(true);
}

async function openPlanning(page) {
  await page.goto("/index.html?app=projecten", { waitUntil: "domcontentloaded" });
  await expect(page.locator("body")).toHaveAttribute("data-cws-ready", "true");
  expect(await page.evaluate(() => CWS.storageStatus.stateSource)).toBe("remote-d1");
}

async function recoveryStorageKeys(page) {
  const context = await page.evaluate(() => CWSCompany.get());
  expect(context?.email).toBeTruthy();
  expect(context?.companyId).toBeTruthy();
  const prefix = `cws.r05:${encodeURIComponent(context.email.trim().toLowerCase())}:${encodeURIComponent(context.companyId)}:`;
  return {
    stateKey: prefix + "state",
    conflictPrefix: prefix + "conflict-recovery:",
    database: "cws-conflict-recovery-v1:" + prefix
  };
}

async function peerPage(browser) {
  const context = await browser.newContext({ baseURL: ORIGIN, extraHTTPHeaders: HEADERS });
  const page = await context.newPage();
  await openPlanning(page);
  return { context, page };
}

async function changeProject(page, id, field, value) {
  return page.evaluate(async ({ id, field, value }) => {
    CWS.setState(state => { state.projects.byId[id][field] = value; }, { reason: "conflict-browser-test" });
    return CWS.persistNow("conflict-browser-test");
  }, { id, field, value });
}

async function expectConflict(page) {
  await expect.poll(() => page.evaluate(() => ({
    conflict: CWS.storageStatus.conflictActionRequired,
    pending: CWS.storageStatus.unsynced,
    saving: CWS.storageStatus.remoteSaveInFlight
  }))).toEqual({ conflict: true, pending: true, saving: false });
  await expect(page.locator("#storageWarning")).toBeVisible();
}

async function expectSynced(page) {
  await expect.poll(() => page.evaluate(() => ({
    pending: CWS.storageStatus.unsynced,
    conflict: CWS.storageStatus.conflictActionRequired,
    saving: CWS.storageStatus.remoteSaveInFlight,
    queued: CWS.storageStatus.remoteSaveQueued
  }))).toEqual({ pending: false, conflict: false, saving: false, queued: false });
}

async function holdNextStateRead(page) {
  let release;
  let captured;
  let used = false;
  const gate = new Promise(resolve => { release = resolve; });
  const started = new Promise(resolve => { captured = resolve; });
  const handler = async route => {
    if (used || route.request().method() !== "GET") return route.continue();
    used = true;
    // Capture a genuine server response, then delay delivery to the browser.
    const response = await route.fetch();
    captured();
    await gate;
    await route.fulfill({ response });
  };
  await page.route("**/api/state?*", handler);
  return {
    started, release,
    async close() { release(); await page.unroute("**/api/state?*", handler); }
  };
}

test.beforeEach(async ({ request }) => { await seedPlanning(request); });

test("onafhankelijke wijzigingen uit twee browsers blijven na automatisch samenvoegen en herladen bewaard", async ({ page, browser, request }) => {
  await openPlanning(page);
  const peer = await peerPage(browser);
  try {
    await changeProject(page, "conflict-a", "name", "Wijziging collega");
    await expectSynced(page);
    await changeProject(peer.page, "conflict-b", "name", "Mijn lokale wijziging");
    expect(await peer.page.evaluate(()=>CWS.storageStatus.conflictActionRequired)).toBe(false);
    await expectSynced(peer.page);
    const saved = await serverState(request);
    expect(saved.state.projects.byId["conflict-a"].name).toBe("Wijziging collega");
    expect(saved.state.projects.byId["conflict-b"].name).toBe("Mijn lokale wijziging");

    await peer.page.reload({ waitUntil: "domcontentloaded" });
    await expect(peer.page.locator("body")).toHaveAttribute("data-cws-ready", "true");
    expect(await peer.page.evaluate(() => [
      CWS.getState().projects.byId["conflict-a"].name,
      CWS.getState().projects.byId["conflict-b"].name
    ])).toEqual(["Wijziging collega", "Mijn lokale wijziging"]);
  } finally { await peer.context.close(); }
});

test("tegenstrijdige wijzigingen aan hetzelfde veld blijven geblokkeerd bij herhaalde retry", async ({ page, browser, request }) => {
  await openPlanning(page);
  const peer = await peerPage(browser);
  try {
    await changeProject(page, "conflict-a", "name", "Naam op server");
    await expectSynced(page);
    const failed = await changeProject(peer.page, "conflict-a", "name", "Mijn andere naam");
    expect(failed).toBe(false);
    await expectConflict(peer.page);
    const beforeRetry = await serverState(request);

    for (let attempt = 0; attempt < 2; attempt += 1) {
      expect(await peer.page.evaluate(() => CWS.retryRemoteSave("conflict-action-retry"))).toBe(false);
      await expectConflict(peer.page);
      const current = await serverState(request);
      expect(current.version).toBe(beforeRetry.version);
      expect(current.state.projects.byId["conflict-a"].name).toBe("Naam op server");
      expect(await peer.page.evaluate(() => CWS.getState().projects.byId["conflict-a"].name)).toBe("Mijn andere naam");
    }
  } finally { await peer.context.close(); }
});

test("echte urencellen van verschillende afdelingen worden samengevoegd met kloppende rijdata en totaal", async ({ page, browser, request }) => {
  await openPlanning(page);
  const peer = await peerPage(browser);
  try {
    const firstRow = page.frameLocator("#appFrame").locator("#rows tr").filter({ hasText: "TEST-CONFLICT-1" });
    const engineeringInput = firstRow.locator('[data-key="dept:Engineering"] input');
    await engineeringInput.fill("18");
    await engineeringInput.press("Tab");
    await expect.poll(async () => (await serverState(request)).state.projects.byId["conflict-a"].deptHours.Engineering).toBe(18);
    await expectSynced(page);

    const secondRow = peer.page.frameLocator("#appFrame").locator("#rows tr").filter({ hasText: "TEST-CONFLICT-1" });
    const productionInput = secondRow.locator('[data-key="dept:Productie"] input');
    await productionInput.fill("44");
    await productionInput.press("Tab");
    await expect.poll(async () => (await serverState(request)).state.projects.byId["conflict-a"].deptHours.Productie).toBe(44);
    await expectSynced(peer.page);

    const saved = await serverState(request);
    const project = saved.state.projects.byId["conflict-a"];
    expect(project.deptHours.Engineering).toBe(18);
    expect(project.deptHours.Productie).toBe(44);
    expect(project.needHours).toBe(62);
    const rows = saved.state.projects.deptHours.filter(row => row.projectId === "conflict-a");
    expect(rows.filter(row => (row.deptId || row.dept) === "Engineering").map(row => row.hours)).toEqual([18]);
    expect(rows.filter(row => (row.deptId || row.dept) === "Productie").map(row => row.hours)).toEqual([44]);
    await peer.page.reload({ waitUntil: "domcontentloaded" });
    await expect(peer.page.locator("body")).toHaveAttribute("data-cws-ready", "true");
    expect(await peer.page.evaluate(() => CWS.getState().projects.byId["conflict-a"].needHours)).toBe(62);
  } finally { await peer.context.close(); }
});

test("nieuwe mutatie tijdens opslaan blijft pending en persistNow wacht op de volledige wachtrij", async ({ page, request }) => {
  await openPlanning(page);
  let releaseFirst;
  let releaseSecond;
  let firstEntered;
  let secondEntered;
  const firstGate = new Promise(resolve => { releaseFirst = resolve; });
  const secondGate = new Promise(resolve => { releaseSecond = resolve; });
  const firstStarted = new Promise(resolve => { firstEntered = resolve; });
  const secondStarted = new Promise(resolve => { secondEntered = resolve; });
  let writes = 0;
  await page.route("**/api/state?*", async route => {
    if (route.request().method() !== "PUT") return route.continue();
    writes += 1;
    if (writes === 1) { firstEntered(); await firstGate; }
    if (writes === 2) { secondEntered(); await secondGate; }
    await route.continue();
  });
  try {
    await page.evaluate(() => {
      window.__conflictSaveResults = [];
      CWS.setState(state => { state.projects.byId["conflict-a"].name = "Eerste save"; });
      window.__conflictFirstSave = CWS.persistNow("first-held-save").then(result => {
        window.__conflictSaveResults.push({ writer: "first", result });
        return result;
      });
    });
    await firstStarted;
    await page.evaluate(() => {
      CWS.setState(state => { state.projects.byId["conflict-b"].name = "Tweede save"; });
      window.__conflictSecondSave = CWS.persistNow("second-queued-save").then(result => {
        window.__conflictSaveResults.push({ writer: "second", result });
        return result;
      });
    });
    expect(await page.evaluate(() => window.__conflictSaveResults)).toEqual([]);
    expect(await page.evaluate(() => CWS.storageStatus.unsynced)).toBe(true);
    releaseFirst();
    await secondStarted;
    expect(await page.evaluate(() => window.__conflictSaveResults)).toEqual([]);
    expect(await page.evaluate(() => CWS.storageStatus.unsynced)).toBe(true);
    const intermediate = await serverState(request);
    expect(intermediate.state.projects.byId["conflict-a"].name).toBe("Eerste save");
    expect(intermediate.state.projects.byId["conflict-b"].name).toBe("Basis 2");
    releaseSecond();
    expect(await page.evaluate(() => Promise.all([
      window.__conflictFirstSave, window.__conflictSecondSave
    ]))).toEqual([true, true]);
    await expectSynced(page);
    const completed = await serverState(request);
    expect(completed.state.projects.byId["conflict-a"].name).toBe("Eerste save");
    expect(completed.state.projects.byId["conflict-b"].name).toBe("Tweede save");
  } finally {
    releaseFirst();
    releaseSecond();
    await page.unrouteAll({ behavior: "wait" });
  }
});

test("409 voor destructieve bevestiging wordt geen misleidend versieconflict", async ({ page, request }) => {
  await openPlanning(page);
  await page.route("**/api/state?*", async route => {
    if (route.request().method() !== "PUT") return route.continue();
    await route.fulfill({
      status: 409, contentType: "application/json",
      body: JSON.stringify({
        ok: false, code: "DESTRUCTIVE_CONFIRM_REQUIRED",
        error: "Grote gegevensverwijdering is geblokkeerd zonder expliciete bevestiging."
      })
    });
  });
  const result = await changeProject(page, "conflict-a", "name", "Nog niet opgeslagen");
  expect(result).toBe(false);
  const status = await page.evaluate(() => ({
    pending: CWS.storageStatus.unsynced,
    conflict: CWS.storageStatus.conflictActionRequired,
    error: CWS.storageStatus.lastError
  }));
  expect(status.pending).toBe(true);
  expect(status.conflict).toBe(false);
  expect(status.error).toContain("Grote gegevensverwijdering");
  await expect(page.locator("#storageWarning")).not.toContainText("D1 conflict");
  expect((await serverState(request)).state.projects.byId["conflict-a"].name).toBe("Basis 1");
});

test("serverversie laden bewaart eerst de niet-opgeslagen wijziging in een herstelkopie", async ({ page, browser, request }) => {
  await openPlanning(page);
  const peer = await peerPage(browser);
  try {
    await changeProject(page, "conflict-a", "name", "Naam op server");
    await expectSynced(page);
    await changeProject(peer.page, "conflict-a", "name", "Naam in lokale herstelkopie");
    await expectConflict(peer.page);
    const beforeReload = await serverState(request);
    await peer.page.getByRole("button", { name: "Serverversie laden", exact: true }).click();
    await expect(peer.page.locator("body")).toHaveAttribute("data-cws-ready", "true");
    await expect.poll(() => peer.page.evaluate(() => CWS.getState().projects.byId["conflict-a"].name))
      .toBe("Naam op server");
    const backups = await peer.page.evaluate(() => Object.keys(localStorage)
      .filter(key => /conflict/i.test(key))
      .map(key => { try { return JSON.parse(localStorage.getItem(key)); } catch (_) { return null; } })
      .filter(Boolean));
    expect(backups.some(backup => backup.state?.projects?.byId?.["conflict-a"]?.name === "Naam in lokale herstelkopie")).toBe(true);
    expect((await serverState(request)).version).toBe(beforeReload.version);
  } finally { await peer.context.close(); }
});

test("serverversie laden wordt geweigerd als localStorage en IndexedDB de herstelkopie niet kunnen opslaan", async ({ page, browser }) => {
  await openPlanning(page);
  const peer = await peerPage(browser);
  try {
    await changeProject(page, "conflict-a", "name", "Naam op server");
    await expectSynced(page);
    await changeProject(peer.page, "conflict-a", "name", "Bewaar deze lokale naam");
    await expectConflict(peer.page);
    await peer.page.evaluate(() => {
      window.__conflictReloadSentinel = "same-document";
      Storage.prototype.setItem = function() { throw new DOMException("Test storage full", "QuotaExceededError"); };
      IDBFactory.prototype.open = function() { throw new DOMException("Test IndexedDB unavailable", "QuotaExceededError"); };
    });
    expect(await peer.page.evaluate(() => CWS.loadServerVersion())).toBe(false);
    expect(await peer.page.evaluate(() => window.__conflictReloadSentinel)).toBe("same-document");
    expect(await peer.page.evaluate(() => CWS.getState().projects.byId["conflict-a"].name)).toBe("Bewaar deze lokale naam");
    await expectConflict(peer.page);
  } finally { await peer.context.close(); }
});

test("IndexedDB bewaart de herstelkopie na reload wanneer localStorage vol is", async ({ page, browser, request }) => {
  await openPlanning(page);
  const peer = await peerPage(browser);
  try {
    await changeProject(page, "conflict-a", "name", "Naam op server");
    await expectSynced(page);
    await changeProject(peer.page, "conflict-a", "name", "Lokale naam in IndexedDB");
    await expectConflict(peer.page);
    const beforeReload = await serverState(request);
    const recoveryKeys = await recoveryStorageKeys(peer.page);
    await peer.page.evaluate(({ conflictPrefix }) => {
      const originalSetItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function(key, value) {
        if (String(key).startsWith(conflictPrefix)) {
          throw new DOMException("Test conflict backup exceeds localStorage quota", "QuotaExceededError");
        }
        return originalSetItem.call(this, key, value);
      };
    }, recoveryKeys);
    await Promise.all([
      peer.page.waitForEvent("framenavigated", frame => frame === peer.page.mainFrame()),
      peer.page.getByRole("button", { name: "Serverversie laden", exact: true }).click()
    ]);
    await expect(peer.page.locator("body")).toHaveAttribute("data-cws-ready", "true");
    expect(await peer.page.evaluate(() => CWS.getState().projects.byId["conflict-a"].name)).toBe("Naam op server");
    const backups = await peer.page.evaluate(async ({ database: databaseName }) => {
      const database = await new Promise((resolve, reject) => {
        const request = indexedDB.open(databaseName);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      try {
        return await new Promise((resolve, reject) => {
          const transaction = database.transaction("snapshots", "readonly");
          const request = transaction.objectStore("snapshots").getAll();
          request.onsuccess = () => resolve(request.result.map(record => ({ key: record.key, ...JSON.parse(record.raw) })));
          request.onerror = () => reject(request.error);
        });
      } finally { database.close(); }
    }, recoveryKeys);
    expect(backups.some(backup => String(backup.key).startsWith(recoveryKeys.conflictPrefix) &&
      backup.state?.projects?.byId?.["conflict-a"]?.name === "Lokale naam in IndexedDB")).toBe(true);
    expect((await serverState(request)).version).toBe(beforeReload.version);
  } finally { await peer.context.close(); }
});

// A failed automatic comparison must leave the manual recovery flow usable.
async function interruptComparison(page){
  await page.route("**/api/state?payload=raw-state*",route=>route.fulfill({status:503,json:{error:"Offline tijdens vergelijken"}}),{times:1});
}

test("wijziging tijdens de tweede IndexedDB-herstelkopie gaat mee in de uiteindelijke merge", async ({ page, browser, request }) => {
  await openPlanning(page);
  const peer = await peerPage(browser);
  try {
    await changeProject(page, "conflict-a", "name", "Wijziging collega");
    await expectSynced(page);
    await interruptComparison(peer.page);
    await changeProject(peer.page, "conflict-b", "name", "Mijn lokale wijziging");
    await expectConflict(peer.page);
    const recoveryKeys = await recoveryStorageKeys(peer.page);
    await peer.page.evaluate(({ conflictPrefix, database }) => {
      const originalSetItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function(key, value) {
        if (String(key).startsWith(conflictPrefix)) {
          throw new DOMException("Test backup localStorage full", "QuotaExceededError");
        }
        return originalSetItem.call(this, key, value);
      };
      const originalOpen = IDBFactory.prototype.open;
      let opens = 0;
      IDBFactory.prototype.open = function(...args) {
        const request = originalOpen.apply(this, args);
        if (args[0] === database && ++opens === 2) {
          // Keep the genuine IndexedDB request, but delay the app's success
          // callback to simulate slow storage at the final pre-merge backup.
          request.addEventListener("success", event => {
            event.stopImmediatePropagation();
            window.__conflictIdbWriteHeld = true;
            window.__releaseConflictIdbWrite = () => request.onsuccess.call(request, event);
          }, { once: true });
        }
        return request;
      };
      window.__conflictIdbRetry = CWS.retryRemoteSave("conflict-action-retry");
    }, recoveryKeys);
    await expect.poll(() => peer.page.evaluate(() => Boolean(window.__conflictIdbWriteHeld))).toBe(true);
    await peer.page.evaluate(() => {
      CWS.setState(state => { state.projects.byId["conflict-b"].client = "Ingevoerd tijdens IndexedDB-backup"; });
      window.__releaseConflictIdbWrite();
    });
    expect(await peer.page.evaluate(() => window.__conflictIdbRetry)).toBe(true);
    await expectSynced(peer.page);
    const saved = await serverState(request);
    expect(saved.state.projects.byId["conflict-a"].name).toBe("Wijziging collega");
    expect(saved.state.projects.byId["conflict-b"].name).toBe("Mijn lokale wijziging");
    expect(saved.state.projects.byId["conflict-b"].client).toBe("Ingevoerd tijdens IndexedDB-backup");
    expect(await peer.page.evaluate(() => CWS.storageStatus.conflictBackupStore)).toBe("indexedDB");
  } finally { await peer.context.close(); }
});

test("wijzigingen tijdens het ophalen van de serverversie blijven behouden bij samenvoegen", async ({ page, browser, request }) => {
  await openPlanning(page);
  const peer = await peerPage(browser);
  let heldRead;
  try {
    await changeProject(page, "conflict-a", "name", "Wijziging collega");
    await expectSynced(page);
    await interruptComparison(peer.page);
    await changeProject(peer.page, "conflict-b", "name", "Mijn eerdere wijziging");
    await expectConflict(peer.page);
    heldRead = await holdNextStateRead(peer.page);
    await peer.page.evaluate(() => {
      window.__conflictDelayedRetry = CWS.retryRemoteSave("conflict-action-retry");
    });
    await heldRead.started;
    await peer.page.evaluate(() => {
      CWS.setState(state => { state.projects.byId["conflict-b"].client = "Ingevoerd tijdens ophalen"; });
    });
    expect(await peer.page.evaluate(() => CWS.storageStatus.unsynced)).toBe(true);
    heldRead.release();
    expect(await peer.page.evaluate(() => window.__conflictDelayedRetry)).toBe(true);
    await expectSynced(peer.page);
    const saved = await serverState(request);
    expect(saved.state.projects.byId["conflict-a"].name).toBe("Wijziging collega");
    expect(saved.state.projects.byId["conflict-b"].name).toBe("Mijn eerdere wijziging");
    expect(saved.state.projects.byId["conflict-b"].client).toBe("Ingevoerd tijdens ophalen");
  } finally {
    if (heldRead) await heldRead.close();
    await peer.context.close();
  }
});

test("nieuwe serversave tussen vergelijken en opslaan blijft door CAS beschermd en kan opnieuw worden samengevoegd", async ({ page, browser, request }) => {
  await openPlanning(page);
  const peer = await peerPage(browser);
  let heldRead;
  try {
    await changeProject(page, "conflict-a", "name", "Eerste serverwijziging");
    await expectSynced(page);
    await interruptComparison(peer.page);
    await changeProject(peer.page, "conflict-b", "name", "Mijn lokale wijziging");
    await expectConflict(peer.page);
    heldRead = await holdNextStateRead(peer.page);
    await peer.page.evaluate(() => {
      window.__conflictRacingRetry = CWS.retryRemoteSave("conflict-action-retry");
    });
    await heldRead.started;
    await changeProject(page, "conflict-a", "client", "Nieuwere serverwijziging");
    await expectSynced(page);
    const newest = await serverState(request);
    heldRead.release();
    expect(await peer.page.evaluate(() => window.__conflictRacingRetry)).toBe(false);
    await expectConflict(peer.page);
    const protectedState = await serverState(request);
    expect(protectedState.version).toBe(newest.version);
    expect(protectedState.state.projects.byId["conflict-a"].client).toBe("Nieuwere serverwijziging");
    expect(protectedState.state.projects.byId["conflict-b"].name).toBe("Basis 2");
    expect(await peer.page.evaluate(() => CWS.getState().projects.byId["conflict-b"].name)).toBe("Mijn lokale wijziging");

    expect(await peer.page.evaluate(() => CWS.retryRemoteSave("conflict-action-retry"))).toBe(true);
    await expectSynced(peer.page);
    const saved = await serverState(request);
    expect(saved.state.projects.byId["conflict-a"].name).toBe("Eerste serverwijziging");
    expect(saved.state.projects.byId["conflict-a"].client).toBe("Nieuwere serverwijziging");
    expect(saved.state.projects.byId["conflict-b"].name).toBe("Mijn lokale wijziging");
  } finally {
    if (heldRead) await heldRead.close();
    await peer.context.close();
  }
});

for (const status of [409, 500]) {
  test(`uitgestelde mutatie blijft lokaal bewaard bij directe flush met HTTP ${status}`, async ({ page, request }) => {
    await openPlanning(page);
    const before = await serverState(request);
    await page.route("**/api/state?*", async route => {
      if (route.request().method() !== "PUT") return route.continue();
      await route.fulfill({
        status, contentType: "application/json",
        body: JSON.stringify({
          ok: false,
          code: status === 409 ? "STATE_VERSION_CONFLICT" : "D1_TEST_UNAVAILABLE",
          currentVersion: status === 409 ? before.version + 1 : undefined,
          error: status === 409 ? "State is gewijzigd door een andere gebruiker." : "D1 tijdelijk niet bereikbaar."
        })
      });
    });
    const recoveryKeys = await recoveryStorageKeys(page);
    const result = await page.evaluate(async ({ stateKey }) => {
      const mutation = CWS.mutate("deferred-browser-test", { deferPersistence: true }, state => {
        state.projects.byId["conflict-a"].name = "Uitgestelde wijziging veilig bewaren";
      });
      const saved = await CWS.persistNow("direct-gantt-bridge:deferred-browser-test");
      const local = JSON.parse(localStorage.getItem(stateKey));
      return {
        mutationOk: mutation.ok, saved,
        localName: local?.projects?.byId?.["conflict-a"]?.name,
        pending: CWS.storageStatus.unsynced
      };
    }, recoveryKeys);
    expect(result).toEqual({
      mutationOk: true, saved: false, pending: true,
      localName: "Uitgestelde wijziging veilig bewaren"
    });
    const server = await serverState(request);
    expect(server.version).toBe(before.version);
    expect(server.state.projects.byId["conflict-a"].name).toBe("Basis 1");
  });
}
