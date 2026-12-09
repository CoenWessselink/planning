import {test,expect} from '@playwright/test';

import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import fs from 'node:fs/promises';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage});

async function download(page,button){const waiting=page.waitForEvent('download');await button.click();return fs.readFile(await(await waiting).path(),'utf8');}
test('R06 conflict pagination preserves cross-page selection and all filtered CSV and print rows',async({page,request,baseURL})=>{
  const headers={'X-CWS-Local-User-Email':'local-admin@cws.test',Origin:baseURL};
  const old=await request.get('/api/state?payload=raw-state',{headers}),version=Number(old.headers()['x-cws-version']),st=JSON.parse(DEFAULT_STATE_JSON);
  const depts=['A','B'].map(id=>({id,name:'Afdeling '+id,active:true}));st.settings.tables.departments=depts;st.departments={order:['A','B'],byId:Object.fromEntries(depts.map(d=>[d.id,d]))};
  st.projects={order:['QA'],byId:{QA:{id:'QA',nr:'QA',name:'Pagineringstest',status:'Ingepland',needHours:0}},deptHours:[]};st.ganttV2={byProject:{}};
  st.planningAssignments=Array.from({length:207},(_,i)=>({id:'QA-'+i,projectId:'QA',title:'Conflict '+(i<125?'A':'B')+' '+String(i+1).padStart(3,'0'),date:'2026-12-01',hours:0,departmentId:i<125?'A':'B',employeeIds:[],status:'gepland',source:'manual',hoursSource:'manual-assignment'}));
  const saved=await request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(version)},data:{state:st,baseVersion:version}});expect(saved.ok(),await saved.text()).toBe(true);
  await page.clock.setFixedTime(new Date('2026-12-01T10:00:00Z'));await page.goto('/app/?app=conflicten');await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','conflicten');
  const f=page.frameLocator('#appFrame'),rows=f.locator('[data-list-table] tbody tr[data-cws-row-key]');
  await expect(rows).toHaveCount(100);await expect(f.locator('[data-list-range]')).toHaveText('1–100 van 207');await expect(f.getByRole('button',{name:'Vorige pagina',exact:true})).toBeDisabled();
  await rows.first().locator('.cws-row-selector').check();await f.getByRole('button',{name:'Volgende pagina',exact:true}).click();await expect(f.locator('[data-list-range]')).toHaveText('101–200 van 207');await rows.first().locator('.cws-row-selector').check();await expect(f.locator('.cws-selection-count')).toHaveText('2 geselecteerd · 1 buiten deze pagina');
  const selected=await download(page,f.locator('[data-selection-action="export"]'));expect(selected).toContain('Conflict A 001');expect(selected).toContain('Conflict A 101');expect(selected).not.toContain('Conflict A 002');
  await f.getByRole('button',{name:'Vorige pagina',exact:true}).click();await expect(rows.first().locator('.cws-row-selector')).toBeChecked();await f.getByRole('button',{name:'Volgende pagina',exact:true}).click();await f.getByRole('button',{name:'Volgende pagina',exact:true}).click();await expect(rows).toHaveCount(7);await expect(f.getByRole('button',{name:'Volgende pagina',exact:true})).toBeDisabled();await expect(f.getByRole('button',{name:'Vorige pagina',exact:true})).toBeFocused();
  await f.locator('[data-list-department]').selectOption('A');await expect(f.locator('[data-list-range]')).toHaveText('1–100 van 125');await expect(rows).toHaveCount(100);
  const filtered=await download(page,f.locator('[data-list-export]'));expect(filtered.trim().split(/\r?\n/)).toHaveLength(126);expect(filtered).toContain('Conflict A 125');expect(filtered).not.toContain('Conflict B 126');
  const beforePrint=await page.evaluate(()=>JSON.stringify((({ui,...business})=>business)(CWS.getState())));
  await f.getByRole('button',{name:'Print conflicten',exact:true}).click();await expect(f.locator('#cwsPrintDialog')).toBeVisible();await expect(f.locator('#cwsPrintOutput')).toHaveCount(0);await expect(f.locator('#cwsPrintConfirm')).toBeEnabled();
  await expect(f.locator('#cwsPrint-selection')).toHaveValue('selected');await expect(f.frameLocator('#cwsPrintPreview').locator('[data-print-row]')).toHaveCount(2);await f.locator('#cwsPrint-selection').selectOption('current');await expect(f.frameLocator('#cwsPrintPreview').locator('[data-print-row]')).toHaveCount(125);const preview=await f.locator('#cwsPrintPreview').evaluate(el=>el.contentDocument.documentElement.outerHTML);
  await f.locator('#cwsPrintConfirm').click();await expect(f.locator('#cwsPrintStatus')).toHaveText('Afdrukvenster geopend');const print=f.locator('#cwsPrintOutput');await expect(print).toBeAttached();const printed=await print.evaluate(el=>({html:el.contentDocument.documentElement.outerHTML,count:el.contentDocument.querySelectorAll('[data-print-row]').length,text:el.contentDocument.body.textContent,controls:el.contentDocument.querySelectorAll('[data-list-next],.cws-row-selector,button,select,input').length}));expect(printed.html).toBe(preview);expect(printed.count).toBe(125);expect(printed.text).toContain('Conflict A 125');expect(printed.text).not.toContain('Conflict B 126');expect(printed.controls).toBe(0);
  await f.getByRole('button',{name:'Afdrukvoorbeeld sluiten',exact:true}).click();await expect(f.locator('#cwsPrintDialog')).toHaveCount(0);expect(await page.evaluate(()=>JSON.stringify((({ui,...business})=>business)(CWS.getState())))).toBe(beforePrint);
  await f.getByRole('button',{name:'Volgende pagina',exact:true}).click();await f.locator('[data-list-query]').fill('Conflict A 125');await expect(f.locator('[data-list-range]')).toHaveText('1–1 van 1');await expect(rows).toHaveCount(1);await rows.first().locator('[data-list-open]').click();await expect(f.locator('.cws-modal,.cp-modal').last()).toContainText('Conflict A 125');
});
