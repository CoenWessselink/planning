import { test, expect } from '@playwright/test';
import { createHash, randomUUID } from 'node:crypto';
import { dayPlanningB0 } from '../helpers/dayplanning-fixture.mjs';

test.use({ locale: 'nl-NL', serviceWorkers: 'block', viewport: { width: 1600, height: 1000 } });

test('inspection return is single-use, expires and never confirms or releases work', async ({ context, page, request, baseURL }) => {
  const local = new URL(baseURL);
  expect(['localhost', '127.0.0.1', '[::1]']).toContain(local.hostname);
  const planning = 'https://app.cws-planning.com';
  const project = randomUUID(), weld = randomUUID();
  const link = 'https://app.weldinspectpro.com/projecten/' + project + '/lassen/' + weld + '/inspectie';
  const email = 'local-admin@cws.test';
  const headers = { Origin: local.origin, 'X-CWS-Local-User-Email': email };
  const created = await request.post('/api/platform', { headers,
    data: { name: 'Return fixture ' + randomUUID(), status: 'active', ownerEmail: email } });
  expect(created.status()).toBe(201);
  const { company } = await created.json();
  headers['X-CWS-Company'] = company.id;
  headers.Cookie = 'cws_company=' + company.id;
  const read = () => request.get('/api/state?payload=raw-state', { headers });
  const seed = dayPlanningB0();
  const assignment = state => state.planningAssignments.find(a => a.id === 'N03');
  assignment(seed).requirements = [{ id: 'vt', label: 'VT', type: 'weld-inspection', url: link, status: 'pending', critical: true }];
  const initial = await read();
  const saved = await request.put('/api/state', { headers, data: { state: seed, baseVersion: Number(initial.headers()['x-cws-version']) } });
  expect(saved.ok()).toBe(true);
  await context.addCookies([{ name: 'cws_company', value: company.id, url: planning }]);

  // Keep the real origin checks and browser channels. Only the inspection site
  // is a stub. Planning pages, scripts and state come from the loopback server.
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin + url.pathname === link)
      return route.fulfill({ contentType: 'text/html', body: '<title>Local inspection fixture</title>' });
    if (url.origin !== planning) return route.abort();
    const response = await request.fetch(local.origin + url.pathname + url.search, {
      method: req.method(), maxRedirects: 0, headers: { ...headers, 'Content-Type': req.headers()['content-type'] || 'application/json' },
      data: req.postDataBuffer() ?? undefined
    });
    await route.fulfill({ response });
  });

  await page.goto(planning + '/index.html?app=capaciteit-dagplanning&lang=nl');
  const board = page.frameLocator('#appFrame');
  await board.locator('.dp-block[data-assignment-id="N03"]').last().dblclick({ position: { x: 35, y: 18 } });
  const dialog = board.getByTestId('dp-assignment-dialog');
  const requirement = dialog.locator('[data-requirement-index]').first();
  const feedback = requirement.locator('[data-weld-feedback]');
  const open = requirement.getByRole('link', { name: 'Open in WeldInspectPro' });
  await expect(open).toHaveAttribute('href', link);
  const before = await read();

  async function begin() {
    const [tab] = await Promise.all([context.waitForEvent('page'), open.click()]);
    await tab.waitForURL(link + '#cws-planning=com.*');
    const ticket = new URL(tab.url()).hash.split('.')[1];
    expect(ticket).toMatch(/^[a-f0-9-]{36}$/);
    expect(await tab.evaluate(() => window.opener === null)).toBe(true);
    await expect(feedback).toHaveText('Wacht op terugmelding uit WeldInspectPro.');
    return { tab, ticket };
  }
  async function deliver({ tab, ticket }, outcome, weldId = weld) {
    const digest = createHash('sha256').update([ticket, project, weldId].join('/')).digest('hex');
    const path = planning + '/js/core/weld-return.html';
    // A full navigation ensures the actual return script processes each fragment.
    await tab.goto('about:blank');
    await tab.goto(path + '#' + digest + '.' + outcome);
    await expect(tab).toHaveURL(path);
    return tab.locator('[data-weld-result]');
  }
  const rejected = 'Open de oorspronkelijke planning om de terugmelding te controleren.';
  const first = await begin();
  await expect(await deliver(first, 'conform', randomUUID())).toHaveText(rejected);
  await expect(await deliver(first, 'unknown')).toHaveText(rejected);
  await expect(feedback).toHaveText('Wacht op terugmelding uit WeldInspectPro.');
  await expect(await deliver(first, 'conform')).toHaveText('Status getoond in Planning. Je kunt dit venster sluiten.');
  await expect(feedback).toContainText('Conform');
  await expect(requirement.locator('[name="r-status"]')).toHaveValue('pending');
  await expect(dialog.locator('[name="releaseStatus"]')).toHaveValue('concept');
  await expect(requirement.locator('[data-linked-source]')).toBeEmpty();
  await expect(await deliver(first, 'defect')).toHaveText(rejected);
  await expect(feedback).toContainText('Conform');

  await page.clock.install();
  const second = await begin();
  expect(second.ticket).not.toBe(first.ticket);
  await page.clock.fastForward(15 * 60 * 1000 + 1);
  await expect(feedback).toContainText('Terugmelding verlopen');
  await expect(await deliver(second, 'conform')).toHaveText(rejected);
  await expect(feedback).toContainText('Terugmelding verlopen');
  await expect(requirement.locator('[name="r-status"]')).toHaveValue('pending');
  await expect(dialog.locator('[name="releaseStatus"]')).toHaveValue('concept');
  const after = await read();
  expect(after.headers()['x-cws-version']).toBe(before.headers()['x-cws-version']);
  expect(assignment(await after.json())).toEqual(assignment(await before.json()));
});
