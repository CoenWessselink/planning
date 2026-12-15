import {test, expect} from '@playwright/test';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage});

async function openRevisions({page, request, baseURL}, initial=0) {
  const post=async(path,data)=>{
    const response=await request.post('/api/'+path,{headers:{Origin:baseURL},data:{...data,requestId:crypto.randomUUID()}});
    expect(response.ok(),await response.text()).toBe(true);
    return response.json();
  };
  const boardId=crypto.randomUUID();
  await post('planboards',{action:'create',version:0,boardId,name:'Montage '+boardId.slice(0,6),
    document:{view:'list',columns:[{id:'date',name:'Datum'},{id:'crew',name:'Ploeg'}],
      rows:[{id:'a',cells:{date:'2026-12-14',crew:'Noord'}},{id:'b',cells:{date:'2026-12-15',crew:'Zuid'}}]}});
  const publish=note=>post('planboard-revisions',{action:'publish',version:1,boardId,
    presentation:{view:'list',scope:'full-board',note},originalRecipients:[],sendEmail:false});
  for(let n=1;n<=initial;n++)await publish('Uitgifte '+n);
  await page.goto('/index.html?app=planbord');
  const app=page.frameLocator('#appFrame');
  await app.getByRole('button',{name:'Bedrijfsplanborden'}).click();
  const board=app.getByRole('dialog',{name:'Bedrijfsplanborden'});
  await board.getByRole('combobox',{name:'Planbord',exact:true}).selectOption(boardId);
  await board.getByRole('gridcell').first().click();
  await board.locator('[data-act=revisions]').click();
  const dialog=app.locator('dialog.pb-revisions');
  const history=dialog.locator('section'), revisions=history.getByLabel('Gepubliceerde revisies');
  const ready=()=>expect(dialog).not.toHaveAttribute('aria-busy','true');
  await expect(dialog).toBeVisible();
  await ready();
  return {dialog,form:dialog.locator('form').first(),history,revisions,publish,ready};
}

test('revisievenster toont alleen de velden en waarschuwingen voor de gekozen selectie',async ({page,request,baseURL})=>{
  const {form}=await openRevisions({page,request,baseURL});
  const scope=form.locator('[name=scope]'),all=form.locator('label:has([required][type=checkbox])');
  const date=form.locator('label:has([name=dateColumn])');
  await expect.soft(all).toBeHidden({timeout:1500});
  await expect.soft(date).toBeHidden({timeout:1500});
  await expect(form.locator('.share-period')).toBeVisible();
  await scope.selectOption('cells-v1');
  await expect.soft(form.locator('.share-period')).toBeHidden({timeout:1500});
  await expect.soft(all).toBeHidden({timeout:1500});
  await expect(form.locator('.share-stats')).toHaveText('Geselecteerde cellen · 1');
  await scope.selectOption('full-board');
  await expect.soft(form.locator('.share-stats')).toBeHidden({timeout:1500});
  await expect.soft(form.locator('.share-period')).toBeHidden({timeout:1500});
  await expect(all).toBeVisible();
  await expect(all.locator('input')).toBeEnabled();
  await scope.selectOption('visible');
  await form.locator('[name=start]').fill('2026-12-14');
  await expect(date).toBeVisible();
  await form.locator('[name=end]').fill('2026-12-14');
  await expect(form.locator('.share-stats')).toHaveText('1 regel · 2 kolommen');
});

test('historie vernieuwen haalt nieuwe revisies uit een ander venster op',async ({page,request,baseURL})=>{
  const {revisions,history,publish,ready}=await openRevisions({page,request,baseURL},1);
  await expect(history.locator('.share-note')).toHaveText('Uitgifte 1');
  await publish('Uitgifte 2');
  await history.getByRole('button',{name:'Historie vernieuwen'}).click();
  await ready();
  await expect(revisions.locator('option')).toHaveCount(2,{timeout:2500});
  await revisions.selectOption('2');
  await expect(history.locator('.share-note')).toHaveText('Uitgifte 2');
});

