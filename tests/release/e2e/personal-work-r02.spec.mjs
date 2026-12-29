import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {setupWork} from '../helpers/mobile-work.mjs';

const openWork=async page=>{
  await page.goto('/index.html?app=mijnwerk');
  const frame=page.frameLocator('#appFrame');
  await frame.locator('[data-work-ticket="A1"]').first().click();
  const dialog=frame.locator('dialog.personal-work');
  await expect(dialog.locator('.pw-timer')).toBeVisible();
  return dialog;
};

test.use({viewport:{width:390,height:844},hasTouch:true,isMobile:true});

test('server timer survives closing and reload, resolves a stale tab, pauses and records exactly once',async({page,context,request,baseURL})=>{
  const {headers}=await setupWork({page,context,request,baseURL});
  let dialog=await openWork(page);
  const second=await context.newPage();
  await second.clock.setFixedTime(new Date('2026-12-16T08:00:00Z'));
  const other=await openWork(second);
  const read=async()=>{const r=await request.get('/api/personal-work?assignmentId=A1',{headers});expect(r.ok(),await r.text()).toBe(true);return r.json();};
  const started=page.waitForResponse(r=>r.request().method()==='POST'&&r.url().endsWith('/api/personal-work'));
  await dialog.getByRole('button',{name:'Start',exact:true}).click();
  expect((await started).status()).toBe(200);
  await expect(dialog.locator('.pw-timer')).toContainText('Timer loopt');
  const stale=second.waitForResponse(r=>r.request().method()==='POST'&&r.url().endsWith('/api/personal-work'));
  await other.getByRole('button',{name:'Start',exact:true}).click();
  expect((await stale).status()).toBe(409);
  await expect(other.locator('.pw-timer')).toContainText('Timer loopt');
  await expect(other.locator('[role=status]').first()).toContainText('intussen gewijzigd');
  await dialog.getByRole('button',{name:'Sluiten',exact:true}).click();
  await expect.poll(async()=>(await read()).timer.elapsedSeconds).toBeGreaterThanOrEqual(1);
  dialog=await openWork(page);
  await expect(dialog.locator('.pw-timer')).toContainText('Timer loopt');
  await dialog.getByRole('button',{name:'Pauze',exact:true}).click();
  await expect(dialog.locator('.pw-timer')).toContainText('Gepauzeerd');
  const paused=await read();expect(paused.timer.elapsedSeconds).toBeGreaterThanOrEqual(1);
  await page.reload();
  await page.frameLocator('#appFrame').locator('[data-work-ticket="A1"]').first().click();
  dialog=page.frameLocator('#appFrame').locator('dialog.personal-work');
  await expect(dialog.locator('.pw-timer')).toContainText('Gepauzeerd');
  expect((await read()).timer.elapsedSeconds).toBe(paused.timer.elapsedSeconds);
  const stopped=page.waitForRequest(r=>r.method()==='POST'&&r.url().endsWith('/api/personal-work'));
  await dialog.getByRole('button',{name:'Stop en registreer',exact:true}).click();
  const stopBody=(await stopped).postDataJSON();
  await expect(dialog.locator('.pw-timer')).toContainText('Nog niet gestart');
  const once=await read();expect(once.records).toHaveLength(1);expect(once.records[0].seconds).toBe(paused.timer.elapsedSeconds);
  const replay=await request.post('/api/personal-work',{headers,data:stopBody});expect(replay.ok(),await replay.text()).toBe(true);
  expect((await replay.json()).records).toHaveLength(1);
  await page.reload();await page.frameLocator('#appFrame').locator('[data-work-ticket="A1"]').first().click();
  await expect(dialog).toContainText('Registraties · 1');
  expect(await dialog.evaluate(el=>el.scrollWidth-el.clientWidth)).toBe(0);
  await second.close();
});

