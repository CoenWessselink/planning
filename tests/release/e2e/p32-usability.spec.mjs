import {openPlanboardMore} from '../helpers/planboard-more.mjs';
import {test, expect} from '@playwright/test';
import {openPracticeBoard} from '../helpers/p32-planboard.mjs';

test.use({viewport: {width: 1440, height: 1000}});

test('P32: resolve 12 h on an 8 h roster by rescheduling 4 h, keeping all 100 h after reload', async ({page, context, baseURL}, info) => {
  const {frame, read} = await openPracticeBoard({page, context, baseURL});
  const button = name => frame.getByRole('button', {name, exact: true});
  const control = frame.getByRole('button', {name: /Voorbeeldhal .*Maatcontrole.*08:00–12:00.*Sam/});
  const weld = frame.getByRole('button', {name: /Voorbeeldhal .*Lassen.*08:00–16:00.*Sam/});
  const dialog = frame.getByRole('dialog', {name: 'Werkpakket wijzigen'});
  const metrics = frame.locator('.dp-metrics');
  const capture = async name => info.attach(name, {body: await page.screenshot(), contentType: 'image/png'});

  async function day(heading, planned, free) {
    await expect(frame.getByRole('heading', {name: heading})).toBeVisible();
    for (const label of ['Sam', 'Beschikbaar 8 mensuren', 'Ingepland ' + planned + ' mensuren', 'Vrij ' + free + ' mensuren']) {
      await expect(metrics.getByText(label, {exact: true})).toBeInViewport();
    }
  }
  async function allHours() {
    const more = await openPlanboardMore(frame);
    await button('Dag · 4 weken').click();
    await more.click();
    await expect(more).toHaveAttribute('aria-expanded', 'false');
    await expect(metrics.getByText('Ingepland 100 mensuren', {exact: true})).toBeInViewport();
    await expect(metrics).toContainText('13 dagboekingen zichtbaar');
  }

  await test.step('Identify the overload and check the four-week total before changing anything', async () => {
    await day(/ma 7 december 2026/, 12, -4);
    await expect(control).toBeInViewport();
    await expect(control).toHaveAccessibleName(/Bewuste overboeking/);
    await expect(weld).toBeInViewport();
    await capture('01-maandag-voor');
    await allHours();
    const more = await openPlanboardMore(frame);
    await button('Uurdetail').click();
    await more.click();
    await expect(more).toHaveAttribute('aria-expanded', 'false');
    await day(/ma 7 december 2026/, 12, -4);
  });
  const before = await read();

  await test.step('Use only the visible edit form to reschedule Maatcontrole', async () => {
    await control.dblclick();
    await expect(dialog.getByText(/^Bewuste overboeking ·/)).toBeVisible();
    await expect(dialog.getByLabel('Benodigde mensuren', {exact: true})).toHaveValue('4');
    const date = dialog.getByLabel('Datum', {exact: true});
    await expect(date).toHaveValue('2026-12-07');
    await date.fill('2026-12-08');
    await expect(dialog.getByText(/^Eerdere overboeking ·/)).toBeVisible();
    await dialog.getByRole('button', {name: 'Opslaan', exact: true}).click();
    await expect(dialog).toBeHidden();
    await day(/ma 7 december 2026/, 8, 0);
    await expect(weld).toBeVisible();
    await expect(control).toHaveCount(0);
    await capture('02-maandag-na');
  });

  await test.step('Reload and verify the source, destination and total on screen', async () => {
    await page.reload({waitUntil: 'domcontentloaded'});
    await day(/ma 7 december 2026/, 8, 0);
    await expect(weld).toBeVisible();
    await expect(control).toHaveCount(0);
    await button('Volgende periode').click();
    await day(/di 8 december 2026/, 4, 4);
    await expect(control).toBeInViewport();
    await expect(weld).toHaveCount(0);
    await expect(control).not.toHaveAccessibleName(/overboeking/i);
    await expect(control).not.toHaveClass(/has-attention/);
    await capture('03-dinsdag-na');
    await control.dblclick();
    const history = dialog.getByText(/^Eerdere overboeking ·/);
    await expect(history).toContainText('Tijdelijke overlap in fictieve oefenplanning.');
    await expect(history).toContainText('local-admin@cws.test');
    await expect(dialog.getByText(/^Bewuste overboeking ·/)).toHaveCount(0);
    await dialog.getByRole('button', {name: 'Sluiten', exact: true}).click();
    await button('Vorige periode').click();
    await allHours();
    await capture('04-vier-weken-na');
  });

  // Independent readback. A matching budget does not prove that booked hours survived.
  const after = await read();
  const otherBookings = state => state.planningAssignments.filter(row => row.id !== 'CONTROL');
  expect(otherBookings(after)).toEqual(otherBookings(before));
  expect(after.planningAssignments).toHaveLength(13);
  expect(after.planningAssignments.find(row => row.id === 'CONTROL')).toMatchObject({
    date: '2026-12-08', projectId: 'HAL', departmentId: 'PR', employeeIds: ['SAM'],
    title: 'Maatcontrole', startTime: '08:00', endTime: '12:00', hours: 4
  });
  expect(after.planningAssignments.reduce((sum, row) => sum + row.hours, 0)).toBe(100);
  expect(after.planningAssignments.find(row => row.id === 'CONTROL').overbooking)
    .toEqual(before.planningAssignments.find(row => row.id === 'CONTROL').overbooking);
  expect(after.projects.deptHours).toEqual(before.projects.deptHours);
  expect(after.projects.deptHours).toMatchObject([{projectId: 'HAL', deptId: 'PR', hours: 100}]);
});

for (const [language, dateLabel, active, past, confirm, close] of [
  ['nl', 'Datum', 'Bewuste overboeking', 'Eerdere overboeking', 'Overboeking bevestigen', 'Sluiten'],
  ['en', 'Date', 'Acknowledged overbooking', 'Previous overbooking', 'Confirm overbooking', 'Close'],
  ['de', 'Datum', 'Bestätigte Überbuchung', 'Frühere Überbuchung', 'Überbuchung bestätigen', 'Schließen']
]) {
  test('P32: prior approval cannot cover another day, and cancelling leaves the conflict intact · ' + language, async ({page, context, baseURL}) => {
    const {frame, read} = await openPracticeBoard({page, context, baseURL}, language);
    const control = frame.getByRole('button', {name: /Voorbeeldhal .*Maatcontrole/});
    const dialog = frame.getByRole('dialog');
    const acknowledge = dialog.getByRole('button', {name: confirm, exact: true});
    const before = await read();
    await expect(control).toHaveAccessibleName(new RegExp(active));
    await control.dblclick();
    const date = dialog.getByLabel(dateLabel, {exact: true});
    await expect(dialog.getByText(active + ' ·')).toBeVisible();
    await date.fill('2026-12-08');
    await expect(dialog.getByText(past + ' ·')).toBeVisible();
    await expect(acknowledge).toBeHidden();
    // Wednesday already has an eight-hour shift and needs its own acknowledgement.
    await date.fill('2026-12-09');
    await expect(dialog.getByText(past + ' ·')).toBeVisible();
    await expect(acknowledge).toBeVisible();
    await date.fill('2026-12-07');
    await expect(dialog.getByText(active + ' ·')).toBeVisible();
    await expect(acknowledge).toBeHidden();
    await date.fill('2026-12-08');
    await dialog.getByRole('button', {name: close, exact: true}).click();
    await expect(dialog).toBeHidden();
    await expect(control).toHaveAccessibleName(new RegExp(active));
    expect((await read()).planningAssignments).toEqual(before.planningAssignments);
  });
}
