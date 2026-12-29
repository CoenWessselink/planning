import {test,expect} from '@playwright/test';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {read} from '../../../assets/import-mpp/0.2.0/dist/mpp.js';

const archive=fileURLToPath(new URL('../../../assets/import-mpp/0.2.0/source.tar.gz',import.meta.url));
const sources=execFileSync('tar',['-tzf',archive],{encoding:'utf8'}).split(/\r?\n/).filter(name=>name.endsWith('.mpp'));
const sample=path=>execFileSync('tar',['-xOzf',archive,path],{maxBuffer:12*1024*1024});
const dialog=page=>page.locator('.cws-smart-import:not(.si-image-dialog)');
const next=d=>d.locator('[data-si-next]').click();
async function start(page){
  const id=crypto.randomUUID().slice(-10);
  await page.setExtraHTTPHeaders({'X-CWS-Local-User-Email':'mpp-'+id+'@example.test'});
  await page.goto('/beheer/?trial=1&lang=nl');
  await page.locator('#field-name').fill('MPP '+id);
  await page.locator('#field-displayName').fill('Projectleider');
  await page.locator('#field-starterDemo').selectOption('import');
  const go=page.locator('#dialogSubmit');
  await go.click();await go.click();
  const created=page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/api/companies');
  await go.click();expect((await created).status()).toBe(201);
  await go.click();
  const d=dialog(page);await expect(d).toBeVisible();
  expect(await page.evaluate(()=>CWS.getStateMetrics().projectCount)).toBe(0);
  return d;
}
test('MPP14 files use the released browser worker, keep tasks and links, and detect calendar conflicts',async({page})=>{
  test.setTimeout(110000);
  const d=await start(page);
  expect(sources.length).toBe(14);
  let passed=0,stopped=0;
  for(const src of sources){
    const name=src.split('/').pop(),file=sample(src),original=read(file).project;
    const result=await page.evaluate(async({name,b64})=>{
      const bytes=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));
      const b=await CWSImportFormats.read(new File([bytes],name));
      const s=b.sheets[0],M=CWSSmartImportModel,opts={target:b.suggestedTarget,hierarchyConfirmed:true,mode:'add',hoursMeaning:'total',derivedConfirmed:true};
      const rows=M.records(s,M.recognize(s,{headerRow:1}),opts).records;
      const run=weekend=>{
        const state={settings:{calendar:{workweek:{6:weekend,7:weekend}}},projects:{order:[],byId:{}},ganttV2:{byProject:{}}};
        const plan=M.buildPlan(state,rows,opts);
        if(!plan.ok)return {issues:[...new Set(plan.errors.map(e=>e.code))]};
        const model=Object.values(M.apply(state,plan).ganttV2.byProject)[0];
        return {issues:[],tasks:model.rows.map(t=>({name:t.name,id:t.importSource?.taskId,dates:model.sched[t.id],pred:t.predecessor}))};
      };
      return {raw:s.rows.length-2,regular:run(false),withWeekend:run(true),notices:b.notices};
    },{name,b64:file.toString('base64')});
    const tasks=original.tasks.filter(t=>t.id!==0);
    expect(result.raw,name).toBe(tasks.length);
    expect(result.withWeekend.issues,name).toEqual([]);
    expect(result.withWeekend.tasks.length,name).toBe(tasks.length);
    for(const src of tasks.filter(t=>!t.summary)){
      const imported=result.withWeekend.tasks.find(row=>row.id===String(src.id));
      expect(imported?.name,name).toBe(src.name.trim());
      if(src.start&&src.finish){
        expect(imported.dates?.start,name+' · '+src.name).toBe(src.start.slice(0,10));
        expect(imported.dates?.end,name+' · '+src.name).toBe(src.finish.slice(0,10));
      }
    }
    const blocked=tasks.some(t=>!t.milestone&&!t.summary&&t.start&&t.finish&&t.start.slice(0,10)===t.finish.slice(0,10)&&[0,6].includes(new Date(t.start).getDay()));
    if(blocked){expect(result.regular.issues,name).toContain('NO_WORKDAYS');expect(result.regular.issues.filter(c=>!['NO_WORKDAYS','PREDECESSOR_INVALID'].includes(c)),name).toEqual([]);}else expect(result.regular.issues,name).toEqual([]);
    if(blocked)stopped++;else passed++;
  }
  console.log('MPP14',JSON.stringify({normal:passed,calendarReview:stopped}));
  await expect(d).toBeVisible();
  expect(await page.evaluate(()=>CWS.getStateMetrics().projectCount)).toBe(0);
});
test('new trial company imports native MPP in Gantt and reloads with correct task dates and FS links',async({page})=>{
  const d=await start(page);
  const file=sample(sources.find(f=>f.endsWith('02_auto_basic.mpp')));
  await d.locator('[data-si-file]').setInputFiles({name:'Montage.mpp',mimeType:'application/vnd.ms-project',buffer:file});
  await expect(d.locator('[data-si-sheets]')).toContainText('Microsoft Project');
  await expect(d.locator('[data-si-notices]')).toContainText('Projectkalenders');
  await next(d);
  await expect(d.locator('[data-si-option=target]')).toHaveValue('hierarchy');
  await d.locator('[data-si-option=hierarchyConfirmed]').check();
  await next(d);await next(d);
  const issues=await d.locator('.si-badge.error').allTextContents();
  expect(issues).toEqual([]);
  expect(await page.evaluate(()=>CWS.getStateMetrics().projectCount)).toBe(0);
  await d.locator('[data-si-gantt-show]').click();
  await expect(d.locator('[data-si-reader] .revision-activities')).toContainText('Project Start');
  await next(d);await next(d);
  await expect(d).toContainText('Import centraal opgeslagen.');
  await d.locator('[data-si-open]').click();
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','gantt');
  await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  const [model]=await page.evaluate(()=>Object.values(CWS.getState().ganttV2.byProject));
  expect(model.rows).toHaveLength(19);
  const source=model.rows.find(t=>t.importSource?.taskId==='3');
  expect(model.sched[source.id].start).toBe('2026-09-01');
  expect(model.rows.find(t=>t.importSource?.taskId==='5').predecessor).toContain(source.id+'FS');
});
test('damaged MPP, JSON and Windows text do not modify an empty company during review',async({page})=>{
  const d=await start(page);
  const upload=(name,buffer)=>d.locator('[data-si-file]').setInputFiles({name,mimeType:'application/octet-stream',buffer});
  await upload('defect.mpp',Buffer.from('not a project'));
  await expect(d.locator('[data-si-error]')).toContainText('XML');
  await upload('data.json',Buffer.from('[{"ProjectCode":"0015","ProjectName":"Hal B","TotalHours":12.5}]'));
  await expect(d.locator('[data-si-sheets]')).toContainText('data.json');
  await upload('bedrijf.psv',Buffer.from('sep=|\r\nProjectcode|Projectnaam|Uren\r\n0016|Café|14','latin1'));
  await expect(d.locator('[data-si-notices]')).toContainText('1252');
  await next(d);await next(d);await next(d);
  await expect(d).toContainText('Café');
  await expect(d).toContainText('Hal B');
  await expect(d.locator('.si-badge.error')).toHaveCount(0);
  await d.locator('[data-si-close]').first().click();
  expect(await page.evaluate(()=>CWS.getStateMetrics().projectCount)).toBe(0);
});
test('a single flat Excel schedule creates one project with dates and dependencies, only after confirmation',async({page})=>{
  const d=await start(page);
  await d.locator('[data-si-file]').setInputFiles(fileURLToPath(new URL('../fixtures/import-first-project.xlsx',import.meta.url)));
  await expect(d.locator('[data-si-sheets]')).toContainText('Werkvoorbereiding');
  await next(d);
  await expect(d.locator('[data-si-option=target]')).toHaveValue('tasks');
  await d.locator('[data-si-create-project]').check();
  await d.locator('[data-si-first-name]').fill('Hal West');
  await next(d);await next(d);
  await expect(d.locator('[data-si-parent-preview]')).toContainText('Hal West');
  expect(await d.locator('.si-badge.error').allTextContents()).toEqual([]);
  expect(await page.evaluate(()=>CWS.getStateMetrics().projectCount)).toBe(0);
  await next(d);await next(d);
  await expect(d).toContainText('Import centraal opgeslagen.');
  await d.locator('[data-si-open]').click();
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','gantt');
  await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  const data=await page.evaluate(()=>{const s=CWS.getState();return {projects:Object.values(s.projects.byId),gantt:Object.values(s.ganttV2.byProject)[0]};});
  expect(data.projects).toHaveLength(1);
  expect(data.projects[0]).toMatchObject({name:'Hal West',nr:'0082'});
  expect(data.gantt.rows).toHaveLength(2);
  const [a,b]=data.gantt.rows;
  expect(a).toMatchObject({name:'Tekenen',manualHours:12.5});
  expect(b).toMatchObject({name:'Montage',manualHours:16,predecessor:a.id+'FS'});
  expect(data.gantt.sched[a.id]).toMatchObject({start:'2027-01-04',end:'2027-01-05'});
  expect(data.gantt.sched[b.id]).toMatchObject({start:'2027-01-06',end:'2027-01-07'});
});
test('a task sheet with multiple project numbers must never suggest merging them',async({page})=>{
  const d=await start(page);
  await d.locator('[data-si-paste]').fill('Projectcode\tWerkzaamheden\tManuren\n11\tLaswerk\t6\n12\tPonsen\t2');
  await d.locator('[data-si-use-paste]').click();await next(d);
  await expect(d.locator('[data-si-option=target]')).toHaveValue('tasks');
  await expect(d.locator('[data-si-create-project]')).toHaveCount(0);
});
test('Project XML exports preserve all task names and flag external dependencies for review',async({page})=>{
  test.setTimeout(80000);
  await start(page);
  const items=execFileSync('tar',['-tzf',archive],{encoding:'utf8'}).split(/\r?\n/).filter(name=>name.includes('/fixtures/mpp14/')&&name.endsWith('.xml'));
  expect(items).toHaveLength(13);
  for(const src of items){
    const name=src.split('/').pop(),file=sample(src);
    const out=await page.evaluate(async({name,b64})=>{
      const bytes=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));
      const b=await CWSImportFormats.read(new File([bytes],name));
      const M=CWSSmartImportModel,s=b.sheets[0],opts={target:b.suggestedTarget,hierarchyConfirmed:true,mode:'add',hoursMeaning:'total',derivedConfirmed:true};
      const rows=M.records(s,M.recognize(s,{headerRow:1}),opts).records;
      const state={settings:{calendar:{workweek:{6:true,7:true}}},projects:{order:[],byId:{}},ganttV2:{byProject:{}}};
      const plan=M.buildPlan(state,rows,opts);
      return {errors:plan.errors.map(e=>e.code),names:rows.slice(1).map(r=>r.values.task),notes:b.notices,links:rows.map(r=>r.values.predecessor).filter(Boolean)};
    },{name,b64:file.toString('base64')});
    expect(out.errors,name).toEqual([]);
    const ref=read(sample(src.replace(/\.xml$/,'.mpp'))).project.tasks.filter(t=>t.id!==0);
    const readNames=ref.filter(t=>!(name.startsWith('08_advanced')&&t.id===35||name.startsWith('08_external')&&t.id===5)).map(t=>t.name.trim());
    expect(out.names.slice().sort(),name).toEqual(readNames.slice().sort());
    if(name.startsWith('11_links')||name.startsWith('12_collapsed')){
      expect(out.links).toHaveLength(0);expect(out.notes.join(' ')).toContain('voorgangers');
    }
  }
});
