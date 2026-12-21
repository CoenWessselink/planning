import { test, expect } from '@playwright/test';

async function openTrial({ page, context, request, baseURL }, options = {}) {
  const origin = new URL(baseURL).origin;
  expect(new URL(origin).hostname).toBe('127.0.0.1');
  const email = 'expiry-' + crypto.randomUUID() + '@example.test';
  const registration = await request.post('/api/companies', {
    headers: { 'X-CWS-Local-User-Email': email, Origin: origin },
    data: { action: 'create', requestId: crypto.randomUUID(), name: 'Local trial', startTrial: true, starterDemo: true }
  });
  expect(registration.status()).toBe(201);
  const { company } = await registration.json();
  await context.setExtraHTTPHeaders({ 'X-CWS-Local-User-Email': email });
  expect((await context.request.post('/api/companies', {
    headers: { Origin: origin }, data: { action: 'select', companyId: company.id }
  })).ok()).toBe(true);
  const ends = Date.now() + 4500;
  async function setEnd(deadline) {
    const change = await request.patch('/api/platform', {
      headers: { 'X-CWS-Local-User-Email': 'local-admin@cws.test', Origin: origin },
      data: { companyId: company.id, trial: {
        startsAt: new Date(ends - 14 * 86400000).toISOString(),
        endsAt: new Date(deadline).toISOString(), reason: 'Local test of trial renewal'
      } }
    });
    expect(change.ok()).toBe(true);
  }
  await setEnd(ends);
  let queries = 0, armed = false;
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/api/identity' && armed) {
      queries++;
      if (options.offline && queries === 1) return route.abort('connectionfailed');
      if (options.paid) {
        const response = await route.fetch();
        const json = await response.json();
        json.company.accessUntil = new Date(ends + 86400000).toISOString();
        json.company.billingStatus = 'active';
        return route.fulfill({ response, json });
      }
    }
    await route.continue();
  });
  await page.goto('/index.html?app=projecten&lang=nl');
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  await expect(page.locator('#customerTrialStatus')).toHaveAttribute('data-trial-state','active');
  await page.evaluate(() => {
    const form = document.createElement('form');
    const field = document.createElement('input');
    field.id = 'draftText';
    form.append(field);
    document.body.append(form);
    window.CWSFormDrafts.watch(form, { type: 'local-trial-test' });
    field.value = 'nog niet opgeslagen';
    field.dispatchEvent(new Event('input',{bubbles:true}));
  });
  const draft = () => page.evaluate(() => window.CWSFormDrafts.exportDrafts()[0]?.changes[0]?.after);
  expect(await draft()).toBe('nog niet opgeslagen');
  expect(Date.now()).toBeLessThan(ends);
  armed = true;
  const waitUntil = async delta => page.waitForTimeout(Math.max(0, ends + delta - Date.now()));
  return { company, ends, setEnd, waitUntil, draft, queries: () => queries };
}

test('open trial blocks on the server deadline without reload and keeps unsaved work', async ({page,context,request,baseURL}) => {
  const t = await openTrial({page,context,request,baseURL});
  await t.waitUntil(-600);
  await expect(page.locator('.company-blocked')).toHaveCount(0);
  await expect(page.locator('.company-blocked')).toContainText('proefperiode',{timeout:4000});
  expect(Date.now()).toBeGreaterThanOrEqual(t.ends);
  await expect(page.locator('#appFrame')).toBeHidden();
  await expect(page.locator('#customerTrialStatus')).toHaveAttribute('data-trial-state','expired');
  await expect(page.locator('.company-blocked a').filter({hasText:'Abonnement afsluiten'}))
    .toHaveAttribute('href',new RegExp('expectedCompany='+t.company.id));
  expect(await t.draft()).toBe('nog niet opgeslagen');
  expect(t.queries()).toBe(1);
});

test('extension in another session retains the draft and reschedules the access check', async ({page,context,request,baseURL}) => {
  const t = await openTrial({page,context,request,baseURL});
  await t.setEnd(t.ends+4500);
  await t.waitUntil(600);
  await expect(page.locator('#customerTrialStatus time')).toHaveAttribute('datetime',new Date(t.ends+4500).toISOString());
  await expect(page.locator('.company-blocked')).toHaveCount(0);
  expect(await t.draft()).toBe('nog niet opgeslagen');
  await expect(page.locator('.company-blocked')).toBeVisible({timeout:7500});
  expect(t.queries()).toBe(2);
});

test('an active paid membership reported by the identity server supersedes the old trial deadline', async ({page,context,request,baseURL}) => {
  const t = await openTrial({page,context,request,baseURL},{paid:true});
  await t.waitUntil(650);
  await expect(page.locator('#customerTrialStatus')).toHaveCount(0,{timeout:2500});
  await expect(page.locator('.company-blocked')).toHaveCount(0);
  expect(await t.draft()).toBe('nog niet opgeslagen');
  expect(t.queries()).toBe(1);
});

test('a transient connection loss retries on return without discarding changes', async ({page,context,request,baseURL}) => {
  const t = await openTrial({page,context,request,baseURL},{offline:true});
  await t.waitUntil(500);
  expect(t.queries()).toBe(1);
  await expect(page.locator('.company-blocked')).toHaveCount(0);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(page.locator('.company-blocked')).toBeVisible({timeout:3000});
  expect(await t.draft()).toBe('nog niet opgeslagen');
  expect(t.queries()).toBe(2);
});
