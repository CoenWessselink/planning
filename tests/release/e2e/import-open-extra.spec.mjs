import { test, expect } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { internalCompanyStorage } from '../helpers/internal-company.mjs';

const root='urn:oasis:names:tc:opendocument:xmlns:';
const mime='application/vnd.oasis.opendocument.spreadsheet';
const namespaces=['office','table','text','style'].map(k=>'xmlns:'+k+'="'+root+k+':1.0"').join(' ');
const fileXml=(rows,flat=false,more='')=>{
  const tag=flat?'document':'document-content';
  return '<office:'+tag+' '+namespaces+'><office:body><office:spreadsheet><table:table table:name="Projecten">'+rows+
    '</table:table>'+more+'</office:spreadsheet></office:body></office:'+tag+'>';
};
const text=v=>'<table:table-cell office:value-type="string"><text:p>'+v+'</text:p></table:table-cell>';
const row=(values,atts='')=>'<table:table-row '+atts+'>'+values.join('')+'</table:table-row>';
const head=row(['Projectnummer','Projectnaam','Start','Uren'].map(text));
const sample=row([
  '<table:table-cell office:value-type="float" office:value="78"><text:p>000078</text:p></table:table-cell>',
  text('Bordes<text:s text:c="2"/><text:span>A</text:span>'),
  '<table:table-cell office:value-type="date" office:date-value="2027-01-11T00:00:00"/>',
  '<table:table-cell office:value-type="float" office:value="12.5" table:formula="of:=25/2"/>',
  '<table:table-cell table:number-columns-repeated="16380"/>'
]);
const openBlank=async page=>{
  for(const path of ['scripts/growth/zip.js','js/core/import_excel.js','js/core/smart-import-open.js'])
    await page.addScriptTag({path:fileURLToPath(new URL('../../../'+path,import.meta.url))});
};
test('ODS reads native cached values and preserves source rows, sheets and zero-padded codes',async({page})=>{
  await openBlank(page);
  const xml=fileXml(head+row([],'table:number-rows-repeated="3"')+sample+
    row(['<table:table-cell table:number-columns-repeated="16384"/>'],'table:number-rows-repeated="1048571"'),
    false,'<table:table table:name="Hulp">'+row([text('test')])+'</table:table>');
  const book=await page.evaluate(async({xml,mime})=>{
    const enc=new TextEncoder();
    const zip=fflate.zipSync({mimetype:[enc.encode(mime),{level:0}],'content.xml':enc.encode(xml)});
    return CWSImportOpen.read(new File([zip],'Bouw.ODS'));
  },{xml,mime});
  expect(book.sheets.map(s=>s.name)).toEqual(['Projecten','Hulp']);
  expect(book.sheets[0].rows[1]).toEqual({rowNo:5,values:['000078','Bordes  A','2027-01-11',12.5]});
  expect(book.sheets[0].sourceFile).toBe('Bouw.ODS');
  expect(book.notices.join(' ')).toContain('formule');
});
test('FODS handles repeated cells and rows, hidden rows, percentages, bad XML and oversized data',async({page})=>{
  await openBlank(page);
  const read=xml=>page.evaluate(input=>CWSImportOpen.read(new File([input],'plan.fods')),xml);
  const table=row([text('A'),'<table:table-cell office:value-type="percentage" office:value="0.35" table:number-columns-repeated="2"/>'],'table:number-rows-repeated="2" table:visibility="collapse"');
  const book=await read(fileXml(table,true));
  expect(book.sheets[0].rows).toEqual([1,2].map(rowNo=>({rowNo,values:['A','35%','35%'],hidden:true})));
  await expect(read(fileXml(row([text('A')],'table:number-rows-repeated="1048576"'),true))).rejects.toThrow('SOURCE_LIMIT');
  await expect(read(fileXml(row(['<table:table-cell table:formula="of:=1"/>']),true))).rejects.toThrow('formule');
  await expect(read('<!DOCTYPE fake>'+fileXml(table,true))).rejects.toThrow('OpenDocument');
  await expect(read('<office:document>')).rejects.toThrow('OpenDocument');
});

test.describe('OpenDocument assistant',()=>{
  test.use({storageState:internalCompanyStorage});
  test('FODS uploads through the import button and opens the review without writing',async({page})=>{
    await page.goto('/index.html?app=projecten&lang=nl');
    await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
    const before=await page.evaluate(()=>CWS.getStateMetrics().projectCount);
    await page.locator('#workspaceImport').click();
    const d=page.locator('.cws-smart-import');
    await d.locator('[data-si-file]').setInputFiles({name:'proef.fods',mimeType:'application/xml',buffer:Buffer.from(fileXml(head+sample,true))});
    await expect(d.locator('[data-si-sheets]')).toContainText('Projecten');
    for(let i=0;i<3;i++)await d.locator('[data-si-next]').click();
    await expect(d).toContainText('000078');
    await d.locator('[data-si-close]').last().click();
    expect(await page.evaluate(()=>CWS.getStateMetrics().projectCount)).toBe(before);
  });
});
