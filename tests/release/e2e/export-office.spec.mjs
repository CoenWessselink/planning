import {test,expect} from '@playwright/test';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';

const files=['gantt-r02-engine','smart-import-derived','smart-import-model','import_excel','smart-import-exchange',
  'smart-import-open','smart-import-legacy','smart-import-formats','planning-export-office'];
test.beforeEach(async({page})=>{
  // A local, isolated document runs the real first-party workers without a login.
  await page.route('https://office.example/**',async route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8">'});
    if(!/^\/assets\/import-sheetjs\/(?:xlsx\.full\.min|writer|reader)\.js$/.test(path))return route.abort();
    return route.fulfill({contentType:'application/javascript',body:readFileSync(new URL('../../..'+path,import.meta.url))});
  });
  await page.goto('https://office.example/');
  for(const name of files)await page.addScriptTag({path:fileURLToPath(new URL('../../../js/core/'+name+'.js',import.meta.url))});
});

for(const format of ['xlsx','xlsm','xltx','xltm','xls','xlsb','ods','fods','xml','csv','tsv','psv','txt','json','jsonl','ndjson']){
  test('Gantt → '+format+' → reviewed CWS tasks with phase, zero hours, dates and links',async({page})=>{
    const result=await page.evaluate(async format=>{
      const data={lang:'nl',warnings:[],project:{nr:'0020',name:'Hal <Zuid> & Noord',start:'2027-01-04',end:'2027-01-06'},tasks:[
        {id:'1',type:'phase',name:'Fase'},
        {id:'2',sourceId:'0017',name:'Montage € ñ',phase:'Fase',department:'Montage',start:'2027-01-04',end:'2027-01-05',
          hours:12.345,notes:'=1+2\nregel 2\t"tekst" & € <Hoi> 風',duration:2,status:'In uitvoering',progress:12.5},
        {id:'3',sourceId:'0023',name:'Gereed',phase:'Fase',milestone:true,start:'2027-01-06',end:'2027-01-06',
          hours:0,duration:0,status:'Niet gestart',progress:0,links:[{id:'2',type:'FS',lag:1}]}]};
      const blob=await CWSExportOffice.write(format,data);
      let packageType='',formulas=false;
      if(['xlsx','xlsm','xltx','xltm'].includes(format)){
        const zip=await CWS_ExcelImport.readZip(await blob.arrayBuffer());
        packageType=await zip.getText('[Content_Types].xml');
        formulas=/<f(?:\s|>)/.test(await zip.getText('xl/worksheets/sheet1.xml'))||Object.keys(zip.entries).some(n=>/vbaProject/i.test(n));
      }
      if(format==='ods'){
        const first=await blob.slice(0,92).arrayBuffer();
        packageType=new TextDecoder().decode(new Uint8Array(first,30));
        if(new DataView(first).getUint16(8,true)!==0)throw Error('Compressed mimetype');
      }
      const book=await CWSImportFormats.read(new File([blob],'demo.'+format));
      const sheet=book.sheets[0],M=CWSSmartImportModel,opts={target:'hierarchy',mode:'both',hierarchyConfirmed:true,
        derivedConfirmed:true,hoursMeaning:'total'};
      if(!CWSExportOffice.matches(sheet))throw Error('Unexpected schema');
      sheet.sourceType='cws-office';
      const rows=M.records(sheet,M.recognize(sheet,{headerRow:1}),opts).records;
      const state={projects:{order:[],byId:{}},ganttV2:{byProject:{}},settings:{calendar:{workweek:{
        1:true,2:true,3:true,4:true,5:true,6:false,7:false}}}};
      const plan=M.buildPlan(state,rows,opts);
      if(!plan.ok)throw Error(JSON.stringify(plan.errors));
      const applied=M.apply(state,plan),model=Object.values(applied.ganttV2.byProject)[0];
      return {p:Object.values(applied.projects.byId)[0],model,formulas,packageType,notes:data.tasks[1].notes,warnings:data.warnings};
    },format);
    const [phase,task,check]=result.model.rows;
    expect(result.p).toMatchObject({name:'Hal <Zuid> & Noord',nr:'0020'});
    expect(task).toMatchObject({parentId:phase.id,name:'Montage € ñ',hours:12.345,progress:12.5,importSource:{taskId:'0017'}});
    expect(check).toMatchObject({milestone:true,hours:0,predecessor:task.id+'FS+1'});
    expect(result.model.sched[task.id]).toMatchObject({start:'2027-01-04',end:'2027-01-05'});
    expect(result.model.sched[check.id].start).toBe('2027-01-06');
    const plain=['csv','tsv','psv','txt'].includes(format);
    expect(task.notes).toBe((plain?"'":'')+result.notes);
    expect(result.formulas).toBe(false);
    if(plain)expect(result.warnings.join(' ')).toContain('apostrof');
    const signature={xltx:'template.main+xml',xltm:'template.macroEnabled.main+xml',xlsx:'sheet.main+xml',xlsm:'sheet.macroEnabled.main+xml',
      ods:'mimetypeapplication/vnd.oasis.opendocument.spreadsheet'};
    if(signature[format])expect(result.packageType).toContain(signature[format]);
  });
}
test('CSV formula-like cells are protected and missing dependency IDs prevent a misleading file',async({page})=>{
  const result=await page.evaluate(async()=>{
    const tasks=['+3',' \t=5','-1','@REF','＝5'].map((name,i)=>({id:String(i+1),name}));
    const data={lang:'en',project:{name:'Project'},tasks,warnings:[]};
    const blob=await CWSExportOffice.write('csv',data);
    const rows=CWSSmartImportModel.paste(await blob.text()).rows;
    tasks[0].links=[{id:'unavailable',type:'FS',lag:0}];
    let message='';
    try{await CWSExportOffice.write('json',data);}catch(e){message=e.message;}
    return {names:rows.slice(2).map(row=>row.values[4]),message};
  });
  expect(result.names.every(name=>name.startsWith("'"))).toBe(true);
  expect(result.message).toMatch(/predecessor/);
});
test('a long note on a legacy XLS export points to XLSX without silently shortening the text',async({page})=>{
  const result=await page.evaluate(async()=>{
    const notes='x'.repeat(6000),data={lang:'nl',project:{name:'Project'},tasks:[{id:'1',name:'Montage',notes}]};
    let message='';
    try{await CWSExportOffice.write('xls',data);}catch(e){message=e.message;}
    const file=await CWSExportOffice.write('xlsx',data);
    const book=await CWSImportFormats.read(new File([file],'demo.xlsx'));
    return [message,book.sheets[0].rows[2].values[14]===notes];
  });
  expect(result[0]).toContain('XLSX');
  expect(result[1]).toBe(true);
});