test('mislukte revisiewissel laat geen oude links of ontvangersformulier beschikbaar',async ({page,request,baseURL})=>{
  const {revisions,history,dialog,ready}=await openRevisions({page,request,baseURL},2);
  await expect(history.locator('.share-note')).toHaveText('Uitgifte 2');
  await page.route('**/api/planboard-revisions?*sequence=1',route=>
    route.fulfill({status:503,json:{ok:false,error:'Tijdelijk niet bereikbaar'}}),{times:1});
  await revisions.selectOption('1');
  await expect(dialog.getByRole('status')).toContainText('Tijdelijk niet bereikbaar');
  await expect(history.locator('[name=recipient]')).toHaveCount(0,{timeout:2000});
  await expect(history.locator('.share-note')).toHaveCount(0);
  await history.getByRole('button',{name:'Historie vernieuwen'}).click();
  await ready();
  await expect(revisions).toHaveValue('1');
  await expect(history.locator('.share-note')).toHaveText('Uitgifte 1');
  await expect(history.locator('[name=recipient]')).toBeVisible();
  await expect(dialog.locator(':scope > [role=status]')).toBeEmpty();
});

test('celbereik over meerdere pagina’s deelt alle geselecteerde ankers zonder verborgen rijen',async ({page,request,baseURL})=>{
  const boardId=crypto.randomUUID();
  const rows=Array.from({length:253},(_,i)=>({id:'r'+i,cells:{name:'Werk '+i},hidden:i===12}));
  const result=await request.post('/api/planboards',{headers:{Origin:baseURL},data:{
    action:'create',version:0,boardId,requestId:crypto.randomUUID(),name:'Lang bord',
    document:{view:'list',columns:[{id:'name',name:'Werk'}],rows}}});
  expect(result.ok(),await result.text()).toBe(true);
  await page.goto('/index.html?app=planbord');
  const app=page.frameLocator('#appFrame');
  await app.getByRole('button',{name:'Bedrijfsplanborden'}).click();
  const board=app.getByRole('dialog',{name:'Bedrijfsplanborden'});
  await board.getByRole('combobox',{name:'Planbord',exact:true}).selectOption(boardId);
  await board.getByRole('gridcell').first().click();
  await page.keyboard.press('Control+a');
  await expect(board.getByRole('gridcell').last()).toHaveText('Werk 252');
  await board.locator('[data-act=revisions]').click();
  const dialog=app.locator('dialog.pb-revisions'), form=dialog.locator('form').first();
  await form.locator('[name=scope]').selectOption('cells-v1');
  await expect(form.locator('.share-stats')).toHaveText('Geselecteerde cellen · 252',{timeout:2000});
  await form.getByRole('button',{name:'Selectie opslaan'}).click();
  await expect(dialog.getByRole('status')).toContainText('R01');
  const saved=await request.get('/api/planboard-revisions?boardId='+boardId+'&sequence=1');
  const {revision}=await saved.json();
  expect(revision.presentation.rows).toEqual(rows.flatMap((r,i)=>r.hidden?[]:[i]));
  expect(revision.presentation.mask).toEqual(Array(252).fill('0'));
});

test('na een mislukte verversing van gasten zijn geen verouderde acties beschikbaar en kan de beheerder opnieuw laden',async ({page,request,baseURL})=>{
  const {dialog}=await openRevisions({page,request,baseURL});
  await dialog.getByRole('button',{name:'Sluiten'}).click();
  const app=page.frameLocator('#appFrame'), email='planner-test@example.test';
  let active=true, failNext=false;
  const writes=[];
  await page.route('**/api/planboards*',async route=>{
    const req=route.request();
    if(req.method()==='POST'){
      writes.push(req.postDataJSON().action);
      active=false;failNext=true;
      return route.fulfill({json:{ok:true}});
    }
    if(!new URL(req.url()).searchParams.has('members'))return route.continue();
    if(failNext){failNext=false;return route.fulfill({status:503,json:{ok:false,error:'Ophalen mislukt'}});}
    await route.fulfill({json:{ok:true,members:active?[{email}]:[],eligible:[{email}]}});
  });
  await app.getByRole('button',{name:'Delen met projectgasten'}).click();
  const share=app.locator('dialog.pb-sharing');
  const revoke=share.getByRole('button',{name:/Toegang intrekken/});
  await revoke.click();
  await expect(share.getByRole('status')).toContainText('Ophalen mislukt');
  await expect(revoke).toHaveCount(0,{timeout:1500});
  await expect(share.getByRole('button',{name:'Alleen-lezen toegang geven'})).toBeDisabled();
  await share.getByRole('button',{name:'Opnieuw laden'}).click();
  await expect(share).toContainText('Geen projectgasten met leestoegang.');
  await expect(share.getByLabel('Projectgast',{exact:true})).toHaveValue(email);
  expect(writes).toEqual(['revoke-view']);
});

