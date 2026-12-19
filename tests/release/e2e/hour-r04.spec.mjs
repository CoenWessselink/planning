import {openPlanboardMore} from '../helpers/planboard-more.mjs';
import {test, expect} from '@playwright/test';
import {dayPlanningB0, DAYPLANNING_DATE} from '../helpers/dayplanning-fixture.mjs';

const ADMIN = 'local-admin@cws.test';
const auth = (baseURL, companyId = '') => ({Origin: new URL(baseURL).origin, 'X-CWS-Local-User-Email': ADMIN, ...(companyId ? {'X-CWS-Company': companyId, Cookie: 'cws_company=' + companyId} : {})});
async function state(request, baseURL, companyId) {
  const response = await request.get('/api/state?payload=raw-state', {headers: auth(baseURL, companyId)});
  expect(response.ok(), await response.text()).toBe(true);
  return {value: await response.json(), version: Number(response.headers()['x-cws-version'])};
}
async function open({page, context, request, baseURL}, adjust = value => value) {
  const created = await request.post('/api/platform', {headers: auth(baseURL), data: {name: 'Day planning drag ' + crypto.randomUUID(), ownerEmail: ADMIN, status: 'active'}});
  expect(created.status(), await created.text()).toBe(201);
  const company = (await created.json()).company, before = await state(request, baseURL, company.id);
  const seeded = await request.put('/api/state', {headers: auth(baseURL, company.id), data: {baseVersion: before.version, state: adjust(dayPlanningB0())}});
  expect(seeded.ok(), await seeded.text()).toBe(true);
  const selected = await context.request.post('/api/companies', {headers: auth(baseURL), data: {action: 'select', companyId: company.id}});
  expect(selected.ok(), await selected.text()).toBe(true);
  await page.goto('/index.html?app=capaciteit-dagplanning', {waitUntil: 'domcontentloaded'});
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready', 'true');
  const frame = page.frameLocator('#appFrame');
  await expect(frame.getByTestId('dayplanning-board')).toHaveAttribute('data-ready', 'true');
  return {frame, company};
}
async function drag(page, source, {dx = 0, target = null, dy = 0} = {}) {
  // A scale change or completed save can replace the bar before the pointer goes down.
  await expect(async () => {
    await source.scrollIntoViewIfNeeded({timeout:1500});
    await expect(source).toBeVisible({timeout:1500});
  }).toPass({timeout:6000,intervals:[100,250,500]});
  const box = await source.boundingBox(), to = target ? await target.boundingBox() : box;
  expect(box).toBeTruthy(); expect(to).toBeTruthy();
  await page.mouse.move(box.x + Math.min(box.width / 2, 35), box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move((target ? to.x + Math.min(to.width / 2, 35) : box.x + Math.min(box.width / 2, 35)) + dx, to.y + to.height / 2 + dy, {steps: 12});
  await page.mouse.up();
}
test('R04 shared hourly planning',async ({page,context,request,baseURL})=>{
  page.on('pageerror',e=>console.log(e.message));
  const {frame:f,company}=await open({page,context,request,baseURL});
  const show=async()=>{
    await f.locator('[data-hour-r04]:visible').first().click({timeout:5000});
    await expect(f.locator('dialog[open] .grid')).toBeVisible({timeout:3000});
  };
  await openPlanboardMore(f);
  await show();
  const bar=id=>f.locator('[data-hour-item="'+id+'"]').first();
  await expect(bar('N01')).toBeVisible();
  const step = f.locator('dialog[open]').getByRole('combobox', {name:'Tijdstap', exact:true});
  await expect(step.locator('option[value="15"]')).toHaveText('15 min');
  await step.selectOption('30');
  await expect(step).toHaveValue('30');
  await drag(page,bar('N03'),{dx:35});
  await expect(f.locator('form input[type=time]').first()).toHaveValue('13:30');
  await f.locator('form .blue').click();
  await expect(f.locator('dialog output')).toHaveText('Opgeslagen',{timeout:5000});
  const saved=(await state(request,baseURL,company.id)).value.planningAssignments.find(a=>a.id==='N03');
  expect([saved.startTime,saved.endTime,saved.hours]).toEqual(['13:30','14:30',1]);
  await bar('N03').click();
  const start=f.locator('form input[type=time]').first(),end=f.locator('form input[type=time]').last();
  await start.fill('08:00');
  await end.fill('12:00');
  await f.locator('form input[type=number]').fill('3');
  await expect(f.locator('form strong').last()).toContainText('Mensuren 12 h');
  await expect(f.locator('form .blue')).toBeDisabled();
  await end.fill('13:00');
  await expect(f.locator('form strong').last()).toContainText('Mensuren 13.5 h');
  await f.locator('dialog header button').last().click();
  for(const app of ['gantt','capaciteit']){
    await page.goto('/index.html?app='+app);
    await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
    await show();
    await f.locator('dialog header input[type=date]').fill(DAYPLANNING_DATE);
    await expect(bar('N03')).toHaveAttribute('title',/13:30/);
    await f.locator('dialog header button').last().click();
  }
});
test('R04 machine, equipment, shift edges and day print',async ({page,context,request,baseURL})=>{
  const {frame:f}=await open({page,context,request,baseURL});
  await openPlanboardMore(f);
  await f.locator('[data-hour-r04]:visible').first().click();
  const mode=f.locator('dialog header select').last();
  await mode.selectOption('machine');
  await expect(f.locator('.grid .name').filter({hasText:'Lasbank 1'})).toHaveCount(2);
  await mode.selectOption('other');
  await expect(f.locator('.grid')).toContainText('Hijsklemmen');
  await mode.selectOption('employee');
  await expect(f.locator('.grid')).toContainText('Inzet / rooster');
  await mode.selectOption('task');
  const bar=f.locator('[data-hour-item=N03]');
  await drag(page,bar.locator('i').last(),{dx:18});
  await expect(f.locator('form input[type=time]').last()).toHaveValue('14:15');
  await f.locator('dialog header select').first().selectOption('60');
  await drag(page,bar.locator('i').last(),{dx:70});
  await expect(f.locator('form input[type=time]').last()).toHaveValue('15:00');
  await f.locator('dialog[open]').evaluate(d=>{
    const append=d.append.bind(d);
    d.append=(n)=>{
      append(n);
      if(n.tagName==='IFRAME')n.contentWindow.print=()=>{
        d.dataset.printRows=n.contentDocument.querySelectorAll('.row').length;
        n.contentWindow.dispatchEvent(new Event('afterprint'));
      };
    };
  });
  await f.locator('dialog header button').filter({hasText:'Afdrukken'}).click();
  await expect(f.locator('dialog[open]')).toHaveAttribute('data-print-rows','6',{timeout:2000});
  await page.setViewportSize({width:390,height:820});
  await expect(f.locator('dialog .grid')).toBeVisible();
  expect(await f.locator('dialog[open]').evaluate(n=>n.scrollWidth<=n.clientWidth+1)).toBe(true);
});
test('R04 edit an untimed Gantt source exactly once',async ({page,context,request,baseURL})=>{
  const {company,frame:f}=await open({page,context,request,baseURL},s=>{
    s.planningAssignments=s.planningAssignments.filter(a=>a.id!=='N03');return s;
  });
  await page.goto('/index.html?app=gantt');
  await f.locator('[data-hour-r04]:visible').first().click();
  await f.locator('dialog header input[type=date]').fill(DAYPLANNING_DATE);
  await f.locator('dialog .name').filter({hasText:'Maatcontrole'}).first().click();
  await f.locator('dialog form input[type=number]').fill('3');
  await f.locator('dialog form input[type=checkbox]').check();
  await f.locator('dialog form .blue').click({timeout:3000});
  await expect(f.locator('dialog output')).toHaveText('Opgeslagen',{timeout:4000});
  const after=(await state(request,baseURL,company.id)).value;
  const rows=after.planningAssignments.filter(a=>a.ganttTaskId==='T-N03');
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({startTime:'08:00',endTime:'12:00',hours:12,requiredPeople:3});
  await expect(f.locator('dialog .name').filter({hasText:'Maatcontrole'})).toHaveCount(1);
});
