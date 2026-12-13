import {test,expect} from '@playwright/test';
import {setupWork} from '../helpers/mobile-work.mjs';

test('Review work order time and replace actuals once, without automatically issuing scanned inventory',async({page,context,request,baseURL})=>{
  const {headers}=await setupWork({page,context,request,baseURL});
  const w=await request.get('/api/personal-work?assignmentId=A1',{headers});
  const {fingerprint}=await w.json();
  const data={assignmentId:'A1',fingerprint,kind:'hours',requestId:crypto.randomUUID(),minutes:90};
  for(let i=0;i<2;i++)expect((await request.post('/api/personal-work',{headers,data})).ok()).toBe(true);
  await page.goto('/index.html?app=capaciteit-dagplanning');
  const f=page.frameLocator('#appFrame');
  await expect(f.locator('[data-testid=dayplanning-board]')).toBeVisible();
  const open=()=>f.locator('body').evaluate(()=>window.CWS_DayPlanningDialogs.openAssignment({assignmentId:'A1'})&&true);
  await open();
  const d=f.getByTestId('dp-assignment-dialog'),field=d.locator('[name=actualHours]');
  const check=d.getByRole('button',{name:'Werkbonnen controleren'}),use=d.getByRole('button',{name:'Totaal overnemen'});
  await check.click();await expect(use).toBeVisible();
  page.once('dialog',async dialog=>dialog.accept());await use.click();await expect(field).toHaveValue('1,5');
  await d.getByTestId('dp-save').click();await expect(d).toHaveCount(0);
  await expect.poll(async()=>{const r=await request.get('/api/state?payload=raw-state',{headers});return (await r.json()).planningAssignments.find(a=>a.id==='A1').actualHours;}).toBe(1.5);
  await page.reload();await expect(f.locator('[data-testid=dayplanning-board]')).toBeVisible();
  await open();await check.click();await expect(d).toContainText('Uren 1,5');await expect(use).toBeHidden();
});
