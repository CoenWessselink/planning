import {enableMobileEditing} from '../helpers/mobile-view.mjs';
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


test('H09 hours opens the selected machine or equipment category without manual correction',async({page,context,request,baseURL})=>{
  const {frame:f,company}=await open({page,context,request,baseURL});
  const before=(await state(request,baseURL,company.id)).value.planningAssignments;
  await f.locator('[data-lens="people"]').click();
  await f.locator('[data-action=filters]').click();
  for(const [type,mode,label] of [['machine','machine','Lasbank 1'],['pool','other','Hijsklemmen']]){
    // The catalog fixture uses a quantity pool whose concrete type can vary.
    if(type==='pool'){
      await f.locator('[data-dp=resourceType]').selectOption('');
      const equipment=await f.locator('[data-dp=resourceId] option').evaluateAll(options=>options.find(option=>option.textContent.includes('Hijsklemmen'))?.value);
      expect(equipment).toBeTruthy();
      await f.locator('[data-dp=resourceId]').selectOption(equipment);
    }else await f.locator('[data-dp=resourceType]').selectOption(type);
    await openPlanboardMore(f);
    await f.locator('[data-hour-r04]:visible').first().click();
    const dialog=f.locator('dialog[open]');
    await expect(dialog.locator('header select').last()).toHaveValue(mode);
    await expect(dialog.locator('.grid')).toContainText(label);
    await dialog.locator('header button').last().click();
  }
  expect((await state(request,baseURL,company.id)).value.planningAssignments).toEqual(before);
});

for(const [id,type,mode,name] of [['LB1','machine','machine','Lasbank 1'],['KLEMMEN','tool','other','Hijsklemmen']])test('saved equipment perspective remains Inzetplanning for '+type,async({page,context,request,baseURL})=>{
  const {frame:f,company}=await open({page,context,request,baseURL},value=>{
    value.ui.dayPlanningBoard={...value.ui.dayPlanningBoard,lens:'resources',groups:['resources'],resourceType:type,resourceId:id};
    return value;
  });
  const before=(await state(request,baseURL,company.id)).value.planningAssignments;
  await expect(f.locator('.dp-lenses [data-lens]')).toHaveCount(2);
  await expect(f.locator('.dp-lenses [data-lens=people]')).toHaveAttribute('aria-pressed','true');
  await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-view','resources');
  await expect(f.locator('.dp-resource-row[data-resource-id="'+id+'"]')).toBeVisible();
  await openPlanboardMore(f);
  await f.locator('[data-hour-r04]:visible').first().click();
  const dialog=f.locator('dialog[open]');
  await expect(dialog.locator('header select').last()).toHaveValue(mode);
  await expect(dialog.locator('.grid')).toContainText(name);
  await dialog.locator('header button').last().click();
  expect((await state(request,baseURL,company.id)).value.planningAssignments).toEqual(before);
});

test.describe('H18 dense touch targets',()=>{
  test.use({viewport:{width:360,height:800},hasTouch:true,isMobile:true});
  test('short consecutive bookings remain individually selectable after zoom and rotation',async({page,context,request,baseURL})=>{
    const {frame:f,company}=await open({page,context,request,baseURL},value=>{
      value.ganttV2.byProject={};value.gantt.sourcesByDay={};value.gantt.hoursByDay={};
      value.planningAssignments=Array.from({length:4},(_,i)=>({id:'SHORT-'+i,projectId:'P-26041',departmentId:'PR',date:DAYPLANNING_DATE,title:'Korte controle '+i,startTime:'08:'+String(i*5).padStart(2,'0'),endTime:'08:'+String((i+1)*5).padStart(2,'0'),hours:1/12,requiredPeople:1,employeeIds:['JAN'],resourceBookings:[],requirements:[],source:'manual',hoursSource:'manual-assignment',dayPlanningVersion:1,status:'gepland',releaseStatus:'concept'}));
      value.ui.dayPlanningBoard={...value.ui.dayPlanningBoard,lens:'people',groups:['people'],resourceId:'JAN',mobilePresentation:'planning'};
      return value;
    });
    const before=(await state(request,baseURL,company.id)).value.planningAssignments;
    await enableMobileEditing(page);
    const bars=f.locator('.dp-resource-row[data-resource-id=JAN] .dp-block');
    await expect(bars).toHaveCount(4);
    for(const [width,height]of [[360,800],[800,360]]){
      await page.setViewportSize({width,height});
      for(const axis of ['top','left']){
        if(await f.getByTestId('dayplanning-board').getAttribute('data-time-axis')!==axis)await f.locator('.dp-r10 [data-action=swap-axis]').click();
        for(const zoom of [100,25]){
          await f.locator('[data-action=content-normal]').click();
          for(let step=100;step>zoom;step-=25)await f.locator('[data-action=content-zoom-out]').click();
          const overlaps=await bars.evaluateAll(nodes=>{
            const boxes=nodes.map(node=>node.getBoundingClientRect());
            return boxes.some((a,i)=>boxes.slice(i+1).some(b=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>.5&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>.5));
          });
          expect(overlaps).toBe(false);
          for(let i=0;i<4;i++){
            const bar=f.locator('.dp-resource-row[data-resource-id=JAN] .dp-block[data-assignment-id="SHORT-'+i+'"]');
            await bar.scrollIntoViewIfNeeded();
            await bar.tap();
            await expect(bar).toHaveClass(/is-selected/);
            await expect(f.locator('.dp-context-menu, dialog[open]')).toHaveCount(0);
            if(width===360 && axis==='top' && zoom===100 && i===0){
              const menu=bar.locator('[data-action=block-menu]');
              await expect.poll(()=>menu.evaluate(node=>node.getBoundingClientRect().height)).toBeLessThanOrEqual(16);
              await menu.tap();
              const details=f.locator('.dp-context-menu [data-context-action=details]');
              await expect(details).toBeVisible();
              // A compatibility click without a fresh press must not run a command.
              await details.dispatchEvent('click',{detail:1,bubbles:true,cancelable:true});
              await expect(details).toBeVisible();
              await expect(f.locator('dialog[open]')).toHaveCount(0);
              await details.tap();
              await expect(f.locator('dialog[open]')).toBeVisible();
              await page.keyboard.press('Escape');
              await expect(f.locator('dialog[open]')).toHaveCount(0);
            }
            await f.locator('[data-action=clear-selection]').click();
          }
        }
      }
    }
    expect((await state(request,baseURL,company.id)).value.planningAssignments).toEqual(before);
  });
});
