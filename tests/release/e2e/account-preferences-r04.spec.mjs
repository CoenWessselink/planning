import {test,expect} from '@playwright/test';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';
test.use({storageState:internalCompanyStorage});
async function open(page){await page.goto('/index.html?app=projecten');await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');}
async function choose(page,kind){await page.locator('[data-account-menu]').click();await page.locator('[data-account-action="'+kind+'"]').click();}
test('account appearance and display name persist privately without writing business state',async({page,request})=>{
 await open(page);const before=await request.get('/api/state?payload=raw-state'),state=await before.json(),version=before.headers()['x-cws-version'];
 await choose(page,'appearance');await page.locator('[data-account-preference=theme]').selectOption('dark');await page.locator('[data-account-preference=tableDensity]').selectOption('comfortable');await page.locator('.r02-account-preferences').locator('..').locator('..').getByRole('button',{name:'Opslaan',exact:true}).click();
 await expect(page.locator('body')).toHaveAttribute('data-theme','dark');await expect(page.locator('body')).toHaveAttribute('data-table-density','comfortable');
 await choose(page,'profile');await page.locator('[data-account-preference=displayName]').fill('Eigen alias');await expect(page.locator('[data-account-preference=email]')).toHaveAttribute('readonly','');await page.locator('.r02-account-preferences').locator('..').locator('..').getByRole('button',{name:'Opslaan',exact:true}).click();await expect(page.locator('#userPill')).toHaveText('Eigen alias');
 await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await expect(page.locator('body')).toHaveAttribute('data-theme','dark');await expect(page.locator('#userPill')).toHaveText('Eigen alias');
 const after=await request.get('/api/state?payload=raw-state');expect(after.headers()['x-cws-version']).toBe(version);expect(await after.json()).toEqual(state);
});
test('a stale account save reports a conflict and leaves entered values visible',async({page})=>{
 await open(page);await choose(page,'appearance');await page.locator('[data-account-preference=tableDensity]').selectOption('compact');
 await page.route('**/api/preferences?screen=account',route=>route.request().method()==='PUT'?route.fulfill({status:409,json:{ok:false,code:'VERSION_CONFLICT'}}):route.continue());
 await page.locator('.r02-account-preferences').locator('..').locator('..').getByRole('button',{name:'Opslaan',exact:true}).click();await expect(page.locator('[data-account-error]')).toContainText('Een ander scherm');await expect(page.locator('[data-account-preference=tableDensity]')).toHaveValue('compact');
});
test('company settings show one grouped catalog and keep advanced records collapsed',async({page})=>{
 await page.goto('/index.html?app=instellingen');await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');const f=page.frameLocator('#appFrame');
 await expect(f.locator('.r02-settings-main-tabs')).not.toContainText('Tabellen');await f.locator('[data-settings-view=tables]').click();await expect(f.locator('#side')).toBeHidden();await expect(f.locator('#tilegrid')).toBeHidden();
 await expect(f.locator('[data-settings-group="Geavanceerd"]')).not.toHaveAttribute('open','');
 const ids=await f.locator('#settingsCatalog [data-setting-id]').evaluateAll(nodes=>nodes.map(n=>n.dataset.settingId));expect(new Set(ids).size).toBe(ids.length);expect(ids).toEqual(expect.arrayContaining(['afdelingen','werknemers','middelen','machines','bedrijfskalender','gebruikers','opdrachtgevers','fasen']));
});
