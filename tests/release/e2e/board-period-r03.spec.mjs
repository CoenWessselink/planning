import {test, expect} from '@playwright/test';
import {createHash,randomUUID} from 'node:crypto';
import {writeFile} from 'node:fs/promises';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage});

test('the scoped board, date filter, note and generated archive PDF survive a subsequent edit', async({page,request,browser,baseURL},info)=>{
  const headers={Origin:new URL(baseURL).origin};
  const boardId=randomUUID(),name='Montage · Week 51 · DEMO';
  const columns=['Dag','Ploeg','Monteurs','Bus','Tijdstip','Werkzaamheden','Benodigdheden'].map((name,i)=>({
    id:'c'+i,name,width:[110,110,185,65,125,225,190][i]
  }));
  const rows=[];
  const days=['14-12-2026','15-12-2026','16-12-2026','17-12-2026','18-12-2026'];
  const tasks=[
    ['Noord','Bram, Sam','04','07.00 – 15.30','Zernike','Hoogwerker 14','Kolommen','Dakliggers'],
    ['Oost','Kim, Joost','07','07.30 – 16.00','Morskieft','Meetset 03','Vloerliggers','Randliggers'],
    ['Service','Noor','02','08.00 – 16.30','Morsink','Tablet 03','Inmeten','Eindcontrole'],
    ['Transport','Jens','09','07.00 – 15.30','Powerspex','Transportbok 02','Frames','Zetwerk']
  ];
  days.forEach((day,d)=>tasks.forEach(([team,people,car,hours,project,tools,initial,final])=>{
    const values=[day,team,people,car,hours,project+' · '+(d<2?initial:final),tools];
    const cells=Object.fromEntries(values.map((v,i)=>['c'+i,i===0?{text:v,style:{bold:true,color:'#eaf2ff'}}:v]));
    rows.push({id:'r'+rows.length,cells});
  }));
  async function store(action,version){
    const res=await request.post('/api/planboards',{headers,data:{action,boardId,version,requestId:randomUUID(),name,document:{view:'list',columns,rows}}});
    expect(res.ok(),await res.text()).toBe(true);
  }
  await store('create',0);
  await page.goto('/index.html?app=planbord');
  const app=page.frameLocator('#appFrame');
  await app.getByRole('button',{name:'Bedrijfsplanborden'}).click();
  const board=app.getByRole('dialog',{name:'Bedrijfsplanborden'});
  await board.getByRole('combobox',{name:'Planbord',exact:true}).selectOption(boardId);
  await expect(board.getByRole('gridcell').first()).toHaveText(days[0]);
  await board.getByRole('button',{name:'Afdrukken',exact:true}).click();
  const preview=app.locator('dialog.pb-output');
  await preview.locator('[name=paper]').selectOption('A4');
  const frame=preview.frameLocator('iframe');
  await expect(frame.locator('tbody tr')).toHaveCount(rows.length);
  const generate=await page.context().newPage();
  // Give the standalone preview the same origin as the in-app srcdoc for logos and fonts.
  await generate.goto('/revisie/');
  const source=await preview.locator('iframe').getAttribute('srcdoc');
  await generate.setContent(source);
  await generate.evaluate(()=>document.fonts.ready);
  await expect(generate.locator('tbody tr')).toHaveCount(rows.length);
  await expect(generate.locator('tbody tr').first()).toContainText('Zernike · Kolommen');
  await expect(generate.locator('tbody tr').last()).toContainText('Powerspex · Zetwerk');
  expect(await generate.locator('tbody td').first().evaluate(cell=>{
    const range=document.createRange();range.selectNodeContents(cell);
    return range.getBoundingClientRect().width;
  })).toBeGreaterThan(10);
  const bytes=await generate.pdf({preferCSSPageSize:true,printBackground:true});
  await generate.close();
  await preview.locator('[data-close]').click();
  const upload=await request.post('/api/files?name=Montage-week-51-R01.pdf&category=planning',{
    headers:{...headers,'Content-Type':'application/pdf'},data:bytes
  });
  expect(upload.status(),await upload.text()).toBe(201);
  const {file}=await upload.json();
  await board.locator('[data-act=revisions]').click();
  const manager=app.locator('dialog.pb-revisions'),publish=manager.locator('form').first();
  await publish.locator('[name=start]').fill('2026-12-14');
  await publish.locator('[name=end]').fill('2026-12-13');
  expect(await publish.locator('[name=end]').evaluate(e=>e.validity.rangeUnderflow)).toBe(true);
  await publish.locator('[name=end]').fill('2026-12-18');
  await publish.locator('[name=recipients]').fill('worker@example.test');
  await publish.locator('details:has(textarea[name=note]) > summary').click();
  await publish.locator('textarea').fill('Controleer de inzet van ploeg Noord.');
  await expect(publish.locator('[name=pdf]')).toBeDisabled();
  await expect(publish.locator('[name=scope]')).toHaveValue('visible');
  await expect(publish.locator('[name=dateColumn]')).toHaveValue('c0');
  await expect(publish).toContainText('20 regels · 7 kolommen');
  await publish.locator('[name=end]').fill('2026-12-16');
  await expect(publish).toContainText('12 regels · 7 kolommen');
  await publish.locator('summary').last().click();
  await publish.locator('[name=column][value="3"]').uncheck();
  await expect(publish).toContainText('12 regels · 6 kolommen');
  await publish.locator('summary').last().click();
  await page.setViewportSize({width:1550,height:1350});
  await manager.evaluate(el=>el.scrollTop=0);
  await page.screenshot({path:info.outputPath('Delen-met-filter.png')});
  await publish.getByRole('button',{name:'Delen en revisie maken'}).click();
  await expect(manager.locator('section')).toContainText('2026-12-14 – 2026-12-16');
  await manager.getByRole('button',{name:'Volledige links controleren'}).click();
  await expect(manager.locator('[data-full-link-review]')).toContainText('Geen actieve links naar het volledige bord.');
  await manager.getByRole('button',{name:'Controle sluiten'}).click();
  const snapshot=await request.get('/api/files?category=planning&limit=100');
  const archived=(await snapshot.json()).files.find(x=>x.revision==='R01'&&x.name.startsWith('Planbord - R01'));
  expect(archived).toBeTruthy();
  const href=await manager.getByRole('link',{name:'Persoonlijke link'}).getAttribute('href');
  rows[0].cells.c5='Gewijzigd na publicatie';
  await store('save',1);
  const guest=await browser.newContext({baseURL,extraHTTPHeaders:{'X-CWS-Local-User-Email':'worker@example.test'}});
  try{
    const reader=await guest.newPage();
    await reader.goto(href);
    await expect(reader.locator('#meta')).toContainText('2026-12-14 – 2026-12-16');
    await expect(reader.locator('.revision-message')).toHaveText('Controleer de inzet van ploeg Noord.');
    await expect(reader.locator('table tbody tr')).toHaveCount(12);
    await expect(reader.locator('table thead th')).toHaveCount(6);
    await expect(reader.locator('table')).not.toContainText('17-12-2026');
    await expect(reader.locator('table')).not.toContainText('Bus');
    await reader.screenshot({path:info.outputPath('Ontvanger-selectie.png'),fullPage:true});
    await expect(reader.locator('table')).not.toContainText('Gewijzigd na publicatie');
    const pdfLink=await reader.getByRole('link',{name:'Originele PDF downloaden'}).getAttribute('href');
    const response=await guest.request.get(pdfLink);
    expect(response.status()).toBe(200);
    const pdf=await response.body();
    const original=await request.get(archived.downloadUrl);
    expect(pdf.equals(await original.body())).toBe(true);
    expect(pdf.equals(bytes)).toBe(false);
    expect(createHash('sha256').update(pdf).digest('hex')).toBe(archived.sha256);
    await writeFile(info.outputPath('CWS-Planbord-week-51-R01.pdf'),pdf);
  }finally{await guest.close();}
});
