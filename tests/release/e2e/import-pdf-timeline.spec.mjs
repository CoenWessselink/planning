import {test, expect} from '@playwright/test';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage,viewport:{width:1440,height:960}});

const tasks = [
  ['Ankerplan', '2026-12-01', '2026-12-01'],
  ['Werkplaatstekeningen', '2026-12-16', '2026-12-23'],
  ['Productie', '2026-12-29', '2027-01-08'],
  ['Montage', '2027-05-03', '2027-05-07'],
  ['Controle', '2027-07-02', '2027-07-02']
];

async function seed(request,baseURL,grouped=false) {
  const headers={'X-CWS-Local-User-Email':'local-admin@cws.test','X-CWS-Company':'internal',Origin:baseURL};
  const source=await request.get('/api/state?payload=raw-state',{headers});
  const baseVersion=Number(source.headers()['x-cws-version']);
  const state=JSON.parse(DEFAULT_STATE_JSON);
  state.projects={order:['SOURCE','DEST'],byId:{
    SOURCE:{id:'SOURCE',nr:'3101',name:'Staalbouw',status:'Ingepland',start:'01-12-2026'},
    DEST:{id:'DEST',nr:'3102',name:'Lege planning',status:'Ingepland',start:'01-12-2026'}
  },deptHours:[]};
  state.ui.selectedProjectId='SOURCE';
  state.settings.tables.departments=[{id:'D1',name:'Engineering',code:'ENG',active:true},{id:'D2',name:'Montage',code:'MON',active:true}];
  const rows=tasks.map(([name],i)=>({id:'B'+i,name,level:0,type:'task',department:i%2?'D2':'D1',hoursMode:'manual',manualHours:8,hours:8,colorKey:'c1'}));
  if(grouped){
    for(const row of rows)row.level=1;
    Object.assign(rows.at(-1),{type:'milestone',milestone:true,manualHours:0,hours:0});
    rows.unshift({id:'P1',name:'Montagelijn',level:0,type:'summary',summary:true});
  }
  const sched=Object.fromEntries(tasks.map(([,start,end],i)=>['B'+i,{start,end,explicitRange:true}]));
  state.ganttV2.byProject={SOURCE:{rows,sched}};
  const saved=await request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(baseVersion)},data:{baseVersion,state}});
  expect(saved.ok(),await saved.text()).toBe(true);
}

async function printSchedule(page,scale,grouped=false) {
  await page.goto('/index.html?app=gantt');
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  const f=page.frameLocator('#appFrame');
  await expect(f.locator('#tableRows tr[data-id]')).toHaveCount(tasks.length+Number(grouped));
  await f.locator('#printBtn').click();
  await expect(f.locator('#cwsPrintConfirm')).toBeEnabled();
  await f.locator('#cwsPrint-scale').selectOption(scale);
  const preview=f.frameLocator('#cwsPrintPreview');
  await expect(preview.locator('[data-task-bar]')).toHaveCount(tasks.length-Number(grouped));
  if(grouped)await expect(preview.locator('[data-milestone]')).toHaveCount(1);
  await expect(preview.locator('[data-print-header]')).toHaveText(['Regel','Naam','Bouwkundig','Resource','Dagen']);
  const heading={day:'day',week:'week-start',month:'year'}[scale];
  await expect(preview.locator('[data-print-calendar="'+heading+'"]').first()).toBeVisible();
  const output=await page.context().newPage();
  await output.emulateMedia({media:'print'});
  await output.setContent(await f.locator('#cwsPrintPreview').getAttribute('srcdoc'));
  await output.evaluate(()=>document.fonts.ready);
  const pdf=await output.pdf({preferCSSPageSize:true,printBackground:true});
  await output.close();
  await f.getByRole('button',{name:'Afdrukvoorbeeld sluiten'}).click();
  return pdf;
}

async function storedDates(page,id){
  return page.evaluate(id=>{
    const model=CWS.getState().ganttV2.byProject[id];
    return (model?.rows||[]).map(row=>[row.name,model.sched[row.id]?.start,model.sched[row.id]?.end]);
  },id);
}

async function importSchedule(page,pdf){
  await page.locator('#workspaceImport').click();
  const dialog=page.locator('.cws-smart-import:not(.si-image-dialog)');
  const next=()=>dialog.locator('[data-si-next]').click();
  await dialog.locator('[data-si-file]').setInputFiles({name:'Planning.pdf',mimeType:'application/pdf',buffer:pdf});
  await expect(dialog.locator('[data-si-sheet]:checked')).toHaveCount(1);
  await next();
  await expect(dialog.locator('[data-si-option=target]')).toHaveValue('tasks');
  const columns=await dialog.locator('[data-si-map]').evaluateAll(nodes=>Object.fromEntries(nodes.map(n=>[n.value,n.dataset.column])));
  expect(Object.keys(columns)).toEqual(expect.arrayContaining(['task','start','end']));

  // Approve only values that exactly match the bars, without entering any date.
  const source=dialog.locator('[data-source-sheet]');
  await source.locator('summary').click();
  const proposed=await source.locator('tbody tr').evaluateAll((rows,columns)=>rows.map(row=>
    ['task','start','end'].map(key=>{
      const text=row.querySelector('[data-si-cell][data-column="'+columns[key]+'"]').value;
      return key==='task'?text:text.replace(/^(\d\d)-(\d\d)-(\d{4})$/,'$3-$2-$1');
    })
  ),columns);
  expect(proposed).toEqual(tasks);
  for(const field of await source.locator('[data-si-reviewed]').all())await field.check();
  await source.locator('[data-si-image-layout]').check();
  await next();
  await next();

  // An unnumbered PDF must never overwrite the selected source project.
  const project=dialog.locator('[data-si-project]');
  await expect(project).toHaveCount(tasks.length);
  for(let i=0;i<tasks.length;i++)await project.first().selectOption('DEST');
  await dialog.locator('[data-si-gantt-show]').click();
  await expect(dialog.locator('[data-si-reader] .reader-bars [data-task-bar]')).toHaveCount(tasks.length);
  await next();
  expect(await storedDates(page,'DEST')).toEqual([]);
  await next();
  await expect(dialog).toContainText('Import centraal opgeslagen.');
  await dialog.locator('[data-si-open]').click();
  const frame=page.frameLocator('#appFrame');
  await expect(frame.locator('#projectSel')).toHaveValue('DEST');
  await expect(frame.locator('#tableRows tr[data-id]')).toHaveCount(tasks.length);
}

