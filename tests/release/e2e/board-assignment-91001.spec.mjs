import {openPlanboardMore} from '../helpers/planboard-more.mjs';
import {test, expect} from '@playwright/test';
import {dayPlanningB0} from '../helpers/dayplanning-fixture.mjs';

test('a linked day assignment survives reopening and unlinking without duplicate capacity', async ({page,context,baseURL,request}) => {
  const local={'X-CWS-Local-User-Email':'local-admin@cws.test',Origin:new URL(baseURL).origin};
  const json=async response=>{
    expect(response.ok(),await response.text()).toBe(true);
    return response.json();
  };
  const {company}=await json(await request.post('/api/platform',{headers:local,
    data:{name:'Planning '+crypto.randomUUID(),ownerEmail:local['X-CWS-Local-User-Email'],status:'active'}}));
  const headers={...local,'X-CWS-Company':company.id,Cookie:'cws_company='+company.id};
  const state=dayPlanningB0();
  const id='dp_gantt_2026-12-07_Dépot Werkplaats Oost_'+'P'.repeat(100)+'_T1';
  state.planningAssignments[0].id=id;
  const raw=()=>request.get('/api/state?payload=raw-state',{headers});
  const baseVersion=Number((await raw()).headers()['x-cws-version']);
  await json(await request.put('/api/state',{headers,data:{state,baseVersion}}));
  await json(await context.request.post('/api/companies',{headers:local,data:{action:'select',companyId:company.id}}));
  const before=(await json(await raw())).planningAssignments;
  await page.goto('/index.html?app=capaciteit-dagplanning');
  const f=page.frameLocator('#appFrame');
  const open=async()=>{
    await openPlanboardMore(f);
    await f.getByRole('button',{name:'Bedrijfsplanborden',exact:true}).click();
  };
  const dialog=f.getByRole('dialog',{name:'Bedrijfsplanborden'});
  const action=key=>dialog.locator('[data-act="'+key+'"]');
  const choose=async expected=>{
    await dialog.locator('th[data-row="0"]').click({button:'right'});
    await action('link').click();
    const select=dialog.locator('select[name=assignment]');
    await expect(select).toHaveValue(expected);
    return select;
  };
  const apply=async (select,value,version)=>{
    await select.selectOption(value);
    await dialog.getByRole('button',{name:'Toepassen',exact:true}).click();
    await action('save').click();
    await expect(dialog.getByRole('status')).toContainText('v'+version);
  };
  await open();
  await action('new').click();
  await dialog.locator('[name=name]').fill('Inzet montage');
  await dialog.locator('[name=template]').selectOption('Montage');
  await dialog.getByRole('button',{name:'Aanmaken',exact:true}).click();
  await action('row').click();
  const info=dialog.locator('[data-booking-info]');
  await expect(info).toContainText('Geen dagboeking gekoppeld');
  const cell=dialog.locator('td[data-r="0"][data-c="1"]');
  await cell.dblclick();
  await cell.locator('textarea').fill('Ploeg West');
  await cell.locator('textarea').press('Enter');
  const assignment=await choose('');
  await assignment.selectOption(id);
  await expect(info).toContainText('Jan, Piet');
  await expect(info).toContainText('07:00–09:00');
  await expect(info).toContainText('Lasbank 1, Hijsklemmen × 4');
  await expect(info).toContainText('Celtekst wijzigt geen boekingen of uren.');
  await apply(assignment,id,2);
  await expect(cell).toHaveText('Ploeg West');
  const boardId=await dialog.locator('select[data-board]').inputValue();
  const board=async()=> (await json(await request.get('/api/planboards?id='+encodeURIComponent(boardId),{headers}))).board;
  const saved=(await board()).document;
  expect(saved.rows[0].assignmentId).toBe(id);
  expect(JSON.stringify(saved)).not.toMatch(/Jan|Piet|Lasbank|Hijsklemmen/);
  await page.reload();
  await open();
  await dialog.locator('select[data-board]').selectOption(boardId);
  await expect(info).toContainText('Jan, Piet');
  await expect(cell).toHaveText('Ploeg West');
  await apply(await choose(id),'',3);
  await expect(info).toContainText('Geen dagboeking gekoppeld');
  expect((await board()).document.rows[0].assignmentId).toBeUndefined();
  expect((await json(await raw())).planningAssignments).toEqual(before);
});
