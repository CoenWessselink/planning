import {test,expect} from '@playwright/test';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage});

test('planner publishes a full filtered board and the named guest reads and acknowledges the frozen version',async({page,browser,request,baseURL})=>{
  const pdfName='board-publication-'+Date.now()+'.pdf', bytes='%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF';
  const upload=await request.post('/api/files?name='+pdfName+'&category=planning',{
    headers:{Origin:baseURL,'Content-Type':'application/pdf'},data:bytes});
  expect(upload.status(),await upload.text()).toBe(201);
  const pdf=(await upload.json()).file;
  await page.goto('/index.html?app=planbord');
  const f=page.frameLocator('#appFrame');
  await f.getByRole('button',{name:'Bedrijfsplanborden'}).click();
  const board=f.getByRole('dialog',{name:'Bedrijfsplanborden'}),act=id=>board.locator('[data-act="'+id+'"]');
  await act('new').click();
  await board.locator('[name=name]').fill('Montage • revisie');
  await board.locator('[name=template]').selectOption('Montage');
  await board.getByRole('button',{name:'Aanmaken',exact:true}).click();
  await act('row').click();
  const cell=board.getByRole('gridcell').first();
  await cell.click();
  await cell.evaluate(el=>{const data=new DataTransfer();data.setData('text/plain','Hal A\tTeam A\r\nHal B\tTeam B');
    el.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,clipboardData:data}));});
  await expect(act('revisions')).toBeDisabled();
  await act('save').click();
  await expect(board.getByRole('status')).toContainText('v2');
  await board.getByRole('searchbox',{name:'Planbord doorzoeken'}).fill('Hal A');
  await expect(board.locator('.pb-grid-scroll tbody tr:visible')).toHaveCount(1);
  await act('revisions').click();
  const manager=f.locator('dialog.pb-revisions'),publish=manager.locator('form').first();
  await publish.getByRole('textbox',{name:/Ontvangers/}).fill('recipient@example.test');
  await expect(publish.locator('[name=scope]')).toHaveValue('visible');
  await publish.locator('[name=scope]').selectOption('full-board');
  await expect(publish.locator('[data-full-board-warning]')).toBeVisible();
  await expect(publish.locator('[data-full-board-warning]')).toContainText('Ook buiten beeld gedeeld');
  await publish.locator('[name=pdf]').selectOption(pdf.id);
  await expect(publish.getByRole('checkbox',{name:/e-mail versturen/})).not.toBeChecked();
  expect(await publish.evaluate(form=>form.checkValidity())).toBe(false);
  await expect(manager.getByRole('link')).toHaveCount(0);
  await publish.getByRole('checkbox',{name:/volledige opgeslagen bord/}).check();
  await publish.getByRole('button',{name:'Volledig bord publiceren'}).click();
  await expect(manager.getByRole('status')).toContainText('R01');
  const link=await manager.getByRole('link',{name:'Persoonlijke link'}).getAttribute('href');
  expect(link).toContain('kind=planboard');
  await manager.getByRole('button',{name:'Sluiten'}).click();
  await board.getByRole('searchbox',{name:'Planbord doorzoeken'}).fill('');
  await cell.dblclick();await cell.locator('textarea').fill('Latere wijziging');await cell.locator('textarea').press('Enter');
  await act('save').click();await expect(board.getByRole('status')).toContainText('v3');

  const guest=await browser.newContext({baseURL,extraHTTPHeaders:{'X-CWS-Local-User-Email':'recipient@example.test'}});
  try {
    const recipient=await guest.newPage();
    const english=new URL(link);english.searchParams.set('lang','en');
    await recipient.goto(english.href);
    await expect(recipient.getByRole('table')).toContainText('Hal A');
    await expect(recipient.getByRole('table')).toContainText('Hal B');
    await expect(recipient.getByRole('table')).not.toContainText('Latere wijziging');
    const pdfLink=await recipient.getByRole('link',{name:'Download original PDF'}).getAttribute('href');
    const file=await guest.request.get(pdfLink);expect(await file.text()).toBe(bytes);
    await recipient.getByRole('button',{name:'Acknowledge receipt'}).click();
    await expect(recipient.getByRole('status')).toHaveText('Receipt acknowledged');
    await recipient.reload();await expect(recipient.getByRole('button',{name:'Acknowledge receipt'})).toHaveCount(0);
    const wrong=await page.context().newPage();
    await wrong.goto(link);
    await expect(wrong.getByRole('status')).toContainText('niet beschikbaar');await expect(wrong.getByRole('table')).toHaveCount(0);
    await wrong.close();
    await act('revisions').click();
    const original=manager.locator('.pb-delivery').filter({hasText:/^recipient@example\.test/});
    await expect(original).toContainText('Ontvangst bevestigd');
    await expect(manager.locator('[data-full-board-history]')).toContainText('verborgen en gefilterde gegevens');
    const additional=manager.locator('form').last();
    await additional.getByRole('textbox').fill('other-recipient@example.test');
    await expect(additional.getByRole('checkbox',{name:/e-mail versturen/})).not.toBeChecked();
    await additional.getByRole('checkbox',{name:/e-mail versturen/}).check();
    await additional.getByRole('checkbox',{name:/volledige opgeslagen bord/}).check();
    await additional.getByRole('button',{name:'Ontvanger toevoegen'}).click();
    const extra=manager.locator('.pb-delivery').filter({hasText:/^other-recipient@example\.test/});
    await expect(manager.locator('.pb-delivery')).toHaveCount(2);
    await expect(extra).toContainText('E-mail ·');
    await expect(original).not.toContainText('E-mail ·');
    await manager.getByRole('button',{name:'Volledige links controleren'}).click();
    const review=manager.locator('[data-full-link-review]');
    const grants=review.getByRole('listitem');
    await expect(grants).toHaveCount(2);
    const target=grants.filter({hasText:/^recipient@example\.test/});
    await expect(target).toContainText('R01 · v2 · PDF');
    page.once('dialog',d=>d.dismiss());
    await target.getByRole('button',{name:'Link intrekken'}).click();
    await expect(grants).toHaveCount(2);
    expect((await guest.request.get(pdfLink)).status()).toBe(200);
    page.once('dialog',d=>d.accept());
    await target.getByRole('button',{name:'Link intrekken'}).click();
    await expect(grants).toHaveCount(1);
    await expect(grants).toContainText('other-recipient@example.test');
    await expect(original).toContainText('Ingetrokken');
    expect((await guest.request.get(pdfLink)).status()).toBe(404);
    await recipient.reload();await expect(recipient.getByRole('status')).toContainText('unavailable');
    await expect(recipient.getByRole('table')).toHaveCount(0);
  } finally {await guest.close();}
});

