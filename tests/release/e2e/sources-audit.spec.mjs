import {test, expect} from '@playwright/test';
import {enableMobileEditing} from '../helpers/mobile-view.mjs';
import {dayPlanningB0} from '../helpers/dayplanning-fixture.mjs';

async function setup({page, context, request, baseURL}, {viewer=false, width=1680, height=1120}={}) {
  await page.setViewportSize({width,height});
  const owner='local-admin@cws.test';
  const base={Origin:new URL(baseURL).origin,'X-CWS-Local-User-Email':owner};
  const json=async response=>{
    expect(response.ok(), await response.text()).toBe(true);
    return response.json();
  };
  const {company}=await json(await request.post('/api/platform',{headers:base,
    data:{name:'Sources '+crypto.randomUUID(),ownerEmail:owner,status:'active'}}));
  const headers={...base,'X-CWS-Company':company.id,Cookie:'cws_company='+company.id};
  const raw=()=>request.get('/api/state?payload=raw-state',{headers});
  const state=dayPlanningB0();
  const baseVersion=Number((await raw()).headers()['x-cws-version']);
  await json(await request.put('/api/state',{headers,data:{state,baseVersion}}));
  const member={...base};
  if(viewer){
    const email='viewer-'+crypto.randomUUID()+'@cws.test';
    await json(await request.put('/api/users',{headers,data:{email,role:'viewer',active:true,displayName:'Lezer'}}));
    member['X-CWS-Local-User-Email']=email;
    await context.setExtraHTTPHeaders({'X-CWS-Local-User-Email':email});
  }
  await json(await context.request.post('/api/companies',{headers:member,data:{action:'select',companyId:company.id}}));
  await page.goto('/index.html?app=capaciteit-dagplanning');
  const f=page.frameLocator('#appFrame'), layout=f.locator('[data-dp=layout]');
  await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
  const lists=f.locator('cws-resource-lists');
  const row=id=>lists.locator('[data-id="'+id+'"]');
  const assignments=async()=> (await json(await raw())).planningAssignments;
  return {f, layout, lists, row, assignments};
}

for (const name of ['board','table','classic','calendar','kanban','map','split']) {
  test('lower lists drag people, tools, machines and projects to '+name,async({page,context,request,baseURL})=>{
    const {f,layout,lists,row,assignments}=await setup({page,context,request,baseURL});
    await layout.selectOption(name);
    await expect(lists.getByRole('listbox')).toHaveCount(4);
    const target=f.locator('[data-assignment-id=N03]:visible').first();
    const item=async()=> (await assignments()).find(a=>a.id==='N03');
    const before=await item();
    await row('AHMED').click();
    await row('PIET').click({modifiers:['Control']});
    await row('PIET').dragTo(target);
    await expect.poll(async()=> (await item()).employeeIds.sort()).toEqual(['AHMED','JAN','PIET']);
    await row('BUS').dragTo(target);
    await expect.poll(async()=> (await item()).resourceBookings.map(r=>r.resourceId)).toEqual(['BUS']);
    await row('LB2').dragTo(target);
    await expect.poll(async()=> (await item()).resourceBookings.map(r=>r.resourceId).sort()).toEqual(['BUS','LB2']);
    await row('P-26042').dragTo(target);
    const d=f.getByTestId('dp-assignment-dialog');
    await expect(d.locator('[name=projectId]')).toHaveValue('P-26042');
    await d.getByRole('button',{name:'Venster sluiten',exact:true}).click();
    expect(await assignments()).toHaveLength(5);
    expect(await item()).toMatchObject({projectId:before.projectId,hours:before.hours,date:before.date,sourceAssignmentId:before.sourceAssignmentId});
    await f.locator('[data-action=undo]').click();
    await expect.poll(async()=> (await item()).resourceBookings.map(r=>r.resourceId)).toEqual(['BUS']);
    await f.locator('[data-action=redo]').click();
    await expect.poll(async()=> (await item()).resourceBookings.map(r=>r.resourceId).sort()).toEqual(['BUS','LB2']);
  });
}

test('type-to-search discards the old range anchor and select all acts on visible rows only',async({page,context,request,baseURL})=>{
  const {lists,row}=await setup({page,context,request,baseURL});
  const people=lists.getByRole('listbox',{name:'Mensen',exact:true});
  await row('JAN').click();
  await row('JAN').press('h');
  await row('AHMED').click({modifiers:['Shift']});
  await expect(row('AHMED')).toHaveAttribute('aria-selected','true');
  await lists.getByRole('searchbox').first().fill('a');
  const visible=await people.getByRole('option').count();
  expect(visible).toBeGreaterThan(1);
  await row('JAN').press('Control+a');
  await expect(people.locator('[aria-selected=true]')).toHaveCount(visible);
  await row('JAN').press('Escape');
  await expect(people.locator('[aria-selected=true]')).toHaveCount(0);
  await lists.getByRole('searchbox').first().fill('');
  const options=people.getByRole('option');
  await options.nth(0).click();
  await options.nth(2).click({modifiers:['Control']});
  await options.nth(3).click({modifiers:['Control','Shift']});
  await expect(people.locator('[aria-selected=true]')).toHaveCount(3);
  await expect(options.nth(1)).toHaveAttribute('aria-selected','false');
});