for(const scale of ['week','day','month'])test('CWS Gantt PDF returns exact inclusive task dates from '+scale+' bars',async({page,request,baseURL},info)=>{
  await seed(request,baseURL);
  const pdf=await printSchedule(page,scale);
  await info.attach('cws-gantt-'+scale+'.pdf',{body:pdf,contentType:'application/pdf'});
  await importSchedule(page,pdf);
  await page.reload();
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  expect(await storedDates(page,'DEST')).toEqual(tasks);
  expect(await storedDates(page,'SOURCE')).toEqual(tasks);
});

test('A CWS phase bracket groups tasks and the centre of a milestone determines its single date',async({page,request,baseURL})=>{
  await seed(request,baseURL,true);
  const bytes=await printSchedule(page,'week',true);
  await page.locator('#workspaceImport').click();
  await expect(page.locator('.cws-smart-import[open] [data-si-file]')).toBeAttached();
  const dates=await page.evaluate(async data=>{
    const file=new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],'Planner.pdf',{type:'application/pdf'});
    const [sheet]=(await CWSImportPDF.read(file)).sheets;
    const {mapping}=CWSSmartImportModel.recognize(sheet);
    return sheet.rows.slice(1).map(row=>['task','start','end','phase','milestone'].map(field=>
      row.values[Object.keys(mapping).find(k=>mapping[k]===field)]));
  },bytes.toString('base64'));
  expect(dates).toEqual(tasks.map((task,i)=>[...task,'Montagelijn',i===tasks.length-1?'Ja':'']));
});

test('A flattened CWS PDF recovers the inclusive dates without a text layer',async({page,request,baseURL})=>{
  test.setTimeout(180000);
  // Keep the vertical today line inside Productie, including after January.
  await page.clock.setFixedTime(new Date('2027-01-02T12:00:00Z'));
  await seed(request,baseURL);
  const bytes=await printSchedule(page,'week');
  // Simulate a scanner. Print only the raster, discarding the original text,
  // links and drawing commands before handing the result to the import wizard.
  const scan=await page.evaluate(async data=>{
    const base='/assets/import-pdf/5.6.205/';
    const pdf=await import(base+'pdf.min.mjs');
    pdf.GlobalWorkerOptions.workerSrc=base+'pdf.worker.min.mjs';
    const loading=pdf.getDocument({data:Uint8Array.from(atob(data),c=>c.charCodeAt(0)),isEvalSupported:false,useWasm:false,
      standardFontDataUrl:base+'standard_fonts/',verbosity:0});
    try{
      const source=await (await loading.promise).getPage(1);
      const {width,height}=source.getViewport({scale:1});
      const viewport=source.getViewport({scale:Math.sqrt(3200000/(width*height))});
      const canvas=document.createElement('canvas');
      canvas.width=Math.ceil(viewport.width);
      canvas.height=Math.ceil(viewport.height);
      await source.render({canvasContext:canvas.getContext('2d'),viewport,background:'#fff'}).promise;
      return {data:canvas.toDataURL(),width:canvas.width,height:canvas.height};
    }finally{await loading.destroy();}
  },bytes.toString('base64'));
  const output=await page.context().newPage();
  await output.setContent('<style>@page{size:'+scan.width+'px '+scan.height+'px;margin:0}body{margin:0}img{display:block}</style><img src="'+scan.data+'">');
  await output.locator('img').evaluate(n=>n.decode());
  const pdf=await output.pdf({preferCSSPageSize:true,printBackground:true});
  await output.close();
  await page.locator('#workspaceImport').click();
  await page.locator('[data-si-file]').setInputFiles({name:'Scan.pdf',mimeType:'application/pdf',buffer:pdf});
  const image=page.locator('.si-image-dialog');
  await expect(image.locator('[data-vision=bars]')).toBeChecked();
  await image.locator('[data-image-recognize]').click();
  const review=page.locator('.sv-dialog');
  await expect(review).toBeVisible({timeout:150000});
  await expect(review.locator('[data-vision=unit]')).toHaveValue('day');
  const rows=review.locator('[data-vision-row]');
  await expect(rows).toHaveCount(tasks.length);
  for(const [i,[,start,end]] of tasks.entries()){
    await rows.nth(i).click();
    await expect(review.locator('[data-vision=start]')).toHaveValue(start);
    await expect(review.locator('[data-vision=end]')).toHaveValue(end);
  }
  await expect(review.locator('[data-vision=checked]')).not.toBeChecked();
  await review.locator('[data-vision-action=back]').click();
  expect(await storedDates(page,'DEST')).toEqual([]);
  expect(await storedDates(page,'SOURCE')).toEqual(tasks);
});
