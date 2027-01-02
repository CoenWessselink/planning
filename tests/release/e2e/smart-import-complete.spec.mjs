import {test,expect} from '@playwright/test';
import {fileURLToPath} from 'node:url';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage});
async function seed(request,baseURL){
  const headers={'X-CWS-Local-User-Email':'local-admin@cws.test','X-CWS-Company':'internal',Origin:new URL(baseURL).origin};
  const response=await request.get('/api/state?payload=raw-state',{headers});
  const baseVersion=Number(response.headers()['x-cws-version']),state=JSON.parse(DEFAULT_STATE_JSON);
  state.projects={order:['KEEP','OTHER'],byId:{KEEP:{id:'KEEP',nr:'12',name:'Bestaande hal',needHours:80,status:'Gereed'},OTHER:{id:'OTHER',nr:'13',name:'Ander werk',status:'In te plannen'}},deptHours:[]};
  state.ganttV2.byProject={};state.ui.selectedProjectId='KEEP';
  const saved=await request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(baseVersion)},data:{baseVersion,state}});expect(saved.ok(),await saved.text()).toBe(true);
}
async function open(page){
  await page.goto('/index.html?app=projecten');await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await page.locator('#workspaceImport').click();return page.locator('.cws-smart-import');
}
const next=dialog=>dialog.locator('[data-si-next]').click();
const projects=page=>page.evaluate(()=>CWS.getState().projects);
async function paste(dialog,source){await dialog.locator('[data-si-paste]').fill(source);await dialog.locator('[data-si-use-paste]').click();}
async function preview(dialog){await next(dialog);await next(dialog);await next(dialog);}

test.beforeEach(async({request,baseURL})=>seed(request,baseURL));
test('paste, preview, confirm, reload and scoped undo preserve blank hours and another project changed later',async({page})=>{
  let dialog=await open(page);const before=await projects(page);
  await paste(dialog,'Projectnummer\tProjectnaam\tUren\tNotitie\n12\tHal aangepast\t\tControle\n0014\tNieuw project\t40 uur\tLevering');
  await preview(dialog);await expect(dialog).toContainText('1 toevoegen · 1 bijwerken');await expect(dialog).toContainText('Bestaande hal');await expect(dialog).toContainText('Hal aangepast');
  expect(await projects(page)).toEqual(before);
  await next(dialog);await next(dialog);await expect(dialog).toContainText('Import centraal opgeslagen.');
  await expect.poll(async()=>Object.values((await projects(page)).byId).length).toBe(3);
  const saved=await projects(page);expect(saved.byId.KEEP.needHours).toBe(80);expect(saved.byId.KEEP.status).toBe('Gereed');expect(saved.byId.KEEP.name).toBe('Hal aangepast');
  expect(Object.values(saved.byId).find(p=>p.nr==='0014').needHours).toBe(40);
  expect(await page.evaluate(async()=>{const result=CWS.mutate('other-project-edited',{},draft=>{draft.projects.byId.OTHER.name='Later gewijzigd';});return result.ok&&await CWS.persistNow();})).toBe(true);
  await dialog.locator('[data-si-undo]').click();await expect(dialog.locator('[data-si-error]')).toHaveText('Import teruggedraaid en centraal opgeslagen.');
  await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');const restored=await projects(page);
  expect(restored.byId.KEEP).toEqual(before.byId.KEEP);expect(restored.byId.OTHER.name).toBe('Later gewijzigd');expect(restored.order).toEqual(before.order);
});
test('weeks require an explicit year, duplicate rows can be deselected, and cancelling leaves all records untouched',async({page})=>{
  const dialog=await open(page),before=await projects(page);
  await paste(dialog,'Projectnummer\tProjectnaam\tStart\n15\tWeekproject\tW12\n15\tWeekproject\tW12');
  await preview(dialog);await expect(dialog).toContainText('Bevestig het jaar');await next(dialog);await expect(dialog.locator('[data-si-next]')).toBeDisabled();
  await dialog.locator('[data-si-back]').click();await dialog.locator('[data-si-back]').click();
  await dialog.locator('[data-si-option=year]').fill('2026');await dialog.locator('[data-si-option=yearConfirmed]').check();await next(dialog);
  await dialog.locator('[data-si-select]').last().uncheck();await next(dialog);await expect(dialog.locator('[data-si-next]')).toBeEnabled();
  await dialog.locator('[data-si-close]').last().click();expect(await projects(page)).toEqual(before);
});
test('a later change to an imported record prevents undo from overwriting that work',async({page})=>{
  const dialog=await open(page);await paste(dialog,'Projectnummer\tProjectnaam\n12\tGeïmporteerde naam');await preview(dialog);await next(dialog);await next(dialog);await expect(dialog).toContainText('Import centraal opgeslagen.');
  expect(await page.evaluate(async()=>{const result=CWS.mutate('later-record-edit',{},draft=>{draft.projects.byId.KEEP.name='Belangrijke latere wijziging';});return result.ok&&await CWS.persistNow();})).toBe(true);
  await dialog.locator('[data-si-undo]').click();await expect(dialog.locator('[data-si-error]')).toContainText('gewijzigd');expect((await projects(page)).byId.KEEP.name).toBe('Belangrijke latere wijziging');
});
test('CSV files can be reviewed together and pages beyond the first hundred remain selectable',async({page})=>{
  const dialog=await open(page),lines=Array.from({length:105},(_,i)=>`${1000+i};Project ${i};8`);
  await dialog.locator('[data-si-file]').setInputFiles([{name:'Projecten.csv',mimeType:'text/csv',buffer:Buffer.from('Projectnummer;Projectnaam;Uren\n'+lines.join('\n'))},{name:'Extra.csv',mimeType:'text/csv',buffer:Buffer.from('Projectnummer;Projectnaam;Uren\n2000;Extra project;16')}]);
  await expect(dialog.locator('[data-si-sheet]:checked')).toHaveCount(2);await preview(dialog);
  await expect(dialog).toContainText('106 toevoegen');await expect(dialog.locator('[data-si-select]')).toHaveCount(100);
  await dialog.locator('[data-si-result-page="1"]').click();await expect(dialog.locator('[data-si-select]')).toHaveCount(6);
  await dialog.locator('[data-si-page-select="false"]').click();await expect(dialog).toContainText('100 toevoegen');
  await next(dialog);await next(dialog);await expect(dialog).toContainText('Import centraal opgeslagen.');
  const data=await projects(page);expect(Object.values(data.byId).filter(p=>Number(p.nr)>=1000)).toHaveLength(100);expect(Object.values(data.byId).find(p=>p.nr==='2000')).toBeUndefined();
});
test('undated task imports use the real Gantt preview and keep dates empty through editing and reload',async({page})=>{
  const dialog=await open(page);await paste(dialog,'Projectnummer\tTaak-ID\tTaak\tUren\n12\tUNDATED\tNog uitwerken\t40');
  await next(dialog);await dialog.locator('[data-si-option=target]').selectOption('tasks');await next(dialog);await next(dialog);
  await dialog.locator('[data-si-gantt-show]').click();await expect(dialog.locator('[data-si-reader] .revision-activities')).toContainText('Nog uitwerken');
  await expect(dialog.locator('[data-si-reader] .reader-bars [data-task-bar]')).toHaveCount(0);
  expect(await page.evaluate(()=>CWS.getState().ganttV2.byProject.KEEP)).toBeUndefined();
  await next(dialog);await next(dialog);await expect(dialog).toContainText('Import centraal opgeslagen.');await dialog.locator('[data-si-open]').click();
  let f=page.frameLocator('#appFrame');await expect(f.locator('#tableRows tr[data-id]')).toHaveCount(1);await expect(f.locator('#lanes')).toContainText('Nog in te plannen');
  await f.locator('#tableRows tr[data-id] input.taskname').dblclick();await expect(f.locator('#mStart')).toHaveValue('');await expect(f.locator('#mEnd')).toHaveValue('');await f.locator('#mNotes').fill('Datum volgt later');await f.locator('#modalSave').click();
  await expect(f.locator('#modalBack')).toBeHidden();
  expect(await page.evaluate(()=>CWS.getState().ganttV2.byProject.KEEP.rows[0].notes)).toBe('Datum volgt later');
  expect(await page.evaluate(()=>CWS.persistNow())).toBe(true);await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  const model=await page.evaluate(()=>CWS.getState().ganttV2.byProject.KEEP);expect(model.sched).toEqual({});expect(model.rows[0]).toMatchObject({unscheduled:true,manualHours:40,notes:'Datum volgt later'});
});
test('a real local OCR worker reads a photo, keeps the source visible and saves only reviewed values',async({page},testInfo)=>{
  test.setTimeout(180000);const dialog=await open(page),external=[];
  page.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==new URL(page.url()).origin)external.push(r.url());});
  const png=await page.evaluate(()=>{const canvas=document.createElement('canvas');canvas.width=1100;canvas.height=300;const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,1100,300);ctx.fillStyle='black';ctx.font='bold 30px Arial';for(const [x,text]of [[30,'Projectnummer'],[365,'Projectnaam'],[905,'Uren']])ctx.fillText(text,x,65);ctx.font='32px Arial';for(const [x,text]of [[30,'0014'],[365,'Hal Noord'],[905,'80']])ctx.fillText(text,x,155);return canvas.toDataURL('image/png').split(',')[1];});
  await dialog.locator('[data-si-file]').setInputFiles({name:'bron-planning.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  const image=page.locator('.si-image-dialog');await expect(image).toBeVisible();await image.locator('[data-image-rotate]').click();await image.locator('[data-image-rotate]').click();await image.locator('[data-image-rotate]').click();await image.locator('[data-image-rotate]').click();
  await image.locator('[data-image-recognize]').click();
  // The dialog can disappear between count() and textContent(). Read both in one browser turn.
  await expect.poll(()=>image.evaluateAll(nodes=>nodes.length===0?'closed':nodes[0].querySelector('[data-image-error]')?.textContent||'recognizing'),{timeout:150000}).toBe('closed');
  await expect(dialog.locator('[data-si-sheet]:checked')).toHaveCount(1);
  await next(dialog);await expect(dialog.locator('[data-si-map][data-column="0"]')).toHaveValue('nr');await expect(dialog.locator('[data-si-map][data-column="1"]')).toHaveValue('name');await expect(dialog.locator('[data-si-map][data-column="2"]')).toHaveValue('hours');
  const source=dialog.locator('[data-source-sheet]');await source.locator('summary').click();await expect(source.locator('[data-si-image-source] img')).toBeVisible();
  const cells=source.locator('[data-si-cell][data-row="2"]');await expect(cells).toHaveCount(3);await expect(cells.nth(1)).toHaveValue(/Hal\s+Noord/i);
  // A correction is an explicit review of that field, never an OCR certainty claim.
  for(const [index,value]of ['0014','Hal Noord','80'].entries()){await cells.nth(index).fill(value);await cells.nth(index).blur();}
  await cells.nth(2).fill('81');await cells.nth(2).blur();await cells.nth(2).fill('80');await cells.nth(2).blur();
  for(const checkbox of await source.locator('[data-si-reviewed]').all())await checkbox.check();await source.locator('[data-si-image-layout]').check();
  await testInfo.attach('local-image-review',{body:await page.screenshot(),contentType:'image/png'});
  await next(dialog);await next(dialog);await expect(dialog).toContainText('1 toevoegen');await next(dialog);await next(dialog);await expect(dialog).toContainText('Import centraal opgeslagen.');
  expect(external).toEqual([]);const imported=Object.values((await projects(page)).byId).find(p=>p.nr==='0014');expect(imported).toMatchObject({name:'Hal Noord',needHours:80});expect(imported.importSource.regions.hours).toMatchObject({reviewed:true});
  expect(await page.evaluate(()=>JSON.stringify(CWS.getState()).includes('data:image/png;base64'))).toBe(false);
});

