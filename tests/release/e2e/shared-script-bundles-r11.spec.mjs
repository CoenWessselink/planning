import {test, expect} from '@playwright/test';
import {openPracticeBoard} from '../helpers/p32-planboard.mjs';

test('A24 shared script URLs keep separate UI and models on a bookmarked planboard', async ({page, context, baseURL}) => {
  const {frame} = await openPracticeBoard({page, context, baseURL});
  await expect(frame.getByTestId('dayplanning-board')).toHaveAttribute('data-ready', 'true');
  await page.goto('/layers/laag14_afdelingsplanning.html?app=capaciteit-dagplanning&lang=nl', {waitUntil:'commit'});
  await page.waitForURL(/\/index\.html\?app=capaciteit-dagplanning/);
  await expect(frame.getByTestId('dayplanning-board')).toHaveAttribute('data-ready', 'true');
  const result = await page.evaluate(() => {
    const child = document.getElementById('appFrame').contentWindow;
    const scriptUrls = doc => [...doc.scripts].map(script => script.src).filter(url => /\/js\/core\/cws-bundle-[a-f0-9]{20}\.js$/.test(url));
    const childUrls = scriptUrls(child.document);
    return {
      shared:scriptUrls(document).filter(url => childUrls.includes(url)),
      isolated:['UI', 'CWS_DayPlanningModel', 'CWSPlanboardTeams', 'CWSPlanboardStaffing'].every(name =>
        !!window[name] && !!child[name] && window[name] !== child[name])
    };
  });
  expect(result.shared.length).toBeGreaterThanOrEqual(2);
  expect(result.isolated).toBe(true);
});
