import {test,expect} from '@playwright/test';
import {dayPlanningB0} from '../helpers/dayplanning-fixture.mjs';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage,viewport:{width:1700,height:1320}});
async function removeChoice(page,title,name,approve=true){
  const popup=page.getByRole('alertdialog',{name:title,exact:true});
  await expect(popup).toBeVisible();
  await expect(popup.locator('#cws-delete-name')).toHaveText(name);
  await popup.locator(approve?'[data-delete-confirm]':'[data-delete-cancel]').click();
  await expect(popup).toHaveCount(0);
}
const frame=page=>page.frameLocator('#appFrame');
const target=(f,id,day)=>f.locator('.pb-cell[data-row-id="'+id+'"][data-col-id=d'+day+']');
const task=(f,id,person)=>f.locator('.pb-gridrow[data-row-id="'+person+'"] [data-assignment-id="'+id+'"]');
const data=(page,id)=>page.evaluate(id=>CWS.getState().planningAssignments.find(a=>a.id===id),id);
const save=async page=>{
  const result=await page.evaluate(async()=>({ok:await CWS.persistNow('weekboard-test'),error:CWS.storageStatus.lastError}));
  expect(result.ok,JSON.stringify(result)).toBe(true);
};
const lockedTest='Weekbord blokkeert slepen van vastgezette taken en dubbel ingeplande medewerkers';
test.beforeEach(async({page,request,baseURL},testInfo)=>{
  expect(new URL(baseURL).hostname).toBe('127.0.0.1');
  const headers={'X-CWS-Local-User-Email':'local-admin@cws.test','X-CWS-Company':'internal',Cookie:'cws_company=internal',Origin:baseURL};
  const version=Number((await request.get('/api/state?payload=raw-state',{headers})).headers()['x-cws-version']);
  const state=dayPlanningB0();state.ui.week={year:2026,week:50};state.ui.planView='week';
  if(testInfo.title===lockedTest)state.planningAssignments.find(a=>a.id==='Z02').locked=true;
  const response=await request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(version)},data:{baseVersion:version,state}});
  expect(response.ok(),await response.text()).toBe(true);
  await page.goto('/index.html?app=planbord');
  await expect(task(frame(page),'N01','JAN')).toBeVisible();
});

test('Weekbord verplaatst een ploeg en vervangt alleen de gesleepte medewerker',async({page})=>{
  page.on('dialog',d=>d.accept());
  const f=frame(page), before=await data(page,'N01');
  await task(f,'N01','JAN').dragTo(target(f,'JAN',2));
  expect(await data(page,'N01')).toMatchObject({employeeIds:['JAN','PIET'],date:'2026-12-08',resourceBookings:before.resourceBookings,hours:4,sourceAssignmentId:before.sourceAssignmentId});
  await task(f,'N01','PIET').dragTo(target(f,'AHMED',3));
  expect(await data(page,'N01')).toMatchObject({employeeIds:['JAN','AHMED'],date:'2026-12-09',resourceBookings:before.resourceBookings,hours:4});
  await f.locator('#undoBtn').click();
  expect((await data(page,'N01')).employeeIds).toEqual(['JAN','PIET']);
  await f.locator('#redoBtn').click();
  await save(page);await page.reload();
  await expect(task(f,'N01','AHMED')).toBeVisible();
  expect((await data(page,'N01')).employeeIds).toEqual(['JAN','AHMED']);
});

// The standalone week board belongs to the internal module set. Restore its
// local fixture lock before a different workflow imports its own work items.
test.afterEach(async({request,baseURL},testInfo)=>{
  if(testInfo.title!==lockedTest||new URL(baseURL).hostname!=='127.0.0.1')return;
  const headers={'X-CWS-Local-User-Email':'local-admin@cws.test','X-CWS-Company':'internal',Cookie:'cws_company=internal',Origin:baseURL};
  const raw=await request.get('/api/state?payload=raw-state',{headers});
  const state=await raw.json(),baseVersion=Number(raw.headers()['x-cws-version']);
  state.planningAssignments.find(a=>a.id==='Z02').locked=false;
  const response=await request.put('/api/state',{headers,data:{baseVersion,state}});
  expect(response.ok(),await response.text()).toBe(true);
});

