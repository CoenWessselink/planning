import { expect } from '@playwright/test';

/** Use the visible app chooser, including when desktop shortcuts collapse.
 * Callers assert whether the route changes or an input guard keeps it in place.
 */
export async function selectApp(page, appId) {
  const openButton = page.locator('#openApps');
  await expect(openButton).toBeVisible();
  await openButton.click();
  const menu = page.locator('#appsBackdrop');
  await expect(menu).toBeVisible();
  const app = menu.locator(`#appsGrid [data-app-id="${appId}"]`);
  await expect(app).toBeVisible();
  await app.click();
  await expect(menu).not.toHaveClass(/show/);
}