test('a colored Excel raster needs explicit meanings and preserves interrupted periods, unknown hours, preview, reload and undo',async({page})=>{
  const dialog=await open(page);
  for(const name of ['planboard-fields','planboard-excel'])if(!await page.evaluate(name=>!!window[name==='planboard-fields'?'CWSBoardFields':'CWSBoardExcel'],name))await page.addScriptTag({url:'/js/core/'+name+'.js'});
  const bytes=await page.evaluate(()=>{
    const columns=['Projectnummer','Taak-ID','Taak','Uren','2026-12-14','2026-12-15','2026-12-16','2026-12-17'].map((name,i)=>({id:'c'+i,name}));
    const cells={c0:'12',c1:'RASTER',c2:'Raster lassen',c3:''};for(const i of [4,5,7])cells['c'+i]={text:'',style:{color:'#123456'}};
    return Array.from(CWSBoardExcel.write({name:'Raster',document:{columns,rows:[{id:'one',cells}],merges:[]}}));
  });
  await dialog.locator('[data-si-file]').setInputFiles({name:'raster.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from(bytes)});
  await next(dialog);await dialog.locator('[data-si-layout]').selectOption('grid');
  await expect(dialog.locator('[data-si-option=target]')).toHaveValue('tasks');
  await dialog.locator('[data-si-color]').selectOption('planning');
  await next(dialog);await next(dialog);await expect(dialog).toContainText('Bevestig het datumgebied');
  expect(await page.evaluate(()=>CWS.getState().ganttV2.byProject.KEEP)).toBeUndefined();
  await dialog.locator('[data-si-back]').click();await dialog.locator('[data-si-grid=confirmed]').check();
  await next(dialog);await expect(dialog).toContainText('2 toevoegen');
  await dialog.locator('[data-si-gantt-show]').click();await expect(dialog.locator('[data-si-reader] .reader-bars [data-task-bar]')).toHaveCount(2);
  await next(dialog);await next(dialog);await expect(dialog).toContainText('Import centraal opgeslagen.');
  const saved=await page.evaluate(()=>CWS.getState().ganttV2.byProject.KEEP);
  expect(saved.rows.filter(row=>row.type==='task').map(row=>row.manualHours)).toEqual([null,null]);
  expect(saved.rows.map(row=>saved.sched[row.id]).filter(Boolean).map(sc=>[sc.start,sc.end])).toEqual([['2026-12-14','2026-12-15'],['2026-12-17','2026-12-17']]);
  expect(await page.evaluate(()=>CWS.getState().planningAssignments||[])).toHaveLength(0);
  await dialog.locator('[data-si-undo]').click();await expect(dialog.locator('[data-si-error]')).toHaveText('Import teruggedraaid en centraal opgeslagen.');
  await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');expect(await page.evaluate(()=>CWS.getState().ganttV2.byProject.KEEP)).toBeUndefined();
});
test('unmapped source columns stay visible and need an explicit skip decision before import',async({page})=>{
  const dialog=await open(page);await paste(dialog,'Projectnummer\tProjectnaam\tHerkomstcode\n14\tNieuwe hal\tABC-42');
  await preview(dialog);await expect(dialog.locator('.si-coverage')).toContainText('Herkomstcode');await expect(dialog).toContainText('Controleer de niet gekoppelde kolommen');
  await next(dialog);await expect(dialog.locator('[data-si-next]')).toBeDisabled();
  await dialog.locator('[data-si-coverage]').check();await expect(dialog.locator('[data-si-next]')).toBeEnabled();await next(dialog);await expect(dialog).toContainText('Import centraal opgeslagen.');
});

test('calendar import previews explicit nonworking exceptions, persists them and supports scoped undo',async({page})=>{
  const dialog=await open(page),before=await page.evaluate(()=>structuredClone(CWS.getState().settings.calendar));
  await paste(dialog,'Datum\tNiet werkbaar\n2026-12-24\tja');await next(dialog);await dialog.locator('[data-si-option=target]').selectOption('calendar');
  await next(dialog);await next(dialog);await expect(dialog).toContainText('Bevestig de doelkalender');
  expect(await page.evaluate(()=>CWS.getState().settings.calendar)).toEqual(before);
  await dialog.locator('[data-si-back]').click();await dialog.locator('[data-si-option=calendarConfirmed]').check();await next(dialog);
  await expect(dialog).toContainText('1 toevoegen');await expect(dialog.locator('.si-diff')).toContainText('2026-12-24');
  await next(dialog);await next(dialog);await expect(dialog).toContainText('Import centraal opgeslagen.');
  expect(await page.evaluate(()=>CWS.getState().settings.calendar.overrides['2026-12-24'])).toBe(true);
  await dialog.locator('[data-si-undo]').click();await expect(dialog.locator('[data-si-error]')).toHaveText('Import teruggedraaid en centraal opgeslagen.');
  await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');expect(await page.evaluate(()=>CWS.getState().settings.calendar)).toEqual(before);
});

test('a confirmed transposed source imports its real values and keeps original field coordinates',async({page})=>{
 const dialog=await open(page);await paste(dialog,'Projectnummer\t0014\nProjectnaam\tGedraaid project\nUren\t16');
 const source=dialog.locator('[data-si-region-sheet]').first();await source.locator('summary').click();await source.locator('[data-si-region-transpose]').check();await source.locator('[data-si-region-apply]').click();await expect(dialog.locator('[data-si-error]')).toContainText('Bevestig het gekozen bronbereik');
 await source.locator('[data-si-region-confirm]').check();await source.locator('[data-si-region-apply]').click();
 await expect(dialog.locator('[data-si-sheet]:checked')).toHaveCount(1);await preview(dialog);await expect(dialog).toContainText('1 toevoegen');await next(dialog);await next(dialog);await expect(dialog).toContainText('Import centraal opgeslagen.');
 const project=await page.evaluate(()=>Object.values(CWS.getState().projects.byId).find(p=>p.nr==='0014'));expect(project).toMatchObject({name:'Gedraaid project',needHours:16});expect(project.importSource.cells.nr).toMatchObject({sheet:'Geplakte cellen',row:1,column:1});expect(project.importSource.cells.name).toMatchObject({sheet:'Geplakte cellen',row:2,column:1});
});
test('separate table blocks can be chosen together without importing repeated headings as projects',async({page})=>{
 const dialog=await open(page);await paste(dialog,'Projectnummer\tProjectnaam\n0014\tEerste blok\n\nProjectnummer\tProjectnaam\n0015\tTweede blok');
 for(const proposal of ['0','1']){const source=dialog.locator('[data-si-region-sheet="Geplakte cellen"]');if(!await source.locator('[data-si-region-proposal]').isVisible())await source.locator('summary').click();await source.locator('[data-si-region-proposal]').selectOption(proposal);await source.locator('[data-si-region-confirm]').check();await source.locator('[data-si-region-apply]').click();}
 await expect(dialog.locator('[data-si-sheet]:checked')).toHaveCount(2);await preview(dialog);await expect(dialog).toContainText('2 toevoegen');await next(dialog);await next(dialog);await expect(dialog).toContainText('Import centraal opgeslagen.');const imported=Object.values((await projects(page)).byId).filter(p=>['0014','0015'].includes(p.nr));expect(imported).toHaveLength(2);expect(imported.map(p=>p.name)).toEqual(['Eerste blok','Tweede blok']);
});

test('project and task files form one confirmed composite import with the same Gantt preview and saved identities',async({page})=>{
 const dialog=await open(page);await dialog.locator('[data-si-file]').setInputFiles([{name:'Projecten.csv',mimeType:'text/csv',buffer:Buffer.from('Projectnummer;Projectnaam\n0014;Samengevoegd project')},{name:'Taken.csv',mimeType:'text/csv',buffer:Buffer.from('Projectnummer;Taak-ID;Taak;Start;Einde;Uren\n0014;T1;Samengevoegde taak;2026-12-14;2026-12-15;24')}]);
 await next(dialog);await dialog.locator('[data-si-option=target]').selectOption('mixed');await dialog.locator('[data-si-part-target="Taken.csv"]').selectOption('tasks');
 await next(dialog);await next(dialog);await expect(dialog).toContainText('Controleer en bevestig de project- en resource-identiteiten');
 expect(await page.evaluate(()=>Object.values(CWS.getState().projects.byId).some(p=>p.nr==='0014'))).toBe(false);
 await dialog.locator('[data-si-back]').click();await dialog.locator('[data-si-option=combinedKeysConfirmed]').check();await next(dialog);await expect(dialog).toContainText('2 toevoegen');
 await dialog.locator('[data-si-gantt-show]').click();await expect(dialog.locator('[data-si-reader] .revision-activities')).toContainText('Samengevoegde taak');
 await next(dialog);await next(dialog);await expect(dialog).toContainText('Import centraal opgeslagen.');
 const saved=await page.evaluate(()=>{const state=CWS.getState(),project=Object.values(state.projects.byId).find(p=>p.nr==='0014');return {project,model:state.ganttV2.byProject[project.id]};});expect(saved.model.rows).toHaveLength(1);expect(saved.model.rows[0]).toMatchObject({name:'Samengevoegde taak',manualHours:24});expect(saved.model.sched[saved.model.rows[0].id]).toMatchObject({start:'2026-12-14',end:'2026-12-15'});
 await dialog.locator('[data-si-undo]').click();await expect(dialog.locator('[data-si-error]')).toHaveText('Import teruggedraaid en centraal opgeslagen.');await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');expect(await page.evaluate(()=>Object.values(CWS.getState().projects.byId).some(p=>p.nr==='0014'))).toBe(false);
});

test('derived dates and crew hours require explicit confirmation and keep progress, actual hours and milestones separate',async({page})=>{
 const dialog=await open(page);await paste(dialog,'Projectnummer\tTaak-ID\tTaak\tStart\tDuur\tAantal personen\tUren per persoon per dag\tVoortgang %\tBestede uren\tResterende uren\tMachine-uren\tMijlpaal\tVoorgangers\n12\tA\tPloegwerk\t2026-12-14\t2\t3\t8\t50%\t8\t40\t6\tnee\t\n12\tB\tVervolg\t\t1\t\t\t\t\t\t\tnee\tAFS\n12\tC\tControlepunt\t2026-12-19\t0\t\t\t\t\t\t\tja\t');
 await next(dialog);await dialog.locator('[data-si-option=target]').selectOption('tasks');await next(dialog);await next(dialog);await expect(dialog).toContainText('Bevestig de afgeleide datums');expect(await page.evaluate(()=>CWS.getState().ganttV2.byProject.KEEP)).toBeUndefined();
 await dialog.locator('[data-si-back]').click();await dialog.locator('[data-si-option=derivedConfirmed]').check();await next(dialog);await expect(dialog).toContainText('3 toevoegen');await expect(dialog).toContainText('3 × 8 × 2 = 48');
 await dialog.locator('[data-si-gantt-show]').click();await expect(dialog.locator('[data-si-reader] .reader-bars [data-task-bar]')).toHaveCount(2);await expect(dialog.locator('[data-si-reader] .reader-bars [data-milestone]')).toHaveCount(1);
 await next(dialog);await next(dialog);await expect(dialog).toContainText('Import centraal opgeslagen.');
 const saved=await page.evaluate(()=>CWS.getState().ganttV2.byProject.KEEP),work=saved.rows.find(row=>row.importSource?.taskId==='A'),nextTask=saved.rows.find(row=>row.importSource?.taskId==='B'),milestone=saved.rows.find(row=>row.importSource?.taskId==='C');
 expect(work).toMatchObject({manualHours:48,progress:50,actualHours:8,remainingHours:40,machineHours:6,status:'In uitvoering'});expect(saved.sched[work.id]).toMatchObject({start:'2026-12-14',end:'2026-12-15'});expect(saved.sched[nextTask.id]).toMatchObject({start:'2026-12-16',end:'2026-12-16'});expect(nextTask.manualHours).toBeNull();expect(milestone.milestone).toBe(true);expect(saved.sched[milestone.id]).toMatchObject({start:'2026-12-19',end:'2026-12-19',workdays:0});
 await dialog.locator('[data-si-undo]').click();await expect(dialog.locator('[data-si-error]')).toHaveText('Import teruggedraaid en centraal opgeslagen.');await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');expect(await page.evaluate(()=>CWS.getState().ganttV2.byProject.KEEP)).toBeUndefined();
});

test('an independently authored native Excel workbook keeps formatted code zeroes and 1904-system dates',async({page})=>{
 const dialog=await open(page);await dialog.locator('[data-si-file]').setInputFiles(fileURLToPath(new URL('../fixtures/smart-import-native-formats.xlsx',import.meta.url)));await preview(dialog);await expect(dialog).toContainText('1 toevoegen');await next(dialog);await next(dialog);await expect(dialog).toContainText('Import centraal opgeslagen.');
 const project=await page.evaluate(()=>Object.values(CWS.getState().projects.byId).find(project=>project.nr==='000014'));expect(project).toMatchObject({name:'Getallen en datums',start:'2026-12-14',end:'2026-12-15',needHours:8.5});
});

test('confirmed complementary task files merge hours without importing missing names or hiding source conflicts',async({page})=>{
 const dialog=await open(page);await dialog.locator('[data-si-file]').setInputFiles([{name:'Taken.csv',mimeType:'text/csv',buffer:Buffer.from('Projectnummer;Taak-ID;Taak\n12;T1;Gekoppelde taak')},{name:'Uren.csv',mimeType:'text/csv',buffer:Buffer.from('Projectnummer;Taak-ID;Uren\n12;T1;48')}]);
 await next(dialog);await dialog.locator('[data-si-option=target]').selectOption('tasks');await dialog.locator('[data-si-option=joinMatchingTasks]').check();await next(dialog);await next(dialog);await expect(dialog).toContainText('1 toevoegen');await expect(dialog.locator('tbody .si-badge.error')).toHaveCount(0);await next(dialog);await next(dialog);await expect(dialog).toContainText('Import centraal opgeslagen.');
 const saved=await page.evaluate(()=>CWS.getState().ganttV2.byProject.KEEP);expect(saved.rows).toHaveLength(1);expect(saved.rows[0]).toMatchObject({name:'Gekoppelde taak',manualHours:48,unscheduled:true});expect(saved.rows[0].importSource.parts).toHaveLength(2);expect(saved.sched).toEqual({});
});
test('automatic proposals still need identity confirmation and explicit creation before resource workweek hours are saved',async({page})=>{
 const dialog=await open(page);await paste(dialog,'Medewerker\tE-mail\tMaandag\tDinsdag\nJan Import\tjan-import@example.test\t8\t4');await next(dialog);await dialog.locator('[data-si-option=target]').selectOption('auto');await expect(dialog.locator('[data-si-part-target]')).toHaveValue('resources');await dialog.locator('[data-si-option=combinedKeysConfirmed]').check();await next(dialog);await next(dialog);await expect(dialog).toContainText('Bevestig het bewust aanmaken');
 await dialog.locator('[data-si-back]').click();await dialog.locator('[data-si-option=createResources]').check();await next(dialog);await expect(dialog).toContainText('1 toevoegen');await next(dialog);await next(dialog);await expect(dialog).toContainText('Import centraal opgeslagen.');
 const person=await page.evaluate(()=>CWS.getState().settings.tables.employees.find(person=>person.email==='jan-import@example.test'));expect(person).toMatchObject({name:'Jan Import',ma:8,di:4,wo:0});
});


test('free board import retains unknown columns and subtotal text without creating project tasks or capacity bookings',async({page,request,baseURL})=>{
  const dialog=await open(page),before=await page.evaluate(()=>({projects:CWS.getState().projects,gantt:CWS.getState().ganttV2,assignments:CWS.getState().planningAssignments||[]}));
  await paste(dialog,'Projectnaam\tVrije code\tInspectietekst\nWerkstuk\t00017\tControle: ja; maat 12,5\nTotaal\t00018\tLosse toelichting');
  await next(dialog);await dialog.locator('[data-si-option=target]').selectOption('board');await next(dialog);await next(dialog);
  await expect(dialog).toContainText('Alle bronkolommen blijven in het vrije bord behouden.');await expect(dialog.locator('[data-si-coverage]')).toHaveCount(0);await expect(dialog).toContainText('2 toevoegen');
  expect(await page.evaluate(()=>({projects:CWS.getState().projects,gantt:CWS.getState().ganttV2,assignments:CWS.getState().planningAssignments||[]}))).toEqual(before);
  await next(dialog);const saved=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/planboards'&&response.request().method()==='POST');await next(dialog);const response=await saved;expect(response.ok(),await response.text()).toBe(true);const {board}=await response.json();await expect(dialog).toContainText('Import centraal opgeslagen.');
  const headers={'X-CWS-Local-User-Email':'local-admin@cws.test','X-CWS-Company':'internal',Origin:new URL(baseURL).origin},read=await request.get('/api/planboards?id='+encodeURIComponent(board.boardId),{headers});expect(read.ok(),await read.text()).toBe(true);const {document}= (await read.json()).board;expect(document.columns.map(column=>column.name)).toEqual(['Projectnaam','Vrije code','Inspectietekst']);expect(document.rows.map(row=>Object.values(row.cells))).toEqual([['Werkstuk','00017','Controle: ja; maat 12,5'],['Totaal','00018','Losse toelichting']]);
  await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');expect(await page.evaluate(()=>({projects:CWS.getState().projects,gantt:CWS.getState().ganttV2,assignments:CWS.getState().planningAssignments||[]}))).toEqual(before);
});

test('confirmed project hierarchy persists a real subproject and parent link visible in Projects, with phases and exact task effort in Gantt',async({page})=>{
 const raw='Hiërarchiecode\tProjectnummer\tProjectnaam\tTaak-ID\tTaak\tStart\tEinde\tUren\n1\tH100\tHoofdproject\t\t\t\t\t\n1.1\tH100-A\tMontagedeel\t\t\t\t\t\n1.1.1\t\t\t\tVoorbereiding\t\t\t\n1.1.1.1\t\t\tT1\tMontagewerk\t2026-12-14\t2026-12-14\t8';
 let dialog=await open(page);await paste(dialog,raw);await next(dialog);await dialog.locator('[data-si-option=target]').selectOption('hierarchy');await next(dialog);await next(dialog);
 await expect(dialog).toContainText('Bevestig het aanmaken en koppelen');expect(await page.evaluate(()=>CWS.getState().projects.order)).toEqual(['KEEP','OTHER']);expect(await dialog.locator('[data-si-hierarchy]').evaluateAll(nodes=>nodes.map(node=>node.value))).toEqual(['project','subproject','phase','task']);
 await dialog.locator('[data-si-option=hierarchyConfirmed]').check();await dialog.locator('[data-si-hierarchy]').last().selectOption('task');await expect(dialog.locator('[data-si-option=hierarchyConfirmed]')).not.toBeChecked();await dialog.locator('[data-si-option=hierarchyConfirmed]').check();await next(dialog);await expect(dialog).toContainText('4 toevoegen');await dialog.locator('[data-si-gantt-show]').click();await expect(dialog.locator('[data-si-reader] .reader-bars [data-task-bar]')).toHaveCount(1);await next(dialog);await expect(dialog).toContainText('Import centraal opgeslagen.');
 const result=await page.evaluate(()=>{const state=CWS.getState(),parent=Object.values(state.projects.byId).find(p=>p.nr==='H100'),child=Object.values(state.projects.byId).find(p=>p.nr==='H100-A');return{parent,child,model:state.ganttV2.byProject[child.id],parentModel:state.ganttV2.byProject[parent.id],facts:CWS.gantt.dailyFacts(state,{recalculate:true}).filter(row=>row.projectId===child.id),assignments:state.planningAssignments||[]};});expect(result.child.parentProjectId).toBe(result.parent.id);expect(result.child.projectKind).toBe('subproject');expect(result.child.importSource.hierarchy.parentProjectId).toBe(result.parent.id);expect(result.child.importSource.pastedAt).toMatch(/^\d{4}-\d\d-\d\dT/);expect(result.parentModel).toBeUndefined();expect(result.model.rows.filter(row=>row.type==='summary')).toHaveLength(1);expect(result.model.rows.filter(row=>row.type==='task')).toHaveLength(1);expect(result.model.rows.find(row=>row.type==='task').manualHours).toBe(8);expect(result.facts.reduce((sum,row)=>sum+row.hours,0)).toBe(8);expect(result.assignments).toHaveLength(0);
 await dialog.locator('[data-si-close]').first().click();const frame=page.frameLocator('#appFrame');await expect(frame.locator('#rows tr[data-cws-row-key="'+result.child.id+'"]')).toContainText('Montagedeel');await expect(frame.locator('#rows [data-project-parent="'+result.parent.id+'"]')).toContainText('Subproject van H100');await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');expect(await page.evaluate(id=>CWS.getState().projects.byId[id].parentProjectId,result.child.id)).toBe(result.parent.id);
 dialog=await open(page);await paste(dialog,raw);await next(dialog);await dialog.locator('[data-si-option=target]').selectOption('hierarchy');await dialog.locator('[data-si-option=hierarchyConfirmed]').check();await next(dialog);await next(dialog);await expect(dialog).toContainText('0 toevoegen · 0 bijwerken · 4 overslaan');
});

test('a failed central import save stays explicitly pending and retry saves the same records once',async({page,request,baseURL})=>{
 const dialog=await open(page);await paste(dialog,'Projectnummer\tProjectnaam\nRETRY1\tEenmaal opslaan');await preview(dialog);await next(dialog);let failing=true;await page.route(url=>url.pathname==='/api/state',route=>route.request().method()==='PUT'&&failing?route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({ok:false,error:'Test: tijdelijk niet beschikbaar'})}):route.continue());
 await next(dialog);await expect(dialog.locator('[data-si-error]')).toContainText('nog niet centraal bevestigd');const headers={'X-CWS-Local-User-Email':'local-admin@cws.test','X-CWS-Company':'internal',Origin:new URL(baseURL).origin};let response=await request.get('/api/state?payload=raw-state',{headers});expect(Object.values((await response.json()).projects.byId).some(project=>project.nr==='RETRY1')).toBe(false);expect(await page.evaluate(()=>CWS.hasPendingChanges())).toBe(true);
 failing=false;await dialog.locator('[data-si-next]').click();await expect(dialog).toContainText('Import centraal opgeslagen.');response=await request.get('/api/state?payload=raw-state',{headers});expect(Object.values((await response.json()).projects.byId).filter(project=>project.nr==='RETRY1')).toHaveLength(1);await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');expect(Object.values((await projects(page)).byId).filter(project=>project.nr==='RETRY1')).toHaveLength(1);
});

