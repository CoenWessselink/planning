import {existsSync} from 'node:fs';
import {test, expect} from '@playwright/test';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';
test.use({storageState:internalCompanyStorage});

test('calculated hours and a work drawing survive a save and print without changing scheduled capacity',async({page,request},testInfo)=>{
  const api=await request.get('/api/planboards');
  test.skip(api.status()===404 && !existsSync(new URL('../../../functions/api/planboards.js',import.meta.url)),
    'The standalone 91002 branch does not include the 91001 board service.');
  await page.goto('/index.html?app=planbord');
  const frame=page.frameLocator('#appFrame');
  await frame.getByRole('button',{name:'Bedrijfsplanborden'}).click();
  const dialog=frame.getByRole('dialog',{name:'Bedrijfsplanborden'});
  const action=id=>dialog.locator('[data-act="'+id+'"]');
  const cell=(r,c)=>dialog.locator('[data-r="'+r+'"][data-c="'+c+'"]');
  const scheduled=()=>page.evaluate(()=>JSON.stringify(CWS.getState().planningAssignments||[]));
  const baseline=await scheduled();
  await action('new').click();
  await dialog.locator('[name=name]').fill('Montage – berekende uren');
  await dialog.locator('[name=template]').selectOption('Vrij Excel-planbord');
  await dialog.getByRole('button',{name:'Aanmaken',exact:true}).click();
  await action('row').click();
  await cell(0,0).click();
  await cell(0,0).evaluate(el=>{
    const data=new DataTransfer();
    data.setData('text/plain','4\t2,5\tVorige waarde\tWerktekening\r\n6\t3\t\t=T1');
    el.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,clipboardData:data}));
  });
  async function setField(r,c,id,input) {
    await cell(r,c).click({button:'right'});
    page.once('dialog',prompt=>prompt.accept(input));
    await action(id).click();
  }
  for(const [index,name] of ['Aantal','Uren per stuk','Montageuren','Tekening'].entries()) {
    await setField(0,index,'rename',name);
  }
  await setField(0,2,'formula','=A*B');
  await expect(cell(0,2)).toHaveText('10');
  await expect(cell(1,2)).toHaveText('18');
  await expect(cell(1,3)).toHaveText('=T1');
  await setField(0,3,'hyperlink','https://drawing.example.test/werk/42');
  const link=cell(0,3).getByRole('link',{name:'Werktekening'});
  await expect(link).toHaveAttribute('href','https://drawing.example.test/werk/42');
  await expect(link).toHaveAttribute('rel','noopener noreferrer');
  await setField(0,3,'hyperlink','data:,invalid');
  await expect(dialog.getByRole('status')).toContainText('geldig webadres');
  await expect(link).toHaveAttribute('href','https://drawing.example.test/werk/42');
  await action('save').click();
  await expect(dialog.getByRole('status')).toContainText('v2');
  await action('reload').click();
  await expect(link).toBeVisible();
  await cell(0,0).dblclick();
  await cell(0,0).locator('textarea').fill('8');
  await cell(0,0).locator('textarea').press('Enter');
  await expect(cell(0,2)).toHaveText('20');
  const copied=await cell(0,2).evaluate(el=>{
    el.click();const data=new DataTransfer();
    el.dispatchEvent(new ClipboardEvent('copy',{bubbles:true,clipboardData:data}));
    return data.getData('text/plain');
  });
  expect(copied).toBe('20');
  await action('split').click();
  await expect(dialog.locator('.pb-second-content tbody tr').first().locator('td').nth(2)).toHaveText('20');
  await expect(dialog.locator('.pb-second-content a')).toHaveText('Werktekening');
  await action('print').click();
  const preview=frame.locator('dialog.pb-output');
  const printed=preview.frameLocator('iframe').locator('tbody tr').first().locator('td');
  await expect(printed.nth(2)).toHaveText('20');
  await expect(printed.nth(3)).toHaveText('Werktekening');
  await preview.locator('[data-close]').click();
  await action('split').click();
  await page.screenshot({path:testInfo.outputPath('91002-calculated-hours-and-drawing.png')});
  await setField(0,2,'formula','');
  await expect(cell(0,2)).toHaveText('Vorige waarde');
  expect(await scheduled()).toBe(baseline);
});
