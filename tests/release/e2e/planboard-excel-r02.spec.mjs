import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';
const fixture=new URL('../fixtures/planboard-independent.xlsx',import.meta.url);
test.use({storageState:internalCompanyStorage});

test('an independently authored Excel file keeps values, formatting and rules through save, reload, print and download',async({page},testInfo)=>{
  await page.goto('/index.html?app=planbord');
  const frame=page.frameLocator('#appFrame');
  await frame.getByRole('button',{name:'Bedrijfsplanborden'}).click();
  const dialog=frame.getByRole('dialog',{name:'Bedrijfsplanborden'}),action=id=>dialog.locator('[data-act="'+id+'"]'),cell=(r,c)=>dialog.locator('[data-r="'+r+'"][data-c="'+c+'"]');
  const original=await page.evaluate(()=>JSON.stringify(CWS.getState().planningAssignments||[]));
  await action('new').click();
  await dialog.locator('[name=name]').fill('Montage Excel R02');
  await dialog.locator('[name=template]').selectOption('Volledig leeg planbord');
  await dialog.getByRole('button',{name:'Aanmaken',exact:true}).click();
  await expect(dialog.getByRole('status')).toContainText('v1');
  await action('excel-import').click();
  const form=dialog.locator('[data-excel-import]');
  await form.locator('[name=file]').setInputFiles(fileURLToPath(fixture));
  await expect(form.locator('[name=apply]')).toBeEnabled();
  await expect(form.locator('[name=sheet] option')).toHaveCount(2);
  await form.locator('[name=sheet]').selectOption('1');
  await expect(form.locator('[data-import-preview]')).toContainText('WP1');
  await form.locator('[name=sheet]').selectOption('0');
  await expect(form.locator('[data-import-preview]')).toContainText('Werktekening');
  await form.locator('[name=apply]').click();
  await expect(cell(0,2)).toHaveText('10');
  await expect(cell(1,2)).toHaveText('18');
  await expect(cell(0,0)).toHaveCSS('font-size','24px');
  await expect(cell(0,0)).toHaveCSS('vertical-align','bottom');
  await expect(cell(0,0)).toHaveCSS('background-color','rgb(221, 238, 255)');
  await expect(cell(0,3)).toHaveCSS('background-color','rgb(255, 204, 204)');
  await expect(cell(0,4)).toHaveText('2026-12-10');
  await expect(cell(0,4)).toHaveCSS('background-color','rgb(255, 255, 153)');
  await expect(cell(1,2)).toHaveCSS('background-color','rgb(204, 255, 204)');
  await expect(cell(0,5).locator('a')).toHaveAttribute('href','https://drawings.example.test/42?rev=2&paper=A3');
  await expect(cell(0,3)).toHaveAttribute('title','Controle voor vertrek');
  await expect(cell(2,5)).toHaveAttribute('colspan','2');
  await expect(cell(1,5)).toHaveText('=HYPERLINK("https://example.test")');
  await expect(cell(1,5).locator('a')).toHaveCount(0);
  async function format(id,value){await cell(0,0).click({button:'right'});page.once('dialog',prompt=>prompt.accept(value));await action(id).click();}
  await format('fontSize','20');
  await format('verticalAlign','middle');
  await action('conditional').click();
  const rules=dialog.locator('[data-format-rules]');
  await rules.locator('[name=operator]').selectOption('greater-than');
  await rules.locator('[name=value]').fill('5');
  await rules.locator('[name=color]').fill('#ccddff');
  await rules.getByRole('button',{name:'Toepassen',exact:true}).click();
  await expect(cell(1,0)).toHaveCSS('background-color','rgb(204, 221, 255)');
  await action('dismiss-new').click();
  await action('save').click();
  await expect(dialog.getByRole('status')).toContainText('v2');
  await action('reload').click();
  await expect(cell(0,0)).toHaveCSS('font-size','26.6667px');
  await expect(cell(0,0)).toHaveCSS('vertical-align','middle');
  await expect(cell(1,0)).toHaveCSS('background-color','rgb(204, 221, 255)');
  await cell(0,0).dblclick();
  await cell(0,0).locator('textarea').fill('10');
  await cell(0,0).locator('textarea').press('Enter');
  await expect(cell(0,2)).toHaveText('25');
  await expect(cell(0,0)).toHaveCSS('background-color','rgb(204, 221, 255)');
  await action('print').click();
  const preview=frame.locator('dialog.pb-output'),printed=preview.frameLocator('iframe').locator('tbody tr').first().locator('td');
  await expect(printed.nth(0)).toHaveCSS('font-size','26.6667px');
  await expect(printed.nth(0)).toHaveCSS('vertical-align','middle');
  await expect(printed.nth(0)).toHaveCSS('background-color','rgb(204, 221, 255)');
  await expect(printed.nth(2)).toHaveText('25');
  await expect(printed.nth(3)).toContainText('Controle voor vertrek');
  await preview.locator('[name=colours]').uncheck();
  await expect(printed.nth(0)).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
  await preview.locator('[data-close]').click();
  const download=page.waitForEvent('download');await action('excel-export').click();
  const file=await download;expect(file.suggestedFilename()).toBe('Montage Excel R02.xlsx');
  const target=testInfo.outputPath('montage-r02.xlsx');await file.saveAs(target);
  const bytes=await readFile(target);expect(bytes.subarray(0,4)).toEqual(Buffer.from([0x50,0x4b,3,4]));
  const checked=await cell(0,0).evaluate(async(_,data)=>{
    const result=await (await window.CWSBoardExcel.open(new Uint8Array(data))).sheet(0),d=result.document;
    return {read:window.CWSBoardFields.reader(d)(d.rows[0],d.columns[2].id),style:d.rows[0].cells[d.columns[0].id].style,rules:d.conditionalFormats.length,warnings:result.warnings};
  },Array.from(bytes));
  expect(checked).toMatchObject({read:'25',style:{fontSize:20,verticalAlign:'middle'},rules:4,warnings:[]});
  expect(await page.evaluate(()=>JSON.stringify(CWS.getState().planningAssignments||[]))).toBe(original);
  await page.screenshot({path:testInfo.outputPath('montage-excel-r02.png')});
});