test(lockedTest,async({page})=>{
  page.on('dialog',d=>d.accept());
  const f=frame(page), before=await data(page,'Z02'), first=await data(page,'N01');
  expect(before.locked).toBe(true);
  await expect(task(f,'Z02','LISA')).toHaveAttribute('draggable','false');
  await task(f,'Z02','LISA').dragTo(target(f,'LISA',3));
  expect(await data(page,'Z02')).toEqual(before);
  await task(f,'N01','JAN').dragTo(target(f,'AHMED',1));
  expect(await data(page,'N01')).toEqual(first);
  await task(f,'N01','JAN').dragTo(target(f,'PIET',1));
  expect(await data(page,'N01')).toEqual(first);
});

test('Weekbord houdt weekdagen op hun plaats na verwijderen en kopieert geen boekingen',async({page})=>{
  const f=frame(page),view=f.locator('#viewSel');
  await view.selectOption('overview');
  await f.locator('[data-col-del=d2]').click();
  await removeChoice(page,'Kolom verwijderen?',/\S/);
  await f.locator('#ovBody tr[data-row-id=JAN] [data-act=dup]').click();
  await view.selectOption('week');
  await expect(f.locator('.pb-gridrow[data-row-id=JAN] .pb-cell')).toHaveCount(5,{timeout:1600});
  await expect(f.locator('.pb-assignment[data-assignment-id=N03]')).toHaveCount(1,{timeout:1600});
  await expect(target(f,'JAN',3)).toHaveAttribute('data-col-id','d3');
});

test('Weeknotities verplaatsen leest de zojuist gewijzigde tekst en vraagt om overschrijven',async({page})=>{
  const f=frame(page),src=target(f,'JAN',2).locator('.pb-note'),dst=target(f,'PIET',3).locator('.pb-note');
  await src.fill('Nieuwe maat');await src.blur();
  await dst.fill('Bewaren');await dst.blur();
  let prompted=0;page.on('dialog',d=>{prompted++;return prompted===1?d.dismiss():d.accept();});
  await src.dragTo(dst);
  expect(prompted).toBe(1);await expect(src).toHaveText('Nieuwe maat');await expect(dst).toHaveText('Bewaren');
  await src.dragTo(dst);
  await expect(src).toHaveText('');await expect(dst).toHaveText('Nieuwe maat');
  await save(page);await page.reload();await expect(dst).toHaveText('Nieuwe maat');
});

test('Weekoverzicht bewerkt, verplaatst en verwijdert vrije rijen en kolommen zonder de vaste kolom te verplaatsen',async({page})=>{
  const f=frame(page);await f.locator('#viewSel').selectOption('overview');
  const rows=f.locator('#ovBody tr'), cols=f.locator('#ovHead th');
  const n=await rows.count(),m=await cols.count();
  await f.locator('#addRowBtn').click();await f.locator('#addColBtn').click();
  await expect(rows).toHaveCount(n+1);await expect(cols).toHaveCount(m+1);
  const added=rows.last(),newId=await added.getAttribute('data-row-id'),colId=await cols.last().getAttribute('data-col-id');
  const td=added.locator('td').last();await td.fill('Boren');await td.blur();
  const head=cols.last().locator('[data-colname]');await head.fill('Taak <b>1</b>');await head.blur();
  await cols.last().dragTo(cols.first());
  await expect(cols.first()).toHaveAttribute('data-col-id','act',{timeout:1500});
  await cols.last().dragTo(cols.nth(1));
  await expect(cols.nth(1)).toHaveText(/Taak <b>1<\/b>/);
  await added.locator('[data-col-id=act]').dragTo(rows.first().locator('[data-col-id=act]'));
  await expect(rows.first()).toHaveAttribute('data-row-id',newId);
  await expect(rows.first().locator('[data-col-id="'+colId+'"]')).toHaveText('Boren');
  await rows.first().locator('[data-act=del]').click();
  await removeChoice(page,'Rij verwijderen?',/\S/);
  await cols.nth(1).locator('button').click();
  await removeChoice(page,'Kolom verwijderen?','Taak <b>1</b>');
  await expect(rows).toHaveCount(n);await expect(cols).toHaveCount(m);
  await f.locator('#undoBtn').click();await expect(cols).toHaveCount(m+1);
  await f.locator('#redoBtn').click();await expect(cols).toHaveCount(m);
  await save(page);
});

