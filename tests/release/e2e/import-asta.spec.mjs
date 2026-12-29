import {test,expect} from '@playwright/test';
import {fileURLToPath} from 'node:url';
test.beforeEach(async({page})=>{
  await page.goto('/robots.txt');
  for(const name of ['smart-import-derived','smart-import-model','smart-import-asta'])
    await page.addScriptTag({path:fileURLToPath(new URL('../../../js/core/'+name+'.js',import.meta.url))});
  await page.evaluate(()=>{
    window.review=book=>{
      const sheet=book.sheets[0],M=CWSSmartImportModel;
      const calendar={workweek:{1:true,2:true,3:true,4:true,5:true,6:false,7:false},overrides:{}};
      const opts={target:book.suggestedTarget,hierarchyConfirmed:true,derivedConfirmed:true,calendar,mode:'add'};
      const rows=M.records(sheet,M.recognize(sheet),opts).records;
      const state={projects:{order:[],byId:{}},ganttV2:{byProject:{}}};
      const plan=M.buildPlan(state,rows,opts);
      return {errors:plan.errors,source:sheet.sourceType,data:sheet.rows.map(r=>r.values),
        applied:plan.ok?Object.values(M.apply(state,plan).ganttV2.byProject)[0]:null};
    };
  });
});
const fixture=`
CREATE TABLE PROJECT_SUMMARY (PROJID, SHORT_NAME, PROJECT_START, PROJECT_END);
INSERT INTO PROJECT_SUMMARY VALUES (0,'Hal 4','2027-01-11','2027-01-15'),(1,'Baseline','2027-01-01','2027-01-03');
CREATE TABLE BAR (PROJID,ID,NAME,EXPANDED_TASK);
INSERT INTO BAR VALUES (0,10,'Montage',0),(0,11,'Staal',88),(0,12,'Klaar',88);
CREATE TABLE EXPANDED_TASK(PROJID,ID,BAR);
INSERT INTO EXPANDED_TASK VALUES (0,88,10);
CREATE TABLE TASK(PROJID,ID,BAR,NAME,LINKABLE_START,LINKABLE_FINISH);
INSERT INTO TASK VALUES (0,35,11,'Kolommen','2027-01-11 08:00:00','2027-01-12 16:00:00'),(1,35,11,'Baseline','2027-01-01','2027-01-03');
CREATE TABLE MILESTONE(PROJID,ID,BAR,NAME,GIVEN_DATE_TIME);
INSERT INTO MILESTONE VALUES (0,36,12,'Oplevering','2027-01-15 17:00:00');
CREATE TABLE LINK(PROJID,START_TASK,END_TASK,LINK_KIND,START_LAG_TIME,END_LAG_TIME);
CREATE TABLE TASK_COMPLETED_SECTION(PROJID, ID, TASK, LINKABLE_START, LINKABLE_FINISH);
INSERT INTO TASK_COMPLETED_SECTION VALUES (0,105,35,'2027-01-12 08:00:00','2027-01-12 16:00:00'),(0,106,35,'2027-01-11 08:00:00','2027-01-11 16:00:00');
INSERT INTO LINK VALUES (0,105,36,0,'0,0,<0,>','0,0,0,'),(0,106,36,0,'0,0,0,','0,0,0,');
`;
test('Asta PP imports the active project from a synthetic SQLite fixture via the local worker',async({page})=>{
  await page.addScriptTag({url:'/assets/import-asta/sql-wasm.js'});
  const result=await page.evaluate(async script=>{
    const SQL=await initSqlJs({wasmBinary:await (await fetch('/assets/import-asta/sql-wasm.wasm')).arrayBuffer()});
    const db=new SQL.Database();
    db.run(script);const bytes=db.export();db.close();
    return review(await CWSImportAsta.read(new File([bytes],'hal.pp')));
  },fixture);
  expect(result.source).toBe('asta');
  expect(result.data).toHaveLength(5);
  expect(result.data[2][4]).toBe('Montage');
  expect(result.data[3].slice(6,8)).toEqual(['2027-01-11','2027-01-12']);
  expect(result.data[4][9]).toBe('35FS');
  expect(result.data[4][11]).toContain('106 / 36');
  expect(result.errors).toEqual([]);
  expect(result.applied.rows).toHaveLength(3);
});
test('GanttProject direction, hierarchy, duration, milestone and progress',async({page})=>{
  const result=await page.evaluate(async()=>review(await CWSImportAsta.read(new File([`
    <project name="Constructie"><tasks><task id="0" name="Montage">
    <task id="1" name="Staanders" start="2027-01-11" duration="2" complete="50">
      <depend id="2" type="2" difference="1" hardness="Strong"/>
    </task><task id="2" name="Keuring" meeting="true" duration="0" start="2027-01-14"/>
    </task></tasks></project>`],'hal.gan'))));
  expect(result.source).toBe('ganttproject');
  expect(result.data[3].slice(10,13)).toEqual(['50%','','2']);
  expect(result.data[4][9]).toBe('1FS+1');
  expect(result.errors).toEqual([]);
  expect(result.applied.rows).toHaveLength(3);
  expect(Object.values(result.applied.sched).some(s=>s.end==='2027-01-12')).toBe(true);
});
test('Reject non-SQLite PP, unrelated SQLite schema, duplicate task IDs and unsafe XML',async({page})=>{
  await page.addScriptTag({url:'/assets/import-asta/sql-wasm.js'});
  const result=await page.evaluate(async()=>{
    const SQL=await initSqlJs({wasmBinary:await (await fetch('/assets/import-asta/sql-wasm.wasm')).arrayBuffer()});
    const db=new SQL.Database();db.run('CREATE TABLE PROJECTS(id,name)');
    const files=[new File([db.export()],'other.pp'),new File(['unknown'],'old.pp'),
      new File(['<project><tasks><task id="1" name="A"/><task id="1" name="B"/></tasks></project>'],'dup.gan'),
      new File(['<!DOCTYPE project><project/>'],'bad.gan')];
    db.close();return Promise.all(files.map(f=>CWSImportAsta.read(f).then(()=>false,()=>true)));
  });
  expect(result).toEqual([true,true,true,true]);
});
test('Asta accepts ordinary tables only and refuses oversized sources and excessive rows',async({page})=>{
  await page.addScriptTag({url:'/assets/import-asta/sql-wasm.js'});
  const results=await page.evaluate(async script=>{
    const SQL=await initSqlJs({wasmBinary:await (await fetch('/assets/import-asta/sql-wasm.wasm')).arrayBuffer()});
    const make=sql=>{const db=new SQL.Database();db.run(script+sql);const bytes=db.export();db.close();return new File([bytes],'check.pp');};
    const files=[
      make('ALTER TABLE TASK RENAME TO OLD_TASK; CREATE VIEW TASK AS SELECT * FROM OLD_TASK;'),
      make('WITH RECURSIVE seq(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM seq WHERE i<5001) INSERT INTO TASK SELECT 0,i+100,11,"Taak",NULL,NULL FROM seq;'),
      new File([new Uint8Array(10485761)],'large.pp')
    ];
    return Promise.all(files.map(file=>CWSImportAsta.read(file).then(()=>null,e=>e.message)));
  },fixture);
  expect(results[0]).toContain('Onbekende');
  expect(results.slice(1)).toEqual(['SOURCE_LIMIT','SOURCE_LIMIT']);
});