test('independently authored native Excel indentation proposes four explicit hierarchy types and cancellation changes nothing',async({page})=>{
 const dialog=await open(page),before=await page.evaluate(()=>JSON.stringify(CWS.getState()));await dialog.locator('[data-si-file]').setInputFiles(fileURLToPath(new URL('../fixtures/smart-import-native-hierarchy.xlsx',import.meta.url)));await next(dialog);await dialog.locator('[data-si-option=target]').selectOption('hierarchy');await next(dialog);await next(dialog);expect(await dialog.locator('[data-si-hierarchy]').evaluateAll(nodes=>nodes.map(node=>node.value))).toEqual(['project','subproject','phase','task']);await expect(dialog).toContainText('Bevestig het aanmaken en koppelen');await dialog.locator('[data-si-close]').first().click();expect(await page.evaluate(()=>JSON.stringify(CWS.getState()))).toBe(before);
});

test('notes-only field selection preserves mapped source hours, dates, phase and predecessors in the saved task',async({page})=>{
 let dialog=await open(page);await paste(dialog,'Projectnummer\tTaak-ID\tTaak\tStart\tEinde\tUren\n12\tLIMIT\tOriginal task\t2026-12-14\t2026-12-15\t8');await next(dialog);await dialog.locator('[data-si-option=target]').selectOption('tasks');await next(dialog);await next(dialog);await next(dialog);await next(dialog);await expect(dialog).toContainText('Import centraal opgeslagen.');const before=await page.evaluate(()=>structuredClone(CWS.getState().ganttV2.byProject.KEEP));await dialog.locator('[data-si-close]').first().click();
 dialog=await open(page);await paste(dialog,'Projectnummer\tTaak-ID\tTaak\tStart\tEinde\tUren\tFase\tVoorganger\tNotitie\n12\tLIMIT\tChanged task\t2026-12-18\t2026-12-19\t99\tChanged phase\tMISSING\tKeep this note');await next(dialog);await dialog.locator('[data-si-option=target]').selectOption('tasks');await next(dialog);await next(dialog);await dialog.locator('[data-si-field-updates] summary').click();const fields=await dialog.locator('[data-si-update]').evaluateAll(nodes=>nodes.map(node=>node.dataset.siUpdate));for(const field of fields)if(field!=='notes')await dialog.locator('[data-si-update="'+field+'"]').uncheck();await expect(dialog.locator('.si-badge.error')).toHaveCount(0);await next(dialog);await next(dialog);await expect(dialog).toContainText('Import centraal opgeslagen.');
 const after=await page.evaluate(()=>CWS.getState().ganttV2.byProject.KEEP);expect(after.rows).toHaveLength(1);expect(after.sched).toEqual(before.sched);const {notes,importSource,...saved}=after.rows[0],{importSource:oldSource,...old}=before.rows[0];expect(saved).toEqual(old);expect(notes).toBe('Keep this note');await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');expect(await page.evaluate(()=>CWS.getState().ganttV2.byProject.KEEP.rows[0].manualHours)).toBe(8);
});