test('Weekbord maakt een losse taak aan, wijzigt, annuleert en verwijdert deze en herstelt via Undo',async({page})=>{
  const f=frame(page);await target(f,'PIET',2).dblclick();
  const modal=f.getByRole('dialog'),title=modal.locator('[name=title]');
  await title.fill('Nieuwe controle');
  await modal.getByTestId('dp-save').click();
  const block=f.locator('.pb-assignment').filter({hasText:'Nieuwe controle'});
  await expect(block).toHaveCount(1);
  const id=await block.getAttribute('data-assignment-id');
  await block.click({button:'right'});
  const edit=f.getByRole('button',{name:'Taak bewerken',exact:true});await expect(edit).toBeVisible({timeout:1500});await edit.click();
  await title.fill('Gewijzigde controle');await modal.locator('[name=hours]').fill('2');
  await modal.getByTestId('dp-save').click();
  const result=task(f,id,'PIET');await expect(result).toHaveText(/Gewijzigde controle.*2u/);
  await save(page);await page.reload();await expect(result).toBeVisible();
  for(const count of [1,0]){
    await result.click({button:'right'});await f.getByRole('button',{name:'Taak verwijderen',exact:true}).click();
    await removeChoice(page,'Taak verwijderen?','Gewijzigde controle',count===0);
    await expect(result).toHaveCount(count);
  }
  await f.locator('#undoBtn').click();await expect(result).toBeVisible();
  await f.locator('#redoBtn').click();await expect(result).toHaveCount(0);
  await save(page);await page.reload();await expect(task(f,'N01','JAN')).toBeVisible();await expect(result).toHaveCount(0);
});

test('Weekbord verplaatst machine zonder ploeg of gereedschap te verliezen',async({page})=>{
  const f=frame(page), before=await data(page,'N01');
  await expect(task(f,'N01','LB1')).toBeVisible({timeout:2000});
  await task(f,'N01','LB1').dragTo(target(f,'LB2',2));
  expect(await data(page,'N01')).toMatchObject({employeeIds:before.employeeIds,resourceBookings:[{resourceId:'LB2',quantity:1},{resourceId:'KLEMMEN',quantity:4}],hours:4,date:'2026-12-08'});
  await expect(task(f,'N01','LB1')).toHaveCount(0);await expect(task(f,'N01','LB2')).toBeVisible();
  await save(page);await page.reload();
  await expect(task(f,'N01','LB2')).toBeVisible();
  await expect(task(f,'N01','KLEMMEN')).toBeVisible();
  await expect(task(f,'N01','JAN')).toBeVisible();
});

test('Weekbord reageert op de algemene knoppen Ongedaan en Opnieuw',async({page})=>{
  const f=frame(page);
  await task(f,'N03','JAN').dragTo(target(f,'JAN',2));
  const card=day=>target(f,'JAN',day).locator('[data-assignment-id=N03]');
  await expect(card(2)).toBeVisible();
  await page.locator('#globalUndo').click();
  await expect(card(1)).toBeVisible({timeout:2000});
  await page.locator('#globalRedo').click();
  await expect(card(2)).toBeVisible();
});