test('recipient sees the frozen formula and permitted drawing URL without querying live company data',async({browser,request,baseURL})=>{
  const boardId=crypto.randomUUID(),recipient='drawing-reader@example.test';
  const columns=[{id:'days',name:'Dagen'},{id:'hours',name:'Uren'},{id:'total',name:'Totaal',formula:{source:'=A*B',refs:{A:'days',B:'hours'}}},
    {id:'drawing',name:'Tekening'},{id:'note',name:'Opmerking'},{id:'legacy',name:'Oud bestand'}];
  const rows=[{id:'steel',cells:{days:'2',hours:'7,5',total:{text:'oude waarde',href:'https://example.test/unused'},
    drawing:{text:'Montagetekening',href:'https://example.test/drawing/R01'},note:{text:'Bijlage',href:'data:,example'},
    legacy:{text:'Relatief pad',href:'../document.pdf'}}}];
  const payload={action:'create',boardId,version:0,requestId:crypto.randomUUID(),name:'Revisie berekeningen',document:{view:'list',columns,rows}};
  const post=(path,data)=>request.post(path,{data,headers:{Origin:baseURL}});
  expect((await post('/api/planboards',payload)).status()).toBe(200);
  const published=await post('/api/planboard-revisions',{action:'publish',boardId,version:1,requestId:crypto.randomUUID(),originalRecipients:[recipient]});
  expect(published.status()).toBe(201);
  const id=(await published.json()).deliveries[0].id;
  rows[0].cells.days='20';rows[0].cells.drawing.href='https://example.test/drawing/R02';
  expect((await post('/api/planboards',{...payload,action:'save',requestId:crypto.randomUUID(),version:1})).status()).toBe(200);
  const guest=await browser.newContext({baseURL,extraHTTPHeaders:{'X-CWS-Local-User-Email':recipient}});
  try{
    const page=await guest.newPage(),api=[];
    page.on('request',req=>{const url=new URL(req.url());if(url.pathname.startsWith('/api/'))api.push([req.method(),url.pathname]);});
    await page.goto('/revisie/?kind=planboard&id='+id+'&lang=nl');
    const cells=page.getByRole('table').getByRole('cell');
    await expect(cells.nth(2)).toHaveText('15');await expect(cells.nth(2).getByRole('link')).toHaveCount(0);
    const drawing=cells.nth(3).getByRole('link',{name:'Montagetekening'});
    await expect(drawing).toHaveAttribute('href','https://example.test/drawing/R01');
    await expect(drawing).toHaveAttribute('rel','noopener noreferrer');
    await expect(cells.nth(4)).toHaveText('Bijlage');await expect(cells.nth(5)).toHaveText('Relatief pad');
    await expect(page.getByRole('table').getByRole('link')).toHaveCount(1);
    await expect(page.locator('table input,table textarea,table [contenteditable=true]')).toHaveCount(0);
    expect(api).toEqual([['GET','/api/planboard-revisions']]);
  }finally{await guest.close();}
});

