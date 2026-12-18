import {test,expect} from '@playwright/test';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';
import {xlsxFixture} from '../helpers/xlsx-fixture.mjs';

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
test('reviewed people and duration formulas import 48 undated hours and a relative dated task without inventing a booking',async({page})=>{
  const dialog=await open(page);await paste(dialog,'Projectnummer\tTaak-ID\tTaak\tStart\tDuur\tAantal personen\tUren per persoon per werkdag\n13\tQ1\tVoorraad montage\t\t2\t3\t8\n13\tQ2\tVervolg montage\t2026-12-18\t2\t3\t8');await next(dialog);await dialog.locator('[data-si-option="target"]').selectOption('tasks');await dialog.locator('[data-si-option="durationMeaning"]').selectOption('workdays');await next(dialog);await next(dialog);
  await expect(dialog).toContainText('Controleer en bevestig de voorgestelde datums');await expect(dialog.locator('.si-derived')).toContainText(['3 × 8 × 2 = 48','2026-12-18 — 2026-12-21','3 × 8 × 2 = 48']);expect(await page.evaluate(()=>CWS.getState().ganttV2.byProject.OTHER?.rows.length||0)).toBe(0);
  await dialog.locator('[data-si-back]').click();await dialog.locator('[data-si-option="derivedConfirmed"]').check();await dialog.locator('[data-source-sheet] > summary').click();await dialog.locator('[data-si-cell][data-row="2"][data-column="5"]').fill('4');await dialog.locator('[data-si-cell][data-row="2"][data-column="5"]').press('Tab');await expect(dialog.locator('[data-si-option="derivedConfirmed"]')).not.toBeChecked();await dialog.locator('[data-si-cell][data-row="2"][data-column="5"]').fill('3');await dialog.locator('[data-si-cell][data-row="2"][data-column="5"]').press('Tab');await dialog.locator('[data-si-option="derivedConfirmed"]').check();await next(dialog);await expect(dialog.locator('[data-si-error]')).toBeEmpty();await expect(dialog.locator('main > p.si-error')).toHaveCount(0);await next(dialog);await next(dialog);await expect(dialog).toContainText('Import centraal opgeslagen.');
  const result=await page.evaluate(()=>{const state=CWS.getState(),model=state.ganttV2.byProject.OTHER;return {rows:model.rows,sched:model.sched,facts:CWS.gantt.dailyFacts(state,{recalculate:true}),items:state.planningAssignments};});const undated=result.rows.find(r=>r.name==='Voorraad montage'),dated=result.rows.find(r=>r.name==='Vervolg montage');expect(undated.manualHours).toBe(48);expect(undated.unscheduled).toBe(true);expect(result.sched[undated.id]).toBeUndefined();expect(result.sched[dated.id]).toMatchObject({start:'2026-12-18',end:'2026-12-21',workdays:2});expect(dated.manualHours).toBe(48);expect(result.items).toHaveLength(0);expect(result.facts.some(f=>f.taskId===undated.id)).toBe(false);
  await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');expect(await page.evaluate(id=>CWS.getState().ganttV2.byProject.OTHER.rows.find(r=>r.id===id).manualHours,undated.id)).toBe(48);
});
test('mapped custom fields merge with existing values through two imports and scoped undo',async({page})=>{
  let dialog=await open(page);
  expect(await page.evaluate(async()=>{const result=CWS.mutate('custom-field-fixture',{},draft=>{draft.projects.byId.KEEP.customFields={keep:'Behouden'};});return result.ok&&await CWS.persistNow();})).toBe(true);
  await paste(dialog,'Projectnummer\tProjectnaam\tOrdernummer\n12\tBestaande hal\t00099');await next(dialog);await next(dialog);
  const order=dialog.locator('[data-si-map][data-column="2"]'),orderField=await order.locator('option[value^="custom:"]').getAttribute('value');await order.selectOption(orderField);
  await next(dialog);const fields=dialog.locator('[data-si-update-fields]');await fields.locator('summary').click();await expect(dialog.locator('[data-si-update=customFields]')).toBeChecked();await next(dialog);await next(dialog);await expect(dialog).toContainText('Import centraal opgeslagen.');
  const first=(await projects(page)).byId.KEEP.customFields;expect(first).toEqual({keep:'Behouden',[orderField.slice(7)]:'00099'});
  await dialog.locator('[data-si-close]').last().click();await page.locator('#workspaceImport').click();dialog=page.locator('.cws-smart-import');
  await paste(dialog,'Projectnummer\tProjectnaam\tLocatieX\n12\tBestaande hal\tWerkplaats');await next(dialog);await next(dialog);
  const location=dialog.locator('[data-si-map][data-column="2"]'),locationField=await location.locator('option[value^="custom:"]').getAttribute('value');await location.selectOption(locationField);
  await next(dialog);await next(dialog);await next(dialog);await expect(dialog).toContainText('Import centraal opgeslagen.');expect((await projects(page)).byId.KEEP.customFields).toEqual({...first,[locationField.slice(7)]:'Werkplaats'});
  await dialog.locator('[data-si-undo]').click();await expect(dialog.locator('[data-si-error]')).toContainText('Import teruggedraaid en centraal opgeslagen.');await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');expect((await projects(page)).byId.KEEP.customFields).toEqual(first);
});
test('a mapped field for another destination blocks saving until consciously stored as a custom field',async({page})=>{
  const dialog=await open(page),before=await projects(page),resources=await page.evaluate(()=>CWS.getState().settings.tables.employees);
  await paste(dialog,'Projectnummer\tProjectnaam\tMedewerker\n12\tBestaande hal\tJan');await preview(dialog);
  await expect(dialog).toContainText('Dit veld past niet bij dit importdoel.');await expect(dialog).toContainText('Medewerker / middel');await next(dialog);await expect(dialog.locator('[data-si-next]')).toBeDisabled();expect(await projects(page)).toEqual(before);
  await dialog.locator('[data-si-back]').click();await dialog.locator('[data-si-back]').click();const person=dialog.locator('[data-si-map][data-column="2"]'),field=await person.locator('option[value^="custom:"]').getAttribute('value');await person.selectOption(field);
  await next(dialog);await next(dialog);await next(dialog);await expect(dialog).toContainText('Import centraal opgeslagen.');expect((await projects(page)).byId.KEEP.customFields[field.slice(7)]).toBe('Jan');expect(await page.evaluate(()=>CWS.getState().settings.tables.employees)).toEqual(resources);
});
test('unchecking task hours and name keeps the review open and preserves those values after saving',async({page})=>{
  const dialog=await open(page);
  expect(await page.evaluate(async()=>{const result=CWS.mutate('task-field-fixture',{},draft=>{draft.ganttV2.byProject.KEEP={rows:[{id:'T1',name:'Tekenen',type:'task',level:0,department:'(Geen)',unscheduled:true,hours:8,manualHours:8,hoursMode:'manual',hoursSource:'manual',status:'Niet gestart',notes:'Oud'}],sched:{}};});return result.ok&&await CWS.persistNow();})).toBe(true);
  await paste(dialog,'Projectnummer\tTaak-ID\tTaak\tUren\tNotitie\n12\tT1\tAndere naam\t99\tNieuwe notitie');await next(dialog);await dialog.locator('[data-si-option=target]').selectOption('tasks');await next(dialog);await next(dialog);
  const fields=dialog.locator('[data-si-update-fields]');await fields.locator('summary').click();await dialog.locator('[data-si-update=hours]').uncheck();await expect(fields).toHaveJSProperty('open',true);await expect(dialog.locator('[data-si-update=hours]')).toBeFocused();await dialog.locator('[data-si-update=task]').uncheck();await expect(fields).toHaveJSProperty('open',true);
  await next(dialog);await next(dialog);await expect(dialog).toContainText('Import centraal opgeslagen.');await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');const model=await page.evaluate(()=>CWS.getState().ganttV2.byProject.KEEP);expect(model.rows[0]).toMatchObject({id:'T1',name:'Tekenen',hours:8,manualHours:8,hoursMode:'manual',notes:'Nieuwe notitie'});expect(model.sched).toEqual({});
});
test('native Excel dates follow the workbook calendar and displayed project numbers retain leading zeros',async({page})=>{
  const dialog=await open(page),serial=(Date.UTC(2026,11,14)-Date.UTC(1904,0,1))/86400000;
  await dialog.locator('[data-si-file]').setInputFiles({name:'Mac.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:xlsxFixture([['Projectnummer','Projectnaam','Start','Uren'],[{value:12,style:1},'Mac planning',{value:serial,style:2},8]],{date1904:true})});
  await preview(dialog);await expect(dialog).toContainText('1 toevoegen');await next(dialog);await next(dialog);await expect(dialog).toContainText('Import centraal opgeslagen.');
  const project=Object.values((await projects(page)).byId).find(row=>row.nr==='00012');expect(project).toBeTruthy();expect(project.start).toBe('2026-12-14');expect(project.needHours).toBe(8);
});
test('coverage requires a conscious choice for unknown columns, totals and notes and never imports a repeated header',async({page})=>{
  const dialog=await open(page);await paste(dialog,'Projectnummer\tProjectnaam\tUren\tOrdernummer\n0014\tHal\t40\t0009\nProjectnummer\tProjectnaam\tUren\tOrdernummer\n0015\tDak\t20\t0010\nTotaal\t\t60\t\nNotitie: concept');await preview(dialog);
  await expect(dialog).toContainText('Koppel de onbekende kolommen');await expect(dialog).toContainText('Controleer deze totaalregel');await next(dialog);await expect(dialog.locator('[data-si-next]')).toBeDisabled();
  await dialog.locator('[data-si-ignore-column="3"]').check();await dialog.locator('[data-si-ignore-row="5"]').check();await dialog.locator('[data-si-ignore-row="6"]').check();await expect(dialog).toContainText('2 toevoegen');await expect(dialog.locator('[data-si-next]')).toBeEnabled();await next(dialog);await expect(dialog).toContainText('Import centraal opgeslagen.');
  const values=Object.values((await projects(page)).byId);expect(values.filter(row=>['0014','0015'].includes(row.nr))).toHaveLength(2);expect(values.find(row=>['Totaal','Projectnummer'].includes(row.nr))).toBeUndefined();
});
test('a transposed planning imports the same identifiers and keeps each original source cell traceable',async({page})=>{
  const dialog=await open(page);await paste(dialog,'Projectnummer\t0014\t0015\nProjectnaam\tNoord\tZuid\nUren\t40\t0');await next(dialog);await dialog.locator('[data-si-orientation]').selectOption('columns');await dialog.locator('[data-si-shape]').click();await next(dialog);await next(dialog);await expect(dialog).toContainText('2 toevoegen');await next(dialog);await next(dialog);await expect(dialog).toContainText('Import centraal opgeslagen.');
  const project=Object.values((await projects(page)).byId).find(row=>row.nr==='0014');expect(project.name).toBe('Noord');expect(project.needHours).toBe(40);expect(project.importSource.cells.name).toEqual({row:2,column:1});expect(project.importSource.shape.transpose).toBe(true);
});
test('separate side-by-side table blocks retain their ranges and import only the chosen blocks',async({page})=>{
  const dialog=await open(page);await paste(dialog,'Projectnummer\tProjectnaam\t\tProjectnummer\tProjectnaam\n0014\tNoord\t\t0015\tZuid');await next(dialog);await dialog.locator('[data-si-blocks]').click();await expect(dialog.locator('[data-si-range]')).toHaveCount(2);await next(dialog);await next(dialog);await expect(dialog).toContainText('2 toevoegen');await next(dialog);await next(dialog);await expect(dialog).toContainText('Import centraal opgeslagen.');
  const values=Object.values((await projects(page)).byId);expect(values.find(row=>row.nr==='0014').importSource.cells.name).toEqual({row:2,column:1});expect(values.find(row=>row.nr==='0015').importSource.cells.name).toEqual({row:2,column:4});
});
test('projects and dependent task files form one confirmed import with the same Gantt result',async({page})=>{
  const dialog=await open(page);await dialog.locator('[data-si-file]').setInputFiles([{name:'Projecten.csv',mimeType:'text/csv',buffer:Buffer.from('Projectnummer;Projectnaam;Uren\n0014;Hal Nieuw;80')},{name:'Taken.csv',mimeType:'text/csv',buffer:Buffer.from('Projectnummer;Taak-ID;Taak;Uren;Voorgangers\n0014;T1;Tekenen;40;\n0014;T2;Maken;40;T1FS')}]);
  await next(dialog);await dialog.locator('[data-si-option=target]').selectOption('auto');await expect(dialog.locator('[data-si-sheet-target="Projecten.csv"]')).toHaveValue('projects');await expect(dialog.locator('[data-si-sheet-target="Taken.csv"]')).toHaveValue('tasks');await next(dialog);await next(dialog);await expect(dialog).toContainText('3 toevoegen');await dialog.locator('[data-si-gantt-show]').click();await expect(dialog.locator('[data-si-reader] .revision-activities')).toContainText('Maken');expect(Object.values((await projects(page)).byId).some(row=>row.nr==='0014')).toBe(false);
  await next(dialog);await next(dialog);await expect(dialog).toContainText('Import centraal opgeslagen.');const state=await page.evaluate(()=>CWS.getState()),project=Object.values(state.projects.byId).find(row=>row.nr==='0014'),model=state.ganttV2.byProject[project.id];expect(project.needHours).toBe(80);expect(model.rows.filter(row=>row.type==='task')).toHaveLength(2);expect(model.rows[1].predecessor).toBe(model.rows[0].id+'FS');expect(model.sched).toEqual({});
  await dialog.locator('[data-si-open]').click();await expect(page.locator('#appFrame')).toHaveAttribute('data-active-app','gantt');await expect(page.frameLocator('#appFrame').locator('#tableRows tr[data-id]')).toHaveCount(2);await expect(page.frameLocator('#appFrame').locator('#projectSel')).toHaveValue(project.id);
});
for(const [lang,labels]of [['en',['Smart import','Choose source','Coverage report','Swap axes','Hours not set']],['de',['Intelligenter Import','Quelle wählen','Abdeckungsbericht','Achsen tauschen','Stunden nicht festgelegt']]])test('new import and presentation controls use '+lang+' while customer values stay unchanged',async({page})=>{
  await page.goto('/index.html?app=projecten&lang='+lang);await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await page.locator('#workspaceImport').click();const dialog=page.locator('.cws-smart-import');await expect(dialog).toHaveAccessibleName(labels[0]);await expect(dialog.locator('ol')).toContainText(labels[1]);await paste(dialog,'Projectnummer\tProjectnaam\n0014\tOpslaan');await next(dialog);await expect(dialog.locator('.si-coverage')).toContainText(labels[2]);await dialog.locator('[data-si-close]').last().click();
  await page.goto('/index.html?app=capaciteit-dagplanning&lang='+lang);const frame=page.frameLocator('#appFrame');await frame.locator('[data-dp=layout]').selectOption('board');await expect(frame.getByRole('button',{name:labels[3],exact:true})).toBeVisible();await frame.locator('[data-dp=layout]').selectOption('work-stock');await expect(frame.getByTestId('planboard-work')).toContainText('Ander werk');await expect(frame.getByTestId('planboard-work')).toContainText(labels[4]);
});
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
  await expect(dialog.locator('[data-si-reader] .reader-bars [data-gantt-task]')).toHaveCount(0);
  expect(await page.evaluate(()=>CWS.getState().ganttV2.byProject.KEEP)).toBeUndefined();
  await next(dialog);await next(dialog);await expect(dialog).toContainText('Import centraal opgeslagen.');await dialog.locator('[data-si-open]').click();
  let f=page.frameLocator('#appFrame');await expect(f.locator('#tableRows tr[data-id]')).toHaveCount(1);await expect(f.locator('#lanes')).toContainText('Nog in te plannen');
  await f.locator('#tableRows tr[data-id] input.taskname').dblclick();await expect(f.locator('#mStart')).toHaveValue('');await expect(f.locator('#mEnd')).toHaveValue('');await f.locator('#mNotes').fill('Datum volgt later');await f.locator('#modalSave').click();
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
  await expect.poll(async()=>await image.count()===0?'closed':await image.locator('[data-image-error]').textContent()||'recognizing',{timeout:150000}).toBe('closed');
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
