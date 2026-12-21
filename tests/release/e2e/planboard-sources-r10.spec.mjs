import {test,expect} from '@playwright/test';
import {enableMobileEditing} from '../helpers/mobile-view.mjs';
import {dayPlanningB0,DAYPLANNING_DATE} from '../helpers/dayplanning-fixture.mjs';
const ADMIN='local-admin@cws.test';
const auth=(baseURL,id='')=>({Origin:new URL(baseURL).origin,'X-CWS-Local-User-Email':ADMIN,...(id?{'X-CWS-Company':id,Cookie:'cws_company='+id}:{})});
async function open({page,context,request,baseURL},adjust=state=>state){
  const created=await request.post('/api/platform',{headers:auth(baseURL),data:{name:'R10 acceptance '+crypto.randomUUID(),ownerEmail:ADMIN,status:'active'}});
  expect(created.status(),await created.text()).toBe(201);const company=(await created.json()).company;
  const previous=await request.get('/api/state?payload=raw-state',{headers:auth(baseURL,company.id)});
  const seed=await request.put('/api/state',{headers:auth(baseURL,company.id),data:{baseVersion:Number(previous.headers()['x-cws-version']),state:adjust(dayPlanningB0())}});
  expect(seed.ok(),await seed.text()).toBe(true);
  expect((await context.request.post('/api/companies',{headers:auth(baseURL),data:{action:'select',companyId:company.id}})).ok()).toBe(true);
  await page.goto('/index.html?app=capaciteit-dagplanning');await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  const f=page.frameLocator('#appFrame');await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
  await page.waitForFunction(()=>CWS.getState().meta.v78PostBootIntegrityReason==='after-app-ready');
  return {f,company};
}
const business=page=>page.evaluate(()=>JSON.stringify({projects:CWS.getState().projects,gantt:CWS.getState().ganttV2,bookings:CWS.getState().planningAssignments}));
const set=(f,value)=>f.locator('#cpRoot').evaluate((_,patch)=>CWS_DayPlanningBoard.setState(patch),value);
const crewFixture=state=>{
  state.settings.datasets.teams={order:['CREW','PAST'],byId:{
    CREW:{id:'CREW',name:'Ploeg Noord',active:true,employeeIds:['JAN','PIET'],resourceBookings:[{resourceId:'LB1',quantity:1}]},
    PAST:{id:'PAST',name:'Oud team',active:false,employeeIds:['JAN']}
  }};
  return state;
};

test('six source tabs keep the four original lists, filters and keyboard navigation on short and narrow screens',async({page,context,request,baseURL},info)=>{
  await page.setViewportSize({width:1366,height:768});
  const {f}=await open({page,context,request,baseURL},crewFixture);
  const lists=f.locator('cws-resource-lists'),before=await business(page);
  await expect(lists.getByRole('tab')).toHaveText(['Alle','Projecten','Werknemers','Teams','Machines','Materieel','Vrije regel']);
  await expect(lists.getByRole('listbox')).toHaveCount(4);
  const normal=await lists.boundingBox();
  await lists.getByRole('tab',{name:'Projecten'}).click();
  await expect(lists.getByRole('listbox')).toHaveCount(1);
  expect((await lists.boundingBox()).height).toBeLessThan(normal.height);
  await lists.getByRole('tab',{name:'Projecten'}).press('ArrowRight');
  const employees=lists.getByRole('tab',{name:'Werknemers'});
  await expect(employees).toHaveAttribute('aria-selected','true');
  await employees.press('ArrowDown');
  const search=lists.getByRole('searchbox');
  await expect(search).toBeFocused();
  await search.fill('Niets gevonden');
  await expect(lists.getByRole('status')).toContainText('Geen resultaten');
  await search.press('Escape');
  await search.fill('Jan');
  await expect(lists.getByRole('listbox').getByRole('option')).toHaveCount(1);
  await expect(lists.getByRole('listbox').getByRole('option')).toContainText('vrij');
  await expect(lists.getByRole('combobox')).toHaveAccessibleName(/Afdeling/);
  await page.screenshot({path:info.outputPath('drawer-desktop.png')});
  for(const [tab,id]of [['Machines','LB2'],['Materieel','BUS'],['Teams','CREW'],['Projecten','P-26041']]){
    await lists.getByRole('tab',{name:tab,exact:true}).click();
    await expect(lists.locator('[data-id="'+id+'"]')).toBeVisible();
  }
  await employees.click();await expect(search).toHaveValue('Jan');
  await page.setViewportSize({width:360,height:720});
  await enableMobileEditing(page);
  await lists.scrollIntoViewIfNeeded();
  await lists.getByRole('tab',{name:'Teams'}).click();
  await expect(lists.getByRole('listbox').getByRole('option')).toHaveCount(1);
  await expect(lists.getByRole('listbox').getByRole('option')).toContainText('Ploeg Noord');
  await page.screenshot({path:info.outputPath('drawer-phone.png')});
  await lists.locator('summary').first().click();await expect(lists.getByRole('searchbox')).toHaveCount(0);
  await lists.locator('summary').first().click();await lists.getByRole('tab',{name:'Alle',exact:true}).click();
  await expect(lists.getByRole('listbox')).toHaveCount(4);
  expect(await business(page)).toEqual(before);
});