test('Weekbord laat de lezer zien en zoeken zonder bewerk-, verwijder- of sleepacties',async({page,request,baseURL})=>{
  const email='viewer-week-'+crypto.randomUUID().slice(0,8)+'@cws.test';
  const headers={'X-CWS-Local-User-Email':'local-admin@cws.test','X-CWS-Company':'internal',Cookie:'cws_company=internal',Origin:baseURL};
  const user=await request.put('/api/users',{headers,data:{email,role:'viewer',displayName:'Lezer',active:true}});
  expect(user.ok(),await user.text()).toBe(true);
  await page.setExtraHTTPHeaders({'X-CWS-Local-User-Email':email});
  await page.reload();
  const f=frame(page);await expect(f.locator('#undoBtn')).toBeDisabled();
  await f.locator('#search').fill('Maatcontrole');
  const item=task(f,'N03','JAN');await expect(item).toHaveAttribute('draggable','false');
  await item.click({button:'right'});
  await expect(f.getByRole('menu')).toBeVisible();
  await expect(f.getByRole('menu').getByRole('button',{name:/bewerken|verwijderen/i})).toHaveCount(0);
  await f.getByRole('button',{name:'Taakdetail'}).click();await expect(f.getByRole('dialog')).toContainText('Maatcontrole');
  await page.keyboard.press('Escape');
  await f.locator('#viewSel').selectOption('overview');
  await expect(f.locator('#ovBody tr')).toHaveCount(1);
  await expect(f.locator('#ovBody [contenteditable=true]')).toHaveCount(0);
  await expect(f.locator('#ovBody [data-act=del]')).toBeDisabled();
  await expect(f.locator('#addRowBtn')).toBeHidden();
});

test('Weekoverzicht toont nieuwe vrije rij in actieve afdeling en bewaart de cel na wissen en herladen',async({page})=>{
  const f=frame(page);
  await f.locator('#deptFilter').selectOption('PR');
  await f.locator('#viewSel').selectOption('overview');
  await f.locator('#search').fill('Piet');
  await expect(f.locator('#ovBody tr')).toHaveCount(1);
  await f.locator('#addRowBtn').click();
  const row=f.locator('#ovBody tr').last();
  await expect(row.locator('[data-col-id=res]')).toHaveText(/^Rij /,{timeout:2500});
  const id=await row.getAttribute('data-row-id');
  const cell=row.locator('[data-col-id=d4]');
  await cell.fill('Afdelingstekst');await cell.blur();await cell.fill('');await cell.blur();
  await f.locator('#viewSel').selectOption('week');
  const note=target(f,id,4).locator('.pb-note');
  await expect(note).toBeEmpty();
  await note.fill('Terug');await note.blur();
  await save(page);await page.reload();await f.locator('#deptFilter').selectOption('PR');
  await expect(note).toHaveText('Terug');
  await f.locator('#deptFilter').selectOption('Alle afdelingen');
  await expect(note).toHaveCount(0);
});

test.describe('Weekbord op een telefoon',()=>{
  test.use({hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
  test('taak via details openen, wijzigen, bewaren en teruglezen',async({page})=>{
    const f=frame(page), item=task(f,'N03','JAN');
    await item.tap({timeout:4000});
    await f.getByRole('button',{name:'Taak bewerken',exact:true}).tap({timeout:4000});
    const editor=f.getByTestId('dp-assignment-dialog');
    await editor.locator('[name=title]').fill('Mobiele controle',{timeout:4000});
    await editor.getByTestId('dp-save').tap({timeout:4000});
    await expect(item).toContainText('Mobiele controle',{timeout:2500});
    await save(page);await page.reload();
    await expect(item).toContainText('Mobiele controle');
    await item.tap({timeout:4000});
    await expect(f.getByRole('dialog')).toContainText('Mobiele controle');
  });
});