test('reviewing derived values must be renewed after year, mapping or source corrections',async({page})=>{
 const dialog=await open(page);await paste(dialog,'Projectnummer\tTaak-ID\tTaak\tStart\tDuur\tAantal personen\tUren per persoon per dag\n12\tREVIEW\tReviewed calculation\t2026-12-14\t2\t3\t8');await next(dialog);await dialog.locator('[data-si-option=target]').selectOption('tasks');const confirm=dialog.locator('[data-si-option=derivedConfirmed]');await confirm.check();
 const year=dialog.locator('[data-si-option=year]');
 const previousYear=Number(await year.inputValue());
 expect(previousYear).toBeGreaterThan(1900);
 await year.fill(String(previousYear===2027?2028:2027));await year.blur();
 await expect(confirm).not.toBeChecked();await confirm.check();await dialog.locator('[data-si-map][data-column="6"]').selectOption('hoursPerPersonDay');await expect(confirm).not.toBeChecked();await confirm.check();const source=dialog.locator('[data-source-sheet]');await source.locator('summary').click();await source.locator('[data-si-cell][data-row="2"][data-column="6"]').fill('6');await source.locator('[data-si-cell][data-row="2"][data-column="6"]').blur();await expect(confirm).not.toBeChecked();await confirm.check();await next(dialog);await next(dialog);await expect(dialog).toContainText('3 × 6 × 2 = 36');expect(await page.evaluate(()=>CWS.getState().ganttV2.byProject.KEEP)).toBeUndefined();await next(dialog);await next(dialog);await expect(dialog).toContainText('Import centraal opgeslagen.');expect(await page.evaluate(()=>CWS.getState().ganttV2.byProject.KEEP.rows.find(row=>row.importSource?.taskId==='REVIEW').manualHours)).toBe(36);
});

