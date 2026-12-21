import { test, expect } from "@playwright/test";
import { internalCompanyStorage } from '../helpers/internal-company.mjs';

test.use({ storageState: internalCompanyStorage });

async function open(page) {
  await page.goto("/index.html?app=projecten", { waitUntil:"domcontentloaded" });
  await expect(page.locator("body")).toHaveAttribute("data-cws-ready", "true");
  await expect(page.locator("#appFrame")).toHaveAttribute("data-loaded-app", "projecten");
}

test("R02 Apps blijft compact en navigeert met zoeken en focusherstel", async ({ page }) => {
  await page.setViewportSize({ width:1440, height:1000 });
  await open(page);
  await page.locator("#openApps").click();
  await expect(page.locator("#appsSearch")).toBeFocused();
  await expect(page.locator("#appsGrid .app-card")).toHaveCount(18);
  await expect(page.locator('#appsGrid [data-app-id="capaciteit-dagplanning"]')).toBeVisible();
  await expect(page.locator('#appsGrid [data-app-id="projecten"]')).toHaveAttribute("aria-current", "page");
  const layout=await page.locator("#appsBackdrop").evaluate(el => {
    const modal=el.querySelector(".apps-modal").getBoundingClientRect();
    const close=el.querySelector("#closeApps"), card=el.querySelector(".app-card");
    return { top:modal.top, bottom:modal.bottom, height:innerHeight,
      cardHeight:card.getBoundingClientRect().height, direction:getComputedStyle(card).flexDirection,
      titleColor:getComputedStyle(el.querySelector("#appsMenuTitle")).color,
      closeOverflow:close.scrollWidth-close.clientWidth };
  });
  expect(layout.top).toBeGreaterThanOrEqual(48);
  expect(layout.bottom).toBeLessThanOrEqual(layout.height);
  expect(layout.cardHeight).toBe(36);
  expect(layout.direction).toBe("row");
  expect(layout.titleColor).toBe("rgb(20, 43, 68)");
  expect(layout.closeOverflow).toBeLessThanOrEqual(1);
  await page.locator("#appsSearch").fill("capaciteit");
  await expect(page.locator("#appsGrid .app-card")).toHaveCount(1);
  await page.locator('#appsGrid [data-app-id="capaciteit"]').click();
  await expect(page.locator("#appsBackdrop")).not.toHaveClass(/show/);
  await expect(page.locator("#appFrame")).toHaveAttribute("data-loaded-app", "capaciteit");
  await page.locator("#openApps").click();
  await expect(page.locator('#appsGrid [data-app-id="capaciteit"]')).toHaveAttribute("aria-current", "page");
  await page.locator("#appsSearch").fill("geen-bestaande-app");
  await expect(page.locator(".apps-empty")).toContainText("Geen apps gevonden");
  await page.keyboard.press("Escape");
  await expect(page.locator("#openApps")).toBeFocused();
});

test("R02 mobiele Meer gebruikt alle apps en één actieve navigatiebestemming", async ({ page }) => {
  await page.setViewportSize({ width:390, height:844 });
  await open(page);
  await expect(page.locator('html')).toHaveAttribute('data-mobile-mode','view');
  const menu=page.locator('#mobileTop [data-mobile-action=navigation]');
  const sheet=page.locator('#mobileSheet'),apps=sheet.locator('[data-mobile-action=apps]');
  await menu.click();
  await expect(sheet.locator('[aria-current=page]')).toHaveCount(1);
  await expect(sheet.locator('[data-destination=projecten]')).toHaveAttribute('aria-current','page');
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();
  await menu.click();
  await apps.click();
  await expect(page.locator("#appsSearch")).toBeFocused();
  await expect(page.locator("#appsGrid .app-card")).toHaveCount(18);
  for(const id of ["capaciteit-dagplanning", "projectplanning", "transport", "preflight"])
    await expect(page.locator(`#appsGrid [data-app-id="${id}"]`)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await menu.click();
  await apps.click();
  await page.locator('#appsGrid [data-app-id="transport"]').click();
  await expect(page.locator("#appFrame")).toHaveAttribute("data-loaded-app", "transport");
  const nav=page.locator("#mobileBottomNav"),more=nav.locator('[data-mobile-app="more"]');
  await expect(nav.locator("button")).toHaveCount(5);
  await expect(more).toHaveAttribute("aria-current", "page");
  await expect(nav.locator("button.active")).toHaveCount(1);
  const targets=await nav.locator("button").evaluateAll(nodes => nodes.map(el => ({
    height:el.getBoundingClientRect().height, y:el.getBoundingClientRect().y,
    transform:getComputedStyle(el).transform
  })));
  expect(targets.every(t => t.height === 55 && t.transform === "none")).toBe(true);
  expect(new Set(targets.map(t => t.y)).size).toBe(1);
  expect(targets[0].y).toBeLessThan(80);
  expect(await page.locator("#openApps").evaluate(el => getComputedStyle(el,"::after").content)).toBe("none");
});

test("R02 korte viewport houdt dialoogtitel en acties buiten het scrollende inhoudsvlak", async ({ page }) => {
  await page.setViewportSize({ width:640, height:360 });
  await open(page);
  await expect(page.locator('html')).toHaveAttribute('data-mobile-landscape','');
  await page.locator('#mobileGrip').click();
  await page.locator('#mobileDock [data-mobile-action=more]').click();
  await page.locator('#mobileSheet [data-mobile-action=nav]').click();
  await page.locator('#mobileSheet [data-mobile-action=help]').click();
  await expect(page.locator(".cws-modal")).toBeVisible();
  const layout=await page.locator(".cws-modal").evaluate(el => {
    const modal=el.getBoundingClientRect(), footer=el.querySelector(".cws-modal-ftr").getBoundingClientRect(), body=el.querySelector(".cws-modal-body");
    return { top:modal.top, right:modal.right, bottom:modal.bottom, footerBottom:footer.bottom,
      width:innerWidth, height:innerHeight, bodyClient:body.clientHeight, bodyScroll:body.scrollHeight };
  });
  expect(layout.top).toBeGreaterThanOrEqual(0);
  expect(layout.right).toBeLessThanOrEqual(layout.width);
  expect(layout.bottom).toBeLessThanOrEqual(layout.height);
  expect(layout.footerBottom).toBeLessThanOrEqual(layout.height);
  expect(layout.bodyScroll).toBeGreaterThan(layout.bodyClient);
  await expect(page.locator(".cws-modal-ftr").getByRole("button", { name:"Sluiten" })).toBeVisible();
  await page.locator('.cws-modal-hdr').getByRole('button',{name:'Sluiten',exact:true}).click();
  await expect(page.locator(".cws-modal")).toHaveCount(0);
  await expect(page.locator('#mobileDock [data-mobile-action=more]')).toBeFocused();
});