test('filtered publication shares either the exact selected cell or the visible rows only',async({page,browser,request,baseURL})=>{
  const boardId='selected-'+Date.now();
  const document={view:'list',columns:[{id:'a',name:'Ploeg'},{id:'b',name:'Taak'}],
    rows:[{id:'r1',cells:{a:{text:'Noord',comment:'INTERN'},b:'Montage'}},
      {id:'r2',cells:{a:'Zuid',b:'Lassen'}},{id:'r3',hidden:true,cells:{a:'Noord',b:'VERBORGEN'}}]};
  const create=await request.post('/api/planboards',{headers:{Origin:baseURL},data:{
    action:'create',boardId,version:0,requestId:boardId,name:'Weekplan',document}});
  expect(create.ok(),await create.text()).toBe(true);
  await page.goto('/index.html?app=planbord');
  const app=page.frameLocator('#appFrame');
  await app.getByRole('button',{name:'Bedrijfsplanborden'}).click();
  const board=app.getByRole('dialog',{name:'Bedrijfsplanborden'});
  const chooser=board.getByRole('combobox',{name:'Planbord',exact:true});
  const search=board.getByRole('searchbox',{name:'Planbord doorzoeken'});
  await expect(chooser).toBeEnabled();
  // Hold the real server response so a fast local API cannot hide a lost filter.
  let release;
  const gate=new Promise(resolve=>{release=resolve;});
  await page.route(url=>url.pathname==='/api/planboards'&&url.searchParams.get('id')===boardId,
    async route=>{await gate;await route.continue();},{times:1});
  try{
    await chooser.selectOption(boardId);
    await expect(search).toBeDisabled();
  }finally{release();}
  await expect(search).toBeEnabled();
  await search.fill('Noord');
  await expect(board.getByRole('gridcell')).toHaveCount(2);
  await board.getByRole('gridcell').first().click();
  await board.locator('[data-act=revisions]').click();
  const manager=app.locator('dialog.pb-revisions'),form=manager.locator('form').first();
  const guest=await browser.newContext({baseURL,extraHTTPHeaders:{'X-CWS-Local-User-Email':'worker@example.test'}});
  try {
    const reader=await guest.newPage();
    for(const [scope,n] of [['cells-v1',1],['visible',2]]){
      await form.locator('[name=scope]').selectOption('full-board');
      await form.getByRole('checkbox',{name:/volledige opgeslagen bord/}).check();
      await form.locator('[name=scope]').selectOption(scope);
      await expect(form.locator('[name=pdf]')).toBeDisabled();
      const confirmation=form.locator('input[required][type=checkbox]');
      await expect(confirmation).not.toBeChecked();
      await form.locator('[name=recipients]').fill('worker@example.test');
      await form.getByRole('button',{name:'Delen en revisie maken'}).click();
      await expect(manager.getByRole('status')).toContainText('R0'+n);
      const href=await manager.getByRole('link',{name:'Persoonlijke link'}).getAttribute('href');
      await reader.goto(href);
      if(n===1)await expect(reader.getByRole('heading',{name:/Gedeelde selectie/})).toBeVisible();
      await expect(reader.locator('tbody td')).toHaveCount(n);
      await expect(reader.locator('tbody')).toContainText('Noord');
      if(n===2)await expect(reader.locator('tbody')).toContainText('Montage');
      const data=await guest.request.get('/api/planboard-revisions?id='+new URL(href).searchParams.get('id'));
      expect(data.ok()).toBeTruthy();
      expect(await data.text()).not.toMatch(n===1?/INTERN|VERBORGEN|Zuid|Lassen|Montage|Taak/:/INTERN|VERBORGEN|Zuid|Lassen/);
    }
  }finally{await guest.close();}
});