test('grouped week numbers and a daily Excel band keep the original mapping and require a new confirmation after edits',async({page})=>{
  const dialog=await open(page),writes=[];
  page.on('request',req=>{if(req.method()==='PUT'&&new URL(req.url()).pathname==='/api/state')writes.push(req.url());});
  for(const name of ['planboard-fields','planboard-excel'])if(!await page.evaluate(name=>!!window[name==='planboard-fields'?'CWSBoardFields':'CWSBoardExcel'],name))await page.addScriptTag({url:'/js/core/'+name+'.js'});
  const bytes=await page.evaluate(()=>{
    const columns=Array.from({length:129},(_,i)=>({id:'c'+i,name:i?'':'Jaaroverzicht'}));
    const rows=Array.from({length:11},(_,i)=>({id:'r'+(i+2),cells:{}})),merges=[];
    rows[7].cells={c0:'Projectnummer',c1:'Taak-ID',c2:'Naam',c5:'Duur',c6:'Start',c7:'Einde',c8:'Onbekend'};
    rows[9].cells.c8='2026-12-31';
    for(let i=0;i<120;i++){
      const key='c'+(i+9),day=new Date(Date.UTC(2027,0,4+i+2*Math.floor(i/5))).toISOString().slice(0,10);
      if(i%5===0){
        rows[7].cells[key]=String(1+i/5);rows[8].cells[key]=day;
        merges.push({rows:['r9'],columns:columns.slice(i+9,i+14).map(c=>c.id)});
      }
      rows[9].cells[key]=day;
    }
    rows[10].cells={c0:'12',c1:'T-DAY',c2:'Laatste dag',c128:{text:'',style:{color:'#178346'}}};
    return Array.from(CWSBoardExcel.write({name:'Raster',document:{columns,rows,merges}}));
  });
  await dialog.locator('[data-si-file]').setInputFiles({name:'week-dag.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from(bytes)});
  await next(dialog);
  const grid=key=>dialog.locator('[data-si-grid='+key+']'),mapping=i=>dialog.locator('[data-si-map][data-column="'+i+'"]');
  await mapping(2).selectOption('task');await dialog.locator('[data-si-layout]').selectOption('grid');
  await expect(dialog.locator('[data-si-header]')).toHaveValue('9');await expect(dialog.locator('[data-si-date-row]')).toHaveValue('11');
  await expect(grid('from')).toHaveValue('10');await expect(grid('to')).toHaveValue('129');
  for(const [i,field] of [[2,'task'],[5,'duration'],[6,'start'],[7,'end']])await expect(mapping(i)).toHaveValue(field);
  await expect(dialog.locator('[data-si-cell][data-row="10"],[data-si-cell][data-row="11"]')).toHaveCount(0);
  await expect(dialog.locator('[data-si-cell][data-row="12"]')).toHaveCount(129);
  await expect(dialog.locator('[data-si-color]')).toHaveCount(1);await dialog.locator('[data-si-color]').selectOption('planning');
  await expect(grid('confirmed')).not.toBeChecked();await next(dialog);await next(dialog);await expect(dialog).toContainText('Bevestig het datumgebied');
  await dialog.locator('[data-si-back]').click();await grid('confirmed').check();
  await grid('unit').selectOption('week');await expect(grid('confirmed')).not.toBeChecked();
  await grid('unit').selectOption('day');await grid('confirmed').check();await mapping(5).selectOption('');await expect(grid('confirmed')).not.toBeChecked();
  await mapping(5).selectOption('duration');await grid('confirmed').check();
  await dialog.locator('[data-si-date-row]').selectOption('9');await expect(grid('confirmed')).not.toBeChecked();
  await dialog.locator('[data-si-date-row]').selectOption('11');await expect(mapping(2)).toHaveValue('task');
  await dialog.locator('[data-si-color]').selectOption('planning');await grid('confirmed').check();await next(dialog);
  await expect(dialog).toContainText('1 toevoegen');await expect(dialog).toContainText('Laatste dag');
  await dialog.locator('[data-si-gantt-show]').click();await expect(dialog.locator('[data-si-reader] .reader-bars [data-task-bar]')).toHaveCount(1);
  expect(await page.evaluate(()=>CWS.getState().ganttV2.byProject.KEEP)).toBeUndefined();expect(writes).toEqual([]);
});

test('reviewing numeric Werk, a completion week and a department suffix keeps the original project date and counts its hours once',async({page})=>{
  const dialog=await open(page);
  await dialog.locator('[data-si-close]').last().click();
  expect(await page.evaluate(async()=>{
    const result=CWS.mutate('import-fixture',{},draft=>{
      draft.settings.tables.departments=[{id:'m',name:'Montage',active:true},{id:'p',name:'Productie',active:true}];
      Object.assign(draft.projects.byId.KEEP,{nr:'18906',name:'Morskieft',status:'In te plannen',end:'2027-04-20',needHours:100});
      draft.projects.deptHours=[{projectId:'KEEP',deptId:'p',dept:'p',hours:100}];
    });
    return result.ok&&await CWS.persistNow();
  })).toBe(true);
  await page.locator('#workspaceImport').click();
  const before=await projects(page);
  await paste(dialog,'Werk\tOmschrijving\tGereed\tUren\n19158\tZernike · Montage\tW12\t80u\n18906\tMorskieft · Productie\tW13\t120,0');
  await next(dialog);
  await expect(dialog.locator('[data-si-map][data-column="0"]')).toHaveValue('nr');
  await expect(dialog.locator('[data-si-map][data-column="2"]')).toHaveValue('end');
  await dialog.locator('[data-si-option=year]').fill('2027');
  await dialog.locator('[data-si-option=yearConfirmed]').check();
  await next(dialog);await next(dialog);await next(dialog);
  await expect(dialog.locator('[data-si-next]')).toBeDisabled();
  await dialog.locator('[data-si-back]').click();await dialog.locator('[data-si-back]').click();
  await dialog.locator('[data-si-review=workNumber]').check();
  await dialog.locator('[data-si-review=weekday]').selectOption('5');
  await dialog.locator('[data-si-review=splitDepartments]').check();
  await next(dialog);
  await expect(dialog).toContainText('1 toevoegen · 1 bijwerken');
  expect(await projects(page)).toEqual(before);
  await next(dialog);await next(dialog);
  await expect(dialog).toContainText('Import centraal opgeslagen.');
  const saved=await projects(page);
  expect(saved.byId.KEEP).toMatchObject({name:'Morskieft',end:'2027-04-20',needHours:120});
  expect(Object.values(saved.byId).find(p=>p.nr==='19158')).toMatchObject({name:'Zernike',end:'2027-03-26',needHours:80});
  expect(saved.deptHours.reduce((sum,r)=>sum+r.hours,0)).toBe(200);
  await dialog.locator('[data-si-undo]').click();
  await expect(dialog.locator('[data-si-error]')).toHaveText('Import teruggedraaid en centraal opgeslagen.');
  expect(await projects(page)).toEqual(before);
});

test('conflicting project numbers show the error on the actual source row and only the selected alternative is committed',async({page})=>{
  const d=await open(page),before=await projects(page);
  await paste(d,'Projectnummer\tProjectnaam\tUren\nX-109\tPrefab vloer\t48u\nX-109\tPrefab plafond\t72u');
  await preview(d);
  const a=d.locator('tr').filter({has:page.locator('[data-si-select]'),hasText:'Prefab vloer'});
  const b=d.locator('tr').filter({has:page.locator('[data-si-select]'),hasText:'Prefab plafond'});
  await expect(a).toContainText('Toevoegen');
  await expect(a.locator('.si-badge.error')).toHaveCount(0);
  await expect(b.locator('.si-badge.error')).toContainText('Dezelfde identiteit komt dubbel voor in de bron.');
  await expect(b).toContainText('Overslaan');
  await next(d);
  await expect(d.locator('[data-si-next]')).toBeDisabled();
  expect(await projects(page)).toEqual(before);
  await d.locator('[data-si-back]').click();
  await a.locator('[data-si-select]').uncheck();
  await expect(a).toContainText('Overslaan');
  await expect(a.locator('.si-diff')).toHaveCount(0);
  await expect(b).toContainText('Toevoegen');
  await expect(b.locator('.si-badge.error')).toHaveCount(0);
  await next(d);await next(d);
  await expect(d).toContainText('Import centraal opgeslagen.');
  const saved=Object.values((await projects(page)).byId).filter(p=>p.nr==='X-109');
  expect(saved).toHaveLength(1);
  expect(saved[0]).toMatchObject({name:'Prefab plafond',needHours:72,importSource:{row:3}});
  await d.locator('[data-si-undo]').click();
  await expect(d.locator('[data-si-error]')).toHaveText('Import teruggedraaid en centraal opgeslagen.');
  expect(await projects(page)).toEqual(before);
});

test('P38 website XLSX and earlier downloads without cell addresses reopen in the wizard and the board',async({page,context})=>{
  const site=await context.newPage();
  await site.setContent('<html lang="en"><body data-file="gantt"><section id="gantt"><table><thead><tr><th data-type="text">Task</th><th data-type="date">Start</th><th data-type="date">End</th></tr></thead><tbody id="entries"></tbody></table><button id="add"></button><button id="clear"></button><button id="xlsx"></button></section></body></html>');
  for(const name of ['zip','tools'])await site.addScriptTag({path:fileURLToPath(new URL('../../../scripts/growth/'+name+'.js',import.meta.url))});
  const files=await site.evaluate(()=>{
    let result;
    const zip=fflate.zipSync;
    fflate.zipSync=entries=>{
      const key='xl/worksheets/sheet1.xml',xml=new TextDecoder().decode(entries[key]);
      const earlier=xml.replace(/ r="[A-Z]*[0-9]+"/g,'');
      result={xml,now:Array.from(zip(entries)),earlier:Array.from(zip({...entries,[key]:new TextEncoder().encode(earlier)}))};
      return new Uint8Array(result.now);
    };
    document.querySelector('#xlsx').click();
    return result;
  });
  await site.close();
  expect(files.xml).toContain('<row r="2"><c r="A2"');
  expect(files.xml).toContain('<c r="C4"');
  const dialog=await open(page);
  for(const name of ['planboard-fields','planboard-excel'])if(!await page.evaluate(name=>!!window[name==='planboard-fields'?'CWSBoardFields':'CWSBoardExcel'],name))await page.addScriptTag({url:'/js/core/'+name+'.js'});
  const before=await projects(page);
  for(const data of [files.now,files.earlier]){
    const got=await page.evaluate(async data=>{
      const bytes=new Uint8Array(data);
      const book=await CWS_ExcelImport.parseWorkbook(new File([bytes],'gantt.xlsx'));
      const {document:d}=await (await CWSBoardExcel.open(bytes)).sheet(0);
      return {smart:book.sheets[0].rows.map(r=>r.values),board:[d.columns.map(c=>c.name),...d.rows.map(r=>d.columns.map(c=>r.cells[c.id].text))]};
    },data);
    expect(got.smart).toEqual(got.board);
    expect(got.smart.map(row=>row[0])).toEqual(['Task','Preparation','Fabrication','Assembly']);
    expect(got.smart[3][2]).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  }
  await dialog.locator('[data-si-file]').setInputFiles({name:'gantt.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from(files.earlier)});
  await expect(dialog.locator('[data-si-sheet]').first()).toBeVisible();
  await next(dialog);
  await dialog.locator('[data-si-option=target]').selectOption('tasks');
  await next(dialog);
  expect(await dialog.locator('[data-si-map]').evaluateAll(nodes=>nodes.map(node=>node.value))).toEqual(['task','start','end']);
  await next(dialog);
  await expect(dialog.locator('[data-si-project]')).toHaveCount(3);
  await dialog.locator('[data-si-close]').last().click();
  expect(await projects(page)).toEqual(before);
});

test('P38 pasted hours require an explicit choice for each ambiguous text value before saving and reopening',async({page})=>{
  const dialog=await open(page),before=await projects(page);
  await paste(dialog,'Projectnummer\tProjectnaam\tUren\n501\tHal A\t1.250\n502\tHal B\t1,250\n503\tHal C\t1.250,00\n504\tHal D\t1,250.00\n505\tHal E\t1,25');
  await preview(dialog);
  const choices=dialog.locator('[data-si-hours]');
  await expect(choices).toHaveCount(2);
  await expect(choices.first()).toHaveValue('');
  await expect(choices.first()).toContainText('Decimaal getal · 1,25 h');
  await expect(choices.first()).toContainText('Duizendtallen · 1250 h');
  await next(dialog);
  await expect(dialog.locator('[data-si-next]')).toBeDisabled();
  await choices.first().selectOption('thousands');
  await expect(dialog.locator('[data-si-next]')).toBeDisabled();
  await choices.last().selectOption('decimal');
  await expect(dialog.locator('[data-si-next]')).toBeEnabled();
  expect(await projects(page)).toEqual(before);
  await dialog.locator('[data-source-sheet] summary').click();
  const cell=dialog.locator('[data-si-cell][data-row="2"][data-column="2"]');
  await cell.fill('1.500');await cell.blur();
  await expect(dialog.locator('[data-si-next]')).toBeDisabled();
  await dialog.locator('[data-si-recheck]').click();
  await expect(choices.first()).toHaveValue('');
  await expect(choices.last()).toHaveValue('decimal');
  await choices.first().selectOption('thousands');
  await next(dialog);
  await expect(dialog).toContainText('Import centraal opgeslagen.');
  await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  const all=Object.values((await projects(page)).byId);
  expect(['501','502','503','504','505'].map(nr=>all.find(p=>p.nr===nr).needHours)).toEqual([1500,1.25,1250,1250,1.25]);
});

test('P38 numeric XLSX cells stay numeric while inline and cached text are checked in both Excel entry points',async({page,context})=>{
  const writer=await context.newPage();
  await writer.addScriptTag({path:fileURLToPath(new URL('../../../scripts/growth/zip.js',import.meta.url))});
  const bytes=await writer.evaluate(()=>{
    const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main',enc=new TextEncoder();
    const cell=value=>'<c t="inlineStr"><is><t>'+value+'</t></is></c>';
    const rows=['<c t="n"><v>1.234</v></c>',cell('1.250'),'<c t="str"><v>1,250</v></c>','<c><v>1250</v></c>'];
    return Array.from(fflate.zipSync({
      'xl/workbook.xml':enc.encode('<workbook xmlns="'+ns+'" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Projecten" sheetId="1" r:id="rId1"/></sheets></workbook>'),
      'xl/_rels/workbook.xml.rels':enc.encode('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'),
      'xl/worksheets/sheet1.xml':enc.encode('<worksheet xmlns="'+ns+'"><sheetData><row>'+['Projectnummer','Projectnaam','Uren'].map(cell).join('')+'</row>'+rows.map((h,i)=>'<row>'+cell(600+i)+cell('Hal '+i)+h+'</row>').join('')+'</sheetData></worksheet>')
    }));
  });
  await writer.close();
  const dialog=await open(page);
  const file={name:'controle.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from(bytes)};
  await dialog.locator('[data-si-file]').setInputFiles(file);
  await expect(dialog.locator('[data-si-sheets]')).toContainText('Projecten');
  await preview(dialog);
  await expect(dialog.locator('[data-si-hours]')).toHaveCount(2);
  expect(await dialog.locator('[data-si-hours]').evaluateAll(inputs=>inputs.map(input=>input.dataset.row))).toEqual(['3','4']);
  const parsed=await page.evaluate(async data=>{
    const sheet=(await CWS_ExcelImport.parseWorkbook(new File([new Uint8Array(data)],'controle.xlsx'))).sheets[0];
    const rows=CWS_ExcelImport.rowsForImport(sheet);
    return rows.map(row=>row.hoursError||row.hours);
  },bytes);
  expect(parsed).toEqual([1.234,'HOURS_AMBIGUOUS','HOURS_AMBIGUOUS',1250]);
});

test('P38 English and German choices keep the pasted characters and show local decimal notation',async({page})=>{
  for(const [lang,prompt,decimal,thousands] of [
    ['en','Choose the number of hours','Decimal number · 1.25 h','Thousands · 1250 h'],
    ['de','Stundenzahl auswählen','Dezimalzahl · 1,25 h','Tausender · 1250 h']
  ]){
    await page.goto('/index.html?app=projecten&lang='+lang);
    await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
    await page.locator('#workspaceImport').click();
    const dialog=page.locator('.cws-smart-import');
    await paste(dialog,'Project number\tProject name\tHours\n505\tHal E\t1,250');
    await preview(dialog);
    await expect(dialog.locator('[data-si-hours] option')).toHaveText([prompt,decimal,thousands]);
    await expect(dialog.locator('[data-si-cell][data-row="2"][data-column="2"]')).toHaveValue('1,250');
    await dialog.locator('[data-si-close]').first().click();
  }
});
