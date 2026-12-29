import {test,expect} from '@playwright/test';
import {readFile,writeFile} from 'node:fs/promises';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage,acceptDownloads:true});
async function open(page,request,baseURL,lang='nl',width=1400){
  expect(new URL(baseURL).hostname).toBe('127.0.0.1');
  const headers={'X-CWS-Local-User-Email':'local-admin@cws.test','X-CWS-Company':'internal',Origin:new URL(baseURL).origin};
  const source=await request.get('/api/state?payload=raw-state',{headers});
  const baseVersion=Number(source.headers()['x-cws-version']),state=JSON.parse(DEFAULT_STATE_JSON);
  state.projects={order:['one','two'],byId:{one:{id:'one',nr:'007',name:'Hal west',status:'Ingepland'},two:{id:'two',nr:'008',name:'Andere hal',status:'Ingepland'}},deptHours:[]};
  const task=(id,name)=>({id,type:'task',name,level:0,department:'Montage',duration:2,status:'Niet gestart',hoursMode:'manual',manualHours:12.5});
  const dates={start:'2027-01-04',end:'2027-01-05',workdays:2,explicitRange:true};
  state.ganttV2.byProject={
    one:{rows:[{...task('existing','Kolommen'),notes:'Privétekst 44',importSource:{taskId:'0017'}},{...task('next','Montage'),predecessor:'existingFS'}],sched:{existing:dates,next:{...dates,start:'2027-01-06',end:'2027-01-07'}},revisions:[]},
    two:{rows:[task('secret','Geheim klantproject')],sched:{secret:dates},revisions:[]}
  };
  state.ui.selectedProjectId='one';state.ganttV2.ui={projectId:'one'};
  const saved=await request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(baseVersion)},data:{baseVersion,state}});
  expect(saved.ok(),await saved.text()).toBe(true);
  await page.setViewportSize({width,height:844});
  await page.goto('/index.html?app=gantt&lang='+lang);
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','gantt');
  if(width<760){
    await page.locator('[data-mobile-action=currentMode]').click();
    await page.locator('#mobileSheet [data-mobile-action=export]').click();
  }else await page.locator('#workspaceExport').click();
  const d=page.locator('.cws-export-dialog');
  await expect(d).toBeVisible();
  expect(await d.evaluate(x=>x.scrollWidth<=x.clientWidth+1&&x.getBoundingClientRect().right<=innerWidth)).toBe(true);
  await d.locator('[data-export-project]').selectOption('one');
  return d;
}
async function download(page,d,format){
  await d.locator('[data-export-format]').selectOption(format);
  await d.locator('[data-export-create]').click();
  const link=d.locator('[data-export-download]');
  await expect(link).toBeVisible({timeout:15000});
  const event=page.waitForEvent('download');await link.click();
  const file=await event;
  const buffer=await readFile(await file.path());
  expect(buffer.length).toBeGreaterThan(40);
  return {name:file.suggestedFilename(),buffer};
}
for(const offset of [0,5,10,15,20,25])test('desktop downloads preserve project isolation and extensions, group '+offset,async({page,request,baseURL})=>{
  test.setTimeout(155000);
  const d=await open(page,request,baseURL),formats=await d.locator('[data-export-format] option').evaluateAll(opts=>opts.map(o=>o.value));
  expect(formats).toEqual(["xlsx","xls","xlsb","xlsm","xltx","xltm","xml","ods","fods","mpp","mspdi","asta","xer","pmxml","p6xml","gan","pdf","png","jpg","jpeg","webp","csv","tsv","psv","txt","json","jsonl","ndjson"]);
  for(const f of formats.slice(offset,offset+5)){
    const file=await download(page,d,f);
    expect(file.name).toMatch(new RegExp('\\.'+(['mspdi','asta','p6xml'].includes(f)?'xml':f)+'$'));
    if(['json','csv','mspdi','asta','xer','p6xml','pmxml','gan','xml'].includes(f)){
      const content=file.buffer.toString();
      expect(content).toContain('Kolommen');expect(content).not.toContain('Geheim klantproject');expect(content).not.toContain('Privétekst');
    }
    if(f==='pdf')expect(file.buffer.subarray(0,4).toString()).toBe('%PDF');
  }
  if(offset!==25)return;
  await d.locator('[data-export-notes]').check();
  await expect(d.locator('[data-export-download]')).toBeHidden();
  const other=await download(page,d,'json');
  expect(other.buffer.toString()).toContain('Privétekst');
  await d.locator('[data-export-project]').selectOption('two');
  await expect(d.locator('[data-export-download]')).toBeHidden();
});
for(const [lang,width,f] of [['nl',390,'xlsx'],['en',375,'csv'],['de',360,'json'],['nl',390,'mpp']]){
  test('mobile Gantt export and reopen '+lang+' '+f,async({page,request,baseURL})=>{
    const d=await open(page,request,baseURL,lang,width);
    await expect(d.locator('h2')).toHaveText(({nl:'Planning exporteren',en:'Export schedule',de:'Terminplan exportieren'})[lang]);
    const file=await download(page,d,f);
    await d.locator('header button.btn').click();
    await page.locator('[data-mobile-action=currentMode]').click();
    await page.locator('#mobileSheet [data-mobile-action=mode]').click();
    await page.locator('[data-mobile-action=currentMode]').click();
    await page.locator('#mobileSheet [data-mobile-action=import]').click();
    const wizard=page.locator('.cws-smart-import:not(.si-image-dialog)');
    await wizard.locator('[data-si-file]').setInputFiles({...file,mimeType:'application/octet-stream'});
    await expect(wizard.locator('[data-si-sheet]').first()).toBeChecked();
    const next=wizard.locator('[data-si-next]');await next.click();
    await expect(wizard.locator('[data-si-option=target]')).toHaveValue('hierarchy');
    await wizard.locator('[data-si-option=hierarchyConfirmed]').check();
    await next.click();await next.click();
    await expect(wizard).toContainText('Kolommen');
    await expect(wizard.locator('[data-si-revision]')).toContainText(({nl:'0 nieuw',en:'0 new',de:'0 neu'})[lang]);
    expect(await wizard.locator('.si-badge.error').allTextContents()).toEqual([]);
  });
}
test('the export toolbar fits small laptops and tablets after a resize',async({page})=>{
  await page.goto('/index.html');
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  await expect(page.locator('#workspaceExport')).toBeVisible();
  for(const width of [1440,1366,1280,1241,1200,1100,1024,960,900,768]){
    await page.setViewportSize({width,height:820});
    await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),{message:'toolbar at '+width}).toBe(true);
    await expect(page.locator('#workspaceExport')).toBeInViewport();
  }
});