test('team drawer opens a prefilled draft without writing and drags one captured team onto existing work',async({page,context,request,baseURL})=>{
  await page.setViewportSize({width:1600,height:1000});
  const {f}=await open({page,context,request,baseURL},crewFixture),lists=f.locator('cws-resource-lists');
  const before=await business(page),crew=lists.locator('[data-id=CREW]');
  await lists.getByRole('tab',{name:'Teams'}).click();
  await crew.press('Shift+F10');await lists.getByRole('button',{name:'Inplannen'}).click();
  const draft=f.getByTestId('dp-assignment-dialog');await expect(draft).toBeVisible();
  await expect(draft.locator('[data-employee-id=PIET]')).toBeChecked();
  await expect(draft.locator('[data-resource-id=LB1]')).toBeChecked();
  await draft.getByRole('button',{name:'Venster sluiten',exact:true}).click();
  expect(await business(page)).toBe(before);
  await crew.dragTo(f.locator('[data-assignment-id=N03]:visible').first());
  await expect.poll(async()=>JSON.parse(await business(page)).bookings.find(x=>x.id==='N03')?.teamIds).toEqual(['CREW']);
  const after=JSON.parse(await business(page));expect(after.bookings.length).toBe(JSON.parse(before).bookings.length);
  const changed=after.bookings.find(x=>x.id==='N03');
  expect(changed.employeeIds.sort()).toEqual(['JAN','PIET']);
  expect(changed.resourceBookings[0].resourceId).toBe('LB1');
});

test('a free source row follows the intended day and creates no booking in any date presentation',async({page,context,request,baseURL})=>{
  await page.setViewportSize({width:1600,height:1000});
  const {f}=await open({page,context,request,baseURL}),lists=f.locator('cws-resource-lists');
  const before=await business(page);
  await lists.getByRole('tab',{name:'Vrije regel'}).click();
  const row=lists.locator('[data-id=new-line]');
  await row.dragTo(f.locator('[data-assignment-id=N03]:visible').first());
  await expect(f.locator('[data-classic-line]')).toHaveCount(1);
  await expect(f.locator('[data-board-day="'+DAYPLANNING_DATE+'"] [data-classic-line]')).toHaveCount(1);
  let count=1;
  for(const layout of ['calendar','table','classic','board']){
    await set(f,{layout,scale:'detail',date:DAYPLANNING_DATE});
    await row.press('Enter');
    await expect(f.locator('[data-classic-line]')).toHaveCount(++count);
  }
  expect(await business(page)).toBe(before);
});
