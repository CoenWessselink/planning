import {test,expect} from '@playwright/test';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage,locale:'nl-NL',viewport:{width:390,height:844},hasTouch:true});
const secret='offline planning proef 15', cache='cws.planning.offline.v1';

async function open({request,page,baseURL}){
  const headers={'X-CWS-Local-User-Email':'local-admin@cws.test','X-CWS-Company':'internal',Origin:new URL(baseURL).origin};
  const r=await request.get('/api/state?payload=raw-state',{headers});
  const baseVersion=Number(r.headers()['x-cws-version']),state=JSON.parse(DEFAULT_STATE_JSON);
  const today='2026-12-14';
  state.projects={order:['hal'],byId:{hal:{id:'hal',nr:'T15',name:'Montagehal West',status:'Ingepland',start:today}},deptHours:[]};
  const rows=[{id:'staal',name:'Staal monteren',type:'task',department:'Engineering',hoursMode:'manual',manualHours:8,hours:8,level:0,notes:'Verborgen notitie',taskFileIds:['private-document']}];
  state.ganttV2.byProject={hal:{rows,sched:{staal:{start:today,end:today,explicitRange:true,workdays:1}},revisions:[]}};
  state.ui.selectedProjectId='hal';
  const save=await request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(baseVersion)},data:{state,baseVersion}});
  expect(save.ok(),await save.text()).toBe(true);
  await page.goto('/app/?app=gantt');
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  await expect.poll(()=>page.evaluate(()=>document.querySelector('#appFrame').contentWindow.CWSOfflineRows?.()?.rows?.length)).toBe(1);
  await page.locator('#mobileDock [data-mobile-action=more]').click();
  await page.locator('#mobileSheet [data-mobile-action=offline]').click();
  await expect(page.locator('dialog.cws-offline h3')).toContainText('Montagehal West');
}
async function store(page){
  await page.locator('dialog.cws-offline input').fill(secret);
  await page.locator('dialog.cws-offline button.primary').click();
  await expect(page.locator('dialog.cws-offline h3')).toContainText('Klaar voor offline gebruik');
  const raw=await page.evaluate(k=>localStorage.getItem(k),cache);
  expect(raw).not.toMatch(/Montagehal West|Staal monteren|Verborgen notitie|private-document|offline planning proef|local-admin@/);
  const rec=JSON.parse(raw);
  expect(rec.until-rec.when).toBeLessThanOrEqual(86400001);
}
test('offline project survives reload without network and requires a separate passphrase',async({page,request,baseURL,context})=>{
  await open({page,request,baseURL});await store(page);
  await context.setOffline(true);
  await page.reload({waitUntil:'domcontentloaded'});
  await expect(page.locator('main.cws-offline')).toContainText('Bewaard op');
  await expect(page.locator('body')).not.toContainText('Montagehal West');
  const field=page.locator('main input[type=password]');
  await field.fill('onjuiste wachtzin');await page.locator('main .primary').click();
  await expect(page.locator('main [role=alert]')).toContainText('Controleer');
  await field.fill(secret);await page.locator('main .primary').click();
  await expect(page.locator('main ol')).toContainText('Staal monteren');
  await expect(page.locator('main')).not.toContainText('Verborgen notitie');
  await expect(page.locator('main [contenteditable], main input:not([type=search])')).toHaveCount(0);
  await page.evaluate(k=>localStorage.setItem(k,JSON.stringify({...JSON.parse(localStorage.getItem(k)),until:Date.now()-1})),cache);
  await page.reload({waitUntil:'domcontentloaded'});
  await expect(page.locator('main')).toContainText('Geen geldige kopie');
  await context.setOffline(false);
  await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
});
test('offline access never uses an unauthorized account or a blocked company',async({page,request,baseURL})=>{
  await open({page,request,baseURL});await store(page);
  await page.evaluate(()=>{document.body.dataset.companyBlocked='true';});
  await expect.poll(()=>page.evaluate(k=>localStorage.getItem(k),cache)).toBeNull();
  expect(await page.evaluate(()=>window.CWSOffline.canShow())).toBe(false);
  await expect(page.locator('dialog.cws-offline')).toHaveCount(0);
});