test('workbook input rejects oversized expanded content and corruption before a board changes',async({page})=>{
  await page.goto('/api/health');
  await page.addScriptTag({url:'/js/core/planboard-fields.js'});
  await page.addScriptTag({url:'/js/core/planboard-excel.js'});
  const bytes=await readFile(fixture),inflated=Buffer.from(bytes);
  const central=inflated.indexOf(Buffer.from([0x50,0x4b,1,2]));
  inflated.writeUInt32LE(17*1024*1024,central+24);
  const outcomes=await page.evaluate(async inputs=>{
    const errors=[];
    for(const input of inputs){try{await CWSBoardExcel.open(new Uint8Array(input));errors.push('accepted');}catch(error){errors.push(error.code);}}
    return errors;
  },[Array.from(inflated),Array.from(bytes.subarray(0,bytes.length-30)),Array(30).fill(0)]);
  expect(outcomes).toEqual(['XLSX_LIMIT','XLSX_INVALID','XLSX_INVALID']);
});

test('Excel escapes preserve literal escape sequences, carriage returns and control characters',async({page})=>{
  await page.goto('/api/health');
  await page.addScriptTag({url:'/js/core/planboard-fields.js'});
  await page.addScriptTag({url:'/js/core/planboard-excel.js'});
  const expected=['_x0041_ ≤ 30','line\rreturn\nnewline\ttab','a\u0001b','_x005F_x000D_','a\ufffeb\uffffc'];
  const actual=await page.evaluate(async values=>{
    const board={name:'Escapes',document:{version:1,columns:[{id:'text',name:'Text',type:'text'}],rows:values.map((text,i)=>({id:'r'+i,cells:{text}})),freeze:{rows:1,columns:0}}};
    const data=CWSBoardExcel.write(board);
    const imported=await (await CWSBoardExcel.open(data)).sheet(0);
    return imported.document.rows.map(row=>CWSBoardFields.text(row.cells[imported.document.columns[0].id]));
  },expected);
  expect(actual).toEqual(expected);
});