test('heatmap assignments open filtered work and workshop monitor stays read-only',async({page,context,request,baseURL})=>{
  const {f,layout,lists,row,assignments}=await setup({page,context,request,baseURL});
  const before=await assignments();
  await layout.selectOption('monitor');
  await expect(lists).toHaveCount(0);
  await expect(f.locator('[data-action=add-assignment]')).toHaveCount(0);
  await layout.selectOption('heatmap');
  await expect(lists.getByRole('listbox')).toHaveCount(4);
  await row('JAN').click({button:'right'});
  await lists.getByRole('button',{name:'Toewijzingen tonen'}).click();
  await expect(layout).toHaveValue('board');
  await expect(f.locator('[data-dp=resourceId]')).toHaveValue('JAN');
  await expect(f.locator('.dp-block[data-assignment-id=N03]').first()).toBeVisible();
  await expect(f.locator('.dp-block[data-assignment-id=Z02]')).toHaveCount(0);
  expect(await assignments()).toEqual(before);
});

test('resizing and immediately switching layout retains list dimensions',async({page,context,request,baseURL})=>{
  const {lists,layout}=await setup({page,context,request,baseURL});
  const deck=lists.locator('.deck');
  await deck.evaluate(async node=>{
    node.style.height='223px';
    node.querySelector('section').style.width='324px';
    await Promise.resolve();
    const layout=node.ownerDocument.querySelector('[data-dp=layout]');
    layout.value='table';
    layout.dispatchEvent(new Event('change',{bubbles:true}));
  });
  await expect(layout).toHaveValue('table');
  await expect(deck).toHaveCSS('height','223px');
  await expect(lists.locator('section').first()).toHaveAttribute('style',/width: 324px/);
  await page.reload();
  await expect(deck).toHaveCSS('height','223px');
  await expect(lists.locator('section').first()).toHaveAttribute('style',/width: 324px/);
});

test('each lower list filters, opens details and pre-fills planning from its actions',async({page,context,request,baseURL})=>{
  const {f,lists,row,assignments}=await setup({page,context,request,baseURL});
  const before=await assignments();
  for(const [index,[id,query]] of [['JAN','Jan'],['BUS','Bedrijfsbus'],['LB2','Lasbank 2'],['P-26042','Zuid']].entries()){
    const section=lists.locator('section').nth(index);
    await section.getByRole('searchbox').fill(query);
    await section.getByRole('combobox').selectOption({index:1});
    await expect(section.getByRole('listbox').getByRole('option')).toHaveCount(1);
    await expect(row(id)).toBeVisible();
    await row(id).locator('[data-actions]').click();
    await lists.getByRole('button',{name:'Inplannen'}).click();
    const d=f.getByTestId('dp-assignment-dialog');
    if(index===3)await expect(d.locator('[name=projectId]')).toHaveValue(id);
    else await expect(d.locator(index===0?'[data-employee-id='+id+']':'[data-resource-id='+id+']')).toBeChecked();
    await d.getByRole('button',{name:'Venster sluiten',exact:true}).click();
    if(index!==3){
      await row(id).press('Shift+F10');
      await lists.getByRole('button',{name:'Beschikbaarheid / onderhoud'}).click();
      await expect(f.locator('.dp-availability-form')).toContainText(query);
      await f.locator('.dp-dialog-close').click();
    }
    await row(id).dblclick();
    if(index===3){
      const details=f.locator('.cws-modal');
      await expect(details.locator('[data-project-details-id]')).toHaveAttribute('data-project-details-id',id);
      await expect(details).toContainText('Hal Zuid');
      await details.getByRole('button',{name:'Project openen',exact:true}).click();
      await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','projecten');
      expect(await page.evaluate(()=>CWS.getState().ui.selectedProjectId)).toBe(id);
    }else{
      await expect(f.locator('.dp-dialog [name=name]')).toHaveValue(new RegExp(query));
      await f.locator('.dp-dialog-close').click();
    }
  }
  expect(await assignments()).toEqual(before);
});

test('viewers can inspect lists without dragging or scheduling resources',async({page,context,request,baseURL})=>{
  const {row,lists,f,assignments}=await setup({page,context,request,baseURL},{viewer:true});
  const before=await assignments();
  for(const id of ['JAN','BUS','LB2','P-26042']){
    await expect(row(id)).toHaveAttribute('draggable','false');
    await row(id).press('Shift+F10');
    await expect(lists.getByRole('dialog')).toBeVisible();
    await expect(lists.getByRole('button',{name:'Inplannen'})).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(row(id)).toBeFocused();
  }
  await row('LB2').press('Enter');
  await expect(f.locator('.dp-resource-form [name=name]')).toBeDisabled();
  await expect(f.getByTestId('dp-save')).toHaveCount(0);
  expect(await assignments()).toEqual(before);
});

test.describe('touch controls',()=>{
  test.use({hasTouch:true,isMobile:true});
  test('phone can plan from the four lower list action menus without dragging',async({page,context,request,baseURL})=>{
    const {row,lists,f,assignments}=await setup({page,context,request,baseURL},{width:390,height:844});
    await enableMobileEditing(page);
    const before=await assignments();
    for(const id of ['JAN','BUS','LB2','P-26042']){
      const trigger=row(id).locator('[data-actions]');
      await expect(trigger).toBeVisible();
      const bounds=await trigger.boundingBox();
      expect(bounds.width).toBeGreaterThanOrEqual(44);
      expect(bounds.height).toBeGreaterThanOrEqual(44);
      await trigger.tap();
      await lists.getByRole('button',{name:'Inplannen'}).tap();
      const dialog=f.getByTestId('dp-assignment-dialog');
      await expect(dialog).toBeVisible();
      await dialog.getByRole('button',{name:'Venster sluiten',exact:true}).tap();
    }
    expect(await assignments()).toEqual(before);
  });
});
