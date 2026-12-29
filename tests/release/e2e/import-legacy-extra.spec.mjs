import {test, expect} from '@playwright/test';
import {fileURLToPath} from 'node:url';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage});
async function open(page){
  await page.goto('/index.html?app=projecten&lang=nl');
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  await page.locator('#workspaceImport').click();
  const dialog=page.locator('.cws-smart-import');
  await expect(dialog).toBeVisible();
  return dialog;
}
for(const type of ['xls','xlsb'])test('Local binary Excel reader '+type+' retains formatted codes, dates, zero and native hours',async({page,context})=>{
  const writer=await context.newPage();
  await writer.addScriptTag({path:fileURLToPath(new URL('../../../assets/import-sheetjs/xlsx.full.min.js',import.meta.url))});
  const data=await writer.evaluate(type=>{
    const wb=XLSX.utils.book_new();
    const sheet=XLSX.utils.aoa_to_sheet([['Projectnummer','Projectnaam','Start','Uren'],[14,'Trappen',46344,12.5],[15,'Bordes',46345,0]]);
    sheet.A2.z=sheet.A3.z='000000';
    sheet.C2.z=sheet.C3.z='yyyy-mm-dd';
    XLSX.utils.book_append_sheet(wb,sheet,'Metaal');
    return Array.from(new Uint8Array(XLSX.write(wb,{type:'array',bookType:type,compression:true})));
  },type);
  await writer.close();
  const d=await open(page);
  const book=await page.evaluate(async({data,type})=>CWSImportLegacy.read(new File([new Uint8Array(data)],'test.'+type)),{data,type});
  expect(book.sheets[0].rows.slice(1).map(r=>r.values)).toEqual([
    ['000014','Trappen','2026-11-18',12.5],['000015','Bordes','2026-11-19',0]]);
  expect(book.notices[0]).toContain('Macro');
  await d.locator('[data-si-file]').setInputFiles({name:'test.'+type,mimeType:'application/octet-stream',buffer:Buffer.from(data)});
  await expect(d.locator('[data-si-sheets]')).toContainText('Metaal');
  await d.locator('[data-si-close]').last().click();
});
test('Reject plain text or HTML masquerading as XLS and XLSB and files over 10 MB',async({page})=>{
  await open(page);
  const results=await page.evaluate(async()=>{
    const errors=[];
    for(const file of [new File(['<html>Test</html>'],'test.xls'),new File(['text'],'test.xlsb'),new File([new Uint8Array(10485761)],'large.xls')]){
      try{await CWSImportLegacy.read(file);}catch(e){errors.push(e.message);}
    }
    return errors;
  });
  expect(results).toHaveLength(3);
  expect(results[0]).toContain('Ongeldig');
  expect(results[1]).toContain('Ongeldig');
  expect(results[2]).toBe('SOURCE_LIMIT');
});