test('op een smal scherm blijven delen, ontvangers en het intrekken van een persoonlijke link bereikbaar',async ({page,request,baseURL})=>{
  const {dialog,form,history,ready}=await openRevisions({page,request,baseURL},1);
  await page.setViewportSize({width:360,height:740});
  await form.locator('[name=recipients]').fill('monteur@example.test');
  await form.getByRole('button',{name:'Delen en revisie maken'}).click();
  await expect(dialog.getByRole('status')).toContainText('R02');
  await expect(history.locator('.pb-delivery')).toContainText('monteur@example.test');
  expect(await dialog.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  page.once('dialog',d=>d.accept());
  await history.getByRole('button',{name:'Link intrekken'}).click();
  await ready();
  await expect(history.locator('.pb-delivery')).toContainText('Ingetrokken');
  await expect(history.getByRole('link')).toHaveCount(0);
  await dialog.getByRole('button',{name:'Sluiten'}).click();
  await expect(dialog).toHaveCount(0);
});

test('Ctrl-klik deelt losse cellen en laat de kruisende waarden buiten de ontvangstweergave',async ({page,request,browser,baseURL})=>{
  const {dialog,form}=await openRevisions({page,request,baseURL});
  await dialog.getByRole('button',{name:'Sluiten'}).click();
  const app=page.frameLocator('#appFrame'),board=app.getByRole('dialog',{name:'Bedrijfsplanborden'});
  await board.getByRole('gridcell').first().click();
  await board.getByRole('gridcell').last().click({modifiers:['Control']});
  await board.locator('[data-act=revisions]').click();
  await form.locator('[name=scope]').selectOption('cells-v1');
  await expect(form.locator('.share-stats')).toHaveText('Geselecteerde cellen · 2');
  const email='werkverdeling@example.test';
  await form.locator('[name=recipients]').fill(email);
  await form.getByRole('button',{name:'Delen en revisie maken'}).click();
  const href=await dialog.getByRole('link',{name:'Persoonlijke link'}).getAttribute('href');
  const guest=await browser.newContext({baseURL,extraHTTPHeaders:{'X-CWS-Local-User-Email':email}});
  try{
    const reader=await guest.newPage();
    await reader.goto(href);
    await expect(reader.locator('tbody td')).toHaveText(['2026-12-14','','','Zuid']);
    const data=await guest.request.get('/api/planboard-revisions?id='+new URL(href).searchParams.get('id'));
    expect(data.ok()).toBe(true);
    const payload=await data.json();
    // Metadata timestamps can fall on the same day as an unselected cell.
    // Check the precise projection and all other fields for unintended content.
    expect(payload.revision.document.rows.map(row=>row.cells)).toEqual([
      {c0:{text:'2026-12-14'}},{c1:{text:'Zuid'}}
    ]);
    const {createdAt,...revision}=payload.revision;
    const {acknowledgedAt,expiresAt,...rest}=payload;
    expect(JSON.stringify({...rest,revision})).not.toMatch(/2026-12-15|Noord/);
  }finally{await guest.close();}
});

test('een opgeslagen revisie blijft als geslaagd vermeld als alleen het verversen is mislukt',async ({page,request,baseURL})=>{
  const {dialog,form,history,revisions,ready}=await openRevisions({page,request,baseURL},1);
  let writes=0;
  page.on('request',req=>{
    if(req.method()==='POST'&&new URL(req.url()).pathname==='/api/planboard-revisions')writes++;
  });
  await page.route('**/api/planboard-revisions?boardId=*',route=>
    route.fulfill({status:503,json:{ok:false,error:'Ophalen mislukt'}}),{times:1});
  await form.getByRole('button',{name:'Selectie opslaan'}).click();
  await ready();
  await expect(dialog.getByRole('status')).toContainText('Ophalen mislukt');
  await expect(dialog.getByRole('status')).toContainText('R02',{timeout:1500});
  await expect(history.locator('[name=recipient]')).toHaveCount(0);
  await history.getByRole('button',{name:'Historie vernieuwen'}).click();
  await ready();
  await expect(revisions).toHaveValue('2');
  await expect(revisions.locator('option')).toHaveCount(2);
  expect(writes).toBe(1);
});
