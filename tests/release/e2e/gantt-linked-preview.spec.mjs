import { test, expect } from "@playwright/test";
import path from "node:path";
import { buildDemo } from "../../../scripts/build-demo.mjs";

test("Gantt previews linked dates without writing until release", async ({ page }, testInfo) => {
  const output = testInfo.outputPath("isolated-demo");
  await buildDemo({ output });
  await page.setViewportSize({ width:1540, height:900 });
  await page.clock.install({ time:new Date("2026-12-10T12:00:00Z") });
  const origin = "http://127.0.0.1:8363";
  await page.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin || route.request().method() !== "GET") return route.abort();
    if (url.pathname === "/api/demo/session") return route.fulfill({ json:{ ok:true,
      session:{ id:"preview-only", selectedSector:"staalbouwer", expiresAt:"2026-12-15T12:00:00Z" } } });
    const target = path.resolve(output, "." + url.pathname + (url.pathname.endsWith("/") ? "index.html" : ""));
    if (!target.startsWith(output + path.sep)) return route.abort();
    return route.fulfill({ path:target });
  });
  await page.goto(origin + "/app/?app=gantt&sector=staalbouwer");
  const frame = page.frameLocator("iframe").first();
  const bar = frame.locator('.bar[data-id="ST-DEMO-1-T3"]');
  const panel = frame.locator("#linkedPreview");
  const schedule = () => page.evaluate(() => window.CWS.getState().ganttV2.byProject["ST-DEMO-1"].sched);
  await expect(page.locator("body")).toHaveAttribute("data-cws-ready","true");
  await expect(bar).toBeVisible();
  await bar.evaluate(async element => { await element.ownerDocument.fonts.ready; });
  const initial = await schedule();
  // The demo banner and progress summary can leave T3 below the scroll pane.
  // A bounding box alone does not mean the centre can receive a pointer event.
  // Use the real target again after Undo, which can replace the whole bar.
  async function measure(target) {
    await target.hover();
    await expect(target).toBeInViewport();
    await expect.poll(() => target.evaluate(element => {
      const box = element.getBoundingClientRect();
      return element.contains(element.ownerDocument.elementFromPoint(
        box.left + box.width/2, box.top + box.height/2
      ));
    })).toBe(true);
    return target.boundingBox();
  }
  const day = (await measure(bar)).width / 5;
  async function hold(target, delta) {
    const {x,y,width,height} = await measure(target);
    await page.mouse.move(x+width/2,y+height/2);
    await expect.poll(() => target.evaluate(element => element.matches(":hover"))).toBe(true);
    await page.mouse.down();
    await page.mouse.move(x+width/2+delta,y+height/2,{steps:9});
    await expect(panel).toBeVisible();
    expect(await schedule()).toEqual(initial);
  }
  await hold(bar,4*day);
  await expect(panel).toContainText("Constructie monteren");
  await expect(panel.locator("time")).toHaveText(["18-12-2026","23-12-2026"]);
  await expect(frame.locator('#dragInfoR03')).toBeVisible();
  await expect(frame.locator('#dragInfoR03')).not.toContainText('undefined');
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(frame.locator('#dragInfoR03')).toHaveCount(0);
  await expect(panel).toBeHidden();
  expect(await schedule()).toEqual(initial);

  await page.clock.fastForward(500);
  await hold(bar,-2*day);
  await expect(panel).toHaveAttribute("data-blocked","false");
  await expect(panel).toHaveAttribute("data-warning","true");
  await expect(panel).toContainText(/04-12-2026.+voorganger.+07-12-2026.+Laat los/);
  await page.mouse.up();
  await expect(panel).toBeHidden();
  await expect(frame.locator("#toast.show")).toContainText(/04-12-2026.+voorganger.+07-12-2026.+Wijziging toegepast/);
  expect((await schedule())["ST-DEMO-1-T3"].start).toBe("2026-12-04");
  expect((await schedule())["ST-DEMO-1-T4"]).toEqual(initial["ST-DEMO-1-T4"]);
  await page.locator("#globalUndo").click();
  await expect.poll(schedule).toEqual(initial);

  await hold(bar.locator(".handle.right"),3*day);
  const expectedStart = await panel.locator("time").first().getAttribute("datetime");
  await page.mouse.up();
  await expect(panel).toBeHidden();
  await expect.poll(async () => (await schedule())["ST-DEMO-1-T4"].start).toBe(expectedStart);
  await page.locator("#globalUndo").click();
  await expect.poll(schedule).toEqual(initial);

  await frame.locator(".r02-row-select").nth(5).click();
  await frame.locator(".r02-row-select").nth(7).click();
  await hold(bar,4*day);
  await expect(panel).toContainText("Montage gereed");
  await expect(panel).not.toContainText("Constructie monteren");
  await page.mouse.up();
  await expect(panel).toBeHidden();
  await expect.poll(async () => (await schedule())["ST-DEMO-1-M1"].start).toBe("2026-12-23");
});