test('a fault photo is really saved, restored after reload, previewed and downloaded unchanged',async({page,context,request,baseURL})=>{
  const {headers}=await setupWork({page,context,request,baseURL});
  const bytes=await readFile(new URL('../fixtures/demo-hw-014.png',import.meta.url));
  const dialog=await openWork(page);
  await dialog.getByRole('combobox').selectOption('issue');
  await dialog.locator('textarea').fill('Beschadigde aansluiting op de hoogwerker');
  await dialog.locator('input[type=file]').setInputFiles({name:'aansluiting.png',mimeType:'image/png',buffer:bytes});
  await expect(dialog.locator('.pw-capture')).toContainText('originele foto wordt');
  const upload=page.waitForResponse(r=>r.url().endsWith('/api/personal-work-photo')&&r.request().method()==='POST');
  await dialog.getByRole('button',{name:'Opslaan',exact:true}).click();
  const saved=await upload;expect(saved.status(),await saved.text()).toBe(201);
  const payload=await saved.json();expect(payload.records).toHaveLength(1);expect(payload.records[0].photo.sizeBytes).toBe(bytes.length);
  await page.reload();await page.frameLocator('#appFrame').locator('[data-work-ticket="A1"]').first().click();
  await expect(dialog).toContainText('Registraties · 1');
  await dialog.locator('details').last().locator('summary').click();
  await dialog.getByRole('button',{name:'Foto bekijken · aansluiting.png',exact:true}).click();
  await expect(dialog.locator('img.pw-fault-photo')).toBeVisible();
  await expect.poll(()=>dialog.locator('img.pw-fault-photo').evaluate(image=>image.naturalWidth)).toBeGreaterThan(0);
  const download=page.waitForEvent('download');
  await dialog.getByRole('button',{name:'Origineel downloaden',exact:true}).click();
  const original=await download;expect(original.suggestedFilename()).toBe('aansluiting.png');
  expect(await readFile(await original.path())).toEqual(bytes);
  const record=await request.get('/api/personal-work?assignmentId=A1',{headers});expect((await record.json()).records).toHaveLength(1);
  expect(await dialog.evaluate(el=>el.scrollWidth-el.clientWidth)).toBe(0);
});


test('R15 personal progress keeps its comment and photo together on phone',async({page,context,request,baseURL})=>{
  await setupWork({page,context,request,baseURL});
  const dialog=await openWork(page);
  await dialog.getByRole('combobox').selectOption('workorder');
  const progress=dialog.locator('[data-work-progress]');
  await progress.fill('105');expect(await progress.evaluate(el=>el.validity.rangeOverflow)).toBe(true);
  await progress.fill('65');
  await dialog.locator('textarea').fill('Gevelvak B gemonteerd');
  const bytes=await readFile(new URL('../fixtures/demo-hw-014.png',import.meta.url));
  await dialog.locator('input[type=file]').setInputFiles({name:'gevel.png',mimeType:'image/png',buffer:bytes});
  const waiting=page.waitForResponse(r=>r.url().endsWith('/api/personal-work-photo')&&r.request().method()==='POST');
  await dialog.getByRole('button',{name:'Opslaan',exact:true}).click();
  const response=await waiting;
  expect(response.status()).toBe(201);
  const {records}=await response.json();expect(records[0].kind).toBe('workorder');
  expect(records[0].note).toBe('[65%] Gevelvak B gemonteerd');
  await page.reload();await page.frameLocator('#appFrame').locator('[data-work-ticket="A1"]').first().click();
  await dialog.locator('details').last().locator('summary').click();
  await expect(dialog).toContainText('[65%] Gevelvak B gemonteerd');
  await dialog.getByRole('button',{name:'Foto bekijken · gevel.png',exact:true}).click();
  await expect(dialog.locator('img.pw-fault-photo')).toBeVisible();
  expect(await dialog.evaluate(el=>el.scrollWidth-el.clientWidth)).toBe(0);
});
// Field work R15