test('MPP download contains only the chosen schedule, even after enabling notes',async({page,request,baseURL},info)=>{
  await page.addInitScript(()=>{
    const send=Worker.prototype.postMessage;
    Worker.prototype.postMessage=function(data,...args){
      if(data?.rows&&data?.week&&data?.links)window.mockProjection=structuredClone(data);
      return send.call(this,data,...args);
    };
  });
  const d=await open(page,request,baseURL);
  await d.locator('[data-export-format]').selectOption('json');
  await d.locator('[data-export-notes]').check();
  const file=await download(page,d,'mpp');
  await expect(d.locator('[data-export-notes]')).toBeHidden();
  expect(file.name).toMatch(/\.mpp$/);
  expect(file.buffer.subarray(0,8).toString('hex')).toBe('d0cf11e0a1b11ae1');
  const projection=await page.evaluate(()=>window.mockProjection);
  expect(Object.keys(projection).sort()).toEqual(['first','links','rows','title','week']);
  expect(projection.rows.map(r=>r.name)).toEqual(['Kolommen','Montage']);
  expect(projection.links).toEqual([{from:1,to:2,kind:'FS',lag:0}]);
  for(const row of projection.rows)expect(Object.keys(row).sort()).toEqual(['days','end','group','hours','level','milestone','n','name','parent','pct','start']);
  for(const marker of ['Geheim klantproject','Privétekst 44','local-admin@cws.test','existing','0017','Andere hal']){
    expect(JSON.stringify(projection)).not.toContain(marker);
    for(const encoding of ['utf8','utf16le'])expect(file.buffer.includes(Buffer.from(marker,encoding))).toBe(false);
  }
  await writeFile(info.outputPath('CWS-Planning-Demo.mpp'),file.buffer);
  await writeFile(info.outputPath('projection.json'),JSON.stringify(projection));
  const errors=await page.evaluate(async()=>{
    const task={id:'1',name:'Montage',start:'2027-01-04',end:'2027-01-05',duration:2};
    const invalid=[[{...task,start:''}],[{...task,end:'2027-01-03'}],[{...task,name:'Montage\u202e65'}],
      [{...task,links:[{id:'2'}]},{...task,id:'2',links:[{id:'1'}]}]];
    return Promise.all(invalid.map(tasks=>window.CWSExportProjects.write('mpp',{project:{name:'Test'},tasks}).then(()=>false,()=>true)));
  });
  expect(errors).toEqual([true,true,true,true]);
});
