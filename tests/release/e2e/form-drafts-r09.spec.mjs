import {enableMobileEditing} from '../helpers/mobile-view.mjs';
import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {dayPlanningB0} from '../helpers/dayplanning-fixture.mjs';

const user='local-admin@cws.test';
const auth=(Origin,id)=>({Origin,'X-CWS-Local-User-Email':user,...(id?{'X-CWS-Company':id,Cookie:'cws_company='+id}:{})});
async function company({request,baseURL}){
  const res=await request.post('/api/platform',{headers:auth(baseURL),data:{name:'Concept '+crypto.randomUUID().slice(-9),ownerEmail:user,status:'active'}});
  expect(res.status()).toBe(201);
  return (await res.json()).company.id;
}
async function select({context,baseURL},companyId){
  const res=await context.request.post('/api/companies',{headers:auth(baseURL),data:{action:'select',companyId}});
  expect(res.ok()).toBe(true);
}
async function stored({request,baseURL},id){
  const res=await request.get('/api/state?payload=raw-state',{headers:auth(baseURL,id)});
  expect(res.ok()).toBe(true);
  return res;
}
async function open(args,app,lang='nl'){
  const {request,baseURL,page}=args,id=await company(args);
  const old=await stored(args,id);
  const res=await request.put('/api/state',{headers:auth(baseURL,id),data:{baseVersion:Number(old.headers()['x-cws-version']),state:dayPlanningB0()}});
  expect(res.ok()).toBe(true);
  await select(args,id);
  await page.goto('/index.html?app='+app+'&lang='+lang);
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app',app);
  return {frame:page.frameLocator('#appFrame'),id};
}
async function reloadWithPrompt(page){
  const types=[];
  page.once('dialog',async dialog=>{types.push(dialog.type());await dialog.accept();});
  await page.reload({waitUntil:'domcontentloaded'});
  expect(types).toEqual(['beforeunload']);
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
}
const draftKeys=page=>page.evaluate(()=>Object.keys(sessionStorage).filter(key=>key.startsWith('cws.form-draft.')));
for(const [width,lang,message] of [[1440,'nl','Nog niet opgeslagen'],[390,'de','Noch nicht gespeichert'],[1024,'en','Not saved yet']]){
  test('P14 restored project stays unsaved until confirmed · '+lang,async({page,context,baseURL,request})=>{
    const args={page,context,baseURL,request};
    await page.setViewportSize({width,height:900});
    const {frame:f,id}=await open(args,'gantt',lang);
    const newProject=f.locator(width<761?'#mobileNewProject':'#newProject');
    const pill=page.locator('#storagePill');
    if(width<761)await enableMobileEditing(page);
    await newProject.click();
    await expect(pill).toHaveAttribute('data-state','saved');
    await f.locator('#npName').fill('Nog na te kijken');
    await f.locator('#npNr').fill('N-020');
    await f.locator('#npDeptHours input').first().fill('16');
    await expect(pill).toHaveText(message);
    await expect(pill).toHaveAttribute('data-time','');
    if(width<761){
      await page.locator('[data-mobile-action=navigation]').click();
      await page.locator('#mobileSheet [data-mobile-action=company]').click();
    }else await page.locator('.company-switch').click();
    await expect(f.locator('#npName')).toHaveValue('Nog na te kijken');
    if(width>1300){
      await page.locator('[data-top-app=projecten]').click();
      await expect(f.locator('#npName')).toHaveValue('Nog na te kijken');
    }
    await reloadWithPrompt(page);
    expect(await (await stored(args,id)).text()).not.toContain('Nog na te kijken');
    if(width<761)await enableMobileEditing(page);
    await newProject.click();
    await expect(f.locator('#npName')).toHaveValue('Nog na te kijken');
    await expect(f.locator('#npNr')).toHaveValue('N-020');
    await expect(f.locator('#npTotal')).toContainText('16');
    await expect(pill).toHaveText(message);
    await f.locator('#npSave').click();
    await expect(f.locator('#npBackdrop')).toBeHidden();
    await expect(pill).toHaveAttribute('data-state','saved');
    expect(await draftKeys(page)).toEqual([]);
    expect((await (await stored(args,id)).json()).projects.byId['N-020'].name).toBe('Nog na te kijken');
  });
}
for(const width of [1440,390])test('P14 task notes restored only on same task · '+width,async({page,context,baseURL,request})=>{
  const args={page,context,baseURL,request};
  await page.setViewportSize({width,height:844});
  const {frame:f,id}=await open(args,'gantt');
  if(width<700)await enableMobileEditing(page);
  async function edit(task){
    const tr=f.locator('#tableRows tr[data-id="'+task+'"]');
    if(width<700)await tr.locator('.mobile-gantt-timeline-name').click();
    else await tr.locator('.taskname').dblclick();
    await expect(f.locator('#mNotes')).toBeVisible();
  }
  await edit('T-N02');
  await f.locator('#mNotes').fill('Concept montage');
  await expect(page.locator('#storagePill')).toHaveText('Nog niet opgeslagen');
  await reloadWithPrompt(page);
  if(width<700)await enableMobileEditing(page);
  await edit('T-N01');await expect(f.locator('#mNotes')).toHaveValue('');
  await f.locator('#modalClose').click();
  await edit('T-N02');await expect(f.locator('#mNotes')).toHaveValue('Concept montage');
  await f.locator('#modalClose').click();
  await expect(page.locator('#storagePill')).toHaveAttribute('data-state','saved');
  expect(await draftKeys(page)).toEqual([]);
  expect(await (await stored(args,id)).text()).not.toContain('Concept montage');
  await edit('T-N02');await expect(f.locator('#mNotes')).toHaveValue('');
});
test('H13 a private line is downloadable after another tab switches company, never shared',async({page,context,baseURL,request})=>{
  const args={page,context,baseURL,request},other=await company(args);
  const {frame:f,id}=await open(args,'capaciteit-dagplanning');
  const tag='Draft-'+crypto.randomUUID();
  await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
  await f.locator('[data-dp=layout]').selectOption('classic');
  const first=f.locator('[data-board-day]').first();
  await first.locator('header [data-action=classic-line]').click();
  const line=first.locator('[data-classic-line]').last();
  await line.locator('[data-action=classic-line]').click();
  const edit=f.locator('[data-line-column=project]');
  await edit.fill(tag);await edit.blur();
  await expect(page.locator('#storagePill')).toHaveText('Nog niet opgeslagen');
  const second=await context.newPage();
  await select(args,other);
  await second.goto('/index.html?app=capaciteit-dagplanning');
  const overlay=page.locator('.company-blocked');
  await expect(overlay).toBeVisible();
  const [download]=await Promise.all([page.waitForEvent('download'),overlay.locator('[data-action=download]').click()]);
  const raw=JSON.parse(await readFile(await download.path(),'utf8'));
  expect(raw.companyId).toBe(id);
  expect(raw.formDrafts).toMatchObject([{record:{type:'personal-line'},changes:[{field:'project',after:tag}]}]);
  expect(JSON.stringify(raw.state)).not.toContain(tag);
  expect(await (await stored(args,id)).text()).not.toContain(tag);
  expect(await (await stored(args,other)).text()).not.toContain(tag);
  expect(await draftKeys(second)).toEqual([]);
  await select(args,id);
  await reloadWithPrompt(page);
  await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
  await f.locator('[data-dp=layout]').selectOption('classic');
  await line.locator('[data-action=classic-line]').click();
  await expect(edit).toHaveValue(tag);
  await f.locator('.cws-modal-hdr .btn[aria-label="Sluiten"]').click();
  expect(await draftKeys(page)).toEqual([]);
  await second.close();
});
test('P14 a stale task note never replaces a newer value and can be copied separately',async({page,context,baseURL,request})=>{
  const args={page,context,baseURL,request};
  const {frame:f,id}=await open(args,'gantt');
  const task=f.locator('#tableRows tr[data-id="T-N02"] .taskname');
  await task.dblclick();
  await f.locator('#mNotes').fill('Mijn nog te controleren tekst');
  const old=await stored(args,id),state=await old.json();
  state.ganttV2.byProject['P-26041'].rows.find(row=>row.id==='T-N02').notes='Wijziging van collega';
  const save=await request.put('/api/state',{headers:auth(baseURL,id),data:{baseVersion:Number(old.headers()['x-cws-version']),state}});
  expect(save.ok(),await save.text()).toBe(true);
  await reloadWithPrompt(page);
  await expect(page.locator('#storagePill')).toHaveText('Concept beschikbaar');
  await task.dblclick();
  await expect(f.locator('#mNotes')).toHaveValue('Wijziging van collega');
  const [backup]=await Promise.all([page.waitForEvent('download'),f.getByRole('button',{name:'Gegevens gewijzigd. Vorig concept downloaden'}).click()]);
  expect(await readFile(await backup.path(),'utf8')).toContain('Mijn nog te controleren tekst');
  await f.locator('#modalClose').click();
  expect(await (await stored(args,id)).text()).not.toContain('Mijn nog te controleren tekst');
});
test('H13 a new company cannot see or replay the project form left in this tab',async({page,context,baseURL,request})=>{
  const args={page,context,baseURL,request},other=await company(args);
  const {frame:f,id}=await open(args,'gantt');
  await f.locator('#newProject').click();
  await f.locator('#npName').fill('Alleen bedrijf A');
  await select(args,other);
  await reloadWithPrompt(page);
  await expect(page.locator('#storagePill')).toHaveAttribute('data-state','saved');
  await f.locator('#newProject').click();
  await expect(f.locator('#npName')).toHaveValue('');
  await f.locator('#npCancel').click();
  await select(args,id);
  await page.reload();
  await expect(page.locator('#storagePill')).toHaveText('Concept beschikbaar');
  await f.locator('#newProject').click();
  await expect(f.locator('#npName')).toHaveValue('Alleen bedrijf A');
  await f.locator('#npCancel').click();
  await expect(page.locator('#storagePill')).toHaveAttribute('data-state','saved');
});
