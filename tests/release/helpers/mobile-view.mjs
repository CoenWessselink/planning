import {expect} from '@playwright/test';

// Exercise the same entry point as an authorised planner on a phone.
export async function enableMobileEditing(page) {
  const root=page.locator('html');
  await expect(root).toHaveAttribute('data-mobile-mode','view');
  await expect.poll(()=>page.evaluate(()=>document.querySelector('#appFrame')?.contentWindow?.CWSMobileActions?.canEdit?.())).toBe(true);
  await page.locator('[data-mobile-action="currentMode"]').click();
  await page.locator('#mobileSheet [data-mobile-action="mode"]').click();
  await expect(root).toHaveAttribute('data-mobile-mode','edit');
  await expect(page.frameLocator('#appFrame').locator('html')).toHaveAttribute('data-mobile-mode','edit');
}

