import { test, expect } from '@playwright/test';
import { internalCompanyStorage } from '../helpers/internal-company.mjs';

test.use({ storageState: internalCompanyStorage });

for (const lang of ['nl', 'en', 'de']) {
  test('Projecten houdt de filterknop op elke schermmaat zichtbaar in ' + lang, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 900 });
    await page.goto('/index.html?app=projecten&lang=' + lang);
    await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app', 'projecten');
    const frame = page.frameLocator('#appFrame');
    const filter = frame.locator('#mobileFilterBtn');
    await expect(filter).toBeVisible();

    // Revisit the smallest width after multiple resizes so layout state is exercised.
    for (const width of [320, 375, 390, 360, 320]) {
      await page.setViewportSize({ width, height: 900 });
      const data = await filter.evaluate(async button => {
        await document.fonts.ready;
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const box = button.getBoundingClientRect();
        const field = document.getElementById('mobileProjectSearch').getBoundingClientRect();
        return {
          locale: document.documentElement.lang,
          screen: window.innerWidth, right: box.right, height: box.height,
          field: field.width, gap: box.left - field.right,
          clip: button.scrollWidth - button.clientWidth,
          hit: button.contains(document.elementFromPoint(box.x + box.width/2, box.y + box.height/2))
        };
      });
      expect(data.locale).toMatch(new RegExp('^' + lang));
      expect(data.hit).toBe(true);
      expect(data.right).toBeLessThanOrEqual(data.screen);
      expect(data.height).toBeGreaterThanOrEqual(44);
      expect(data.gap).toBeGreaterThanOrEqual(7);
      expect(data.field).toBeGreaterThan(100);
      expect(data.clip).toBeLessThanOrEqual(1);
    }
    await filter.click();
    await expect(frame.locator('#mobileStatusChips')).toBeInViewport();
  });
}
