import {test,expect} from '@playwright/test';
import {fileURLToPath} from 'node:url';

// Read fixtures in a real browser and run the same review model as the wizard.
// No seeded company, server writes or privileged login required.
test.beforeEach(async({page})=>{
  for(const name of ['smart-import-derived','smart-import-model','smart-import-exchange'])
    await page.addScriptTag({path:fileURLToPath(new URL('../../../js/core/'+name+'.js',import.meta.url))});
});
const project=`<?xml version="1.0"?>
<Project xmlns="http://schemas.microsoft.com/project"><Title>Hal B</Title><MinutesPerDay>480</MinutesPerDay>
<Tasks>
 <Task><UID>0</UID><Name>Project</Name><Summary>1</Summary><Work>PT8H30M0S</Work></Task>
 <Task><UID>9</UID><Name>Montage</Name><Summary>1</Summary><OutlineLevel>1</OutlineLevel><Work>PT8H30M0S</Work></Task>
 <Task><UID>11</UID><ID>2</ID><Name>Kolommen</Name><WBS>1.1</WBS><OutlineLevel>2</OutlineLevel><Start>2027-01-04T00:30:00+02:00</Start><Finish>2027-01-05T16:00:00</Finish><Work>PT8H30M0S</Work><PercentComplete>1</PercentComplete></Task>
 <Task><UID>17</UID><ID>3</ID><Name>Keuring</Name><WBS>1.2</WBS><OutlineLevel>2</OutlineLevel><Start>2027-01-07</Start><Finish>2027-01-07</Finish><Milestone>1</Milestone><PredecessorLink><PredecessorUID>11</PredecessorUID><Type>1</Type><LinkLag>4800</LinkLag><LagFormat>7</LagFormat></PredecessorLink></Task>
</Tasks></Project>`;
const workbook=`<ss:Workbook xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <ss:Styles><ss:Style ss:ID="task"><ss:Interior ss:Color="#6699CC"/></ss:Style></ss:Styles>
 <ss:Worksheet ss:Name="Planning"><ss:Table>
 <ss:Row ss:Index="3"><ss:Cell><ss:Data ss:Type="String">Task</ss:Data></ss:Cell><ss:Cell ss:Index="3"><ss:Data ss:Type="String">Hours</ss:Data></ss:Cell></ss:Row>
 <ss:Row ss:Hidden="1"><ss:Cell ss:StyleID="task" ss:MergeAcross="1"><ss:Data ss:Type="String">Montage</ss:Data></ss:Cell><ss:Cell ss:Formula="=1+1"><ss:Data ss:Type="Number">2</ss:Data></ss:Cell></ss:Row>
 </ss:Table></ss:Worksheet>
 <ss:Worksheet ss:Name="Dates"><ss:Table><ss:Row><ss:Cell><ss:Data ss:Type="DateTime">2027-02-04T00:00:00.000</ss:Data></ss:Cell></ss:Row></ss:Table></ss:Worksheet>
</ss:Workbook>`;

test('Project XML preserves WBS and UID links, hours and milestones without double counting',async({page})=>{
  const result=await page.evaluate(async xml=>{
    const book=await CWSImportExchange.read(new File([xml],'test.xml'));
    const M=CWSSmartImportModel,sheet=book.sheets[0],opts={target:book.suggestedTarget,hierarchyConfirmed:true,mode:'add'};
    const rows=M.records(sheet,M.recognize(sheet),opts).records;
    const state={projects:{order:[],byId:{}},ganttV2:{byProject:{}}};
    const plan=M.buildPlan(state,rows,opts);
    if(!plan.ok)return {errors:plan.errors};
    const result=M.apply(state,plan);
    return {project:result.projects.byId[result.projects.order[0]],model:Object.values(result.ganttV2.byProject)[0],errors:plan.errors,notices:book.notices};
  },project);
  expect(result.errors).toEqual([]);
  expect(result.project.name).toBe('Hal B');
  const [phase,task,check]=result.model.rows;
  expect(phase.type).toBe('summary');
  expect(phase.hours).toBeUndefined();
  expect(task).toMatchObject({name:'Kolommen',parent:phase.id,hours:8.5,progress:1,importSource:{taskId:'11',hierarchy:{code:'1.1'}}});
  expect(result.model.sched[task.id].start).toBe('2027-01-04');
  expect(check).toMatchObject({name:'Keuring',milestone:true,duration:0,predecessor:task.id+'FS+1'});
  expect(result.notices.join(' ')).toContain('tijdzones');
});
test('SpreadsheetML preserves multiple sheets, indexes, hidden rows, fill and cached values',async({page})=>{
  const result=await page.evaluate(async xml=>{
    window.CWSLocale={get:()=> 'de'};
    return CWSImportExchange.read(new File([xml],'test.xml'));
  },workbook);
  expect(result.sheets).toHaveLength(2);
  expect(result.sheets[0].rows[1]).toMatchObject({rowNo:4,hidden:true,values:['Montage','',2]});
  expect(result.sheets[0].styleCells[0]).toMatchObject({row:4,column:0,fill:'#6699CC'});
  expect(result.sheets[1].rows[0].values[0]).toBe('2027-02-04');
  expect(result.notices.join(' ')).toContain('Formelergebnisse');
});
test('Project XML never rounds unsupported lags or silently discards them',async({page})=>{
  const result=await page.evaluate(async xml=>{
    window.CWSLocale={get:()=> 'en'};
    const book=await CWSImportExchange.read(new File([xml],'test.xml'));
    const sheet=book.sheets[0],M=CWSSmartImportModel;
    return {notices:book.notices,row:M.records(sheet,M.recognize(sheet),{target:'hierarchy'}).records.at(-1).values};
  },project.replace('4800','1200'));
  expect(result.notices.join(' ')).toContain('lags');
  expect(result.row.notes).toContain('LinkLag=1200');
  expect(result.row.predecessor).toBe('');
});
test('Exchange rejects DTDs, malformed or unsupported XML, duplicate UIDs and excessive indexes',async({page})=>{
  const result=await page.evaluate(async sources=>Promise.all(sources.map(async xml=>{
    try{await CWSImportExchange.read(new File([xml],'bad.xml'));return 'accepted';}catch(e){return e.message;}
  })),['<!DOCTYPE Workbook>'+workbook,workbook.slice(0,-3),'<unrelated/>',project.replace('>17<','>11<'),workbook.replace('Index="3"','Index="100001"')]);
  expect(result).not.toContain('accepted');
  expect(result.at(-1)).toBe('SOURCE_LIMIT');
});

test('MSPDI assignment names remain notes, with no duplicate effort or capacity bookings',async({page})=>{
  const xml=project.replace('</Project>',`<Resources>
   <Resource><UID>71</UID><Name>Ploeg West</Name><Type>1</Type></Resource>
   <Resource><UID>72</UID><Name>Profielen</Name><Type>0</Type></Resource>
  </Resources><Assignments>
   <Assignment><TaskUID>11</TaskUID><ResourceUID>71</ResourceUID><Work>PT8H30M0S</Work></Assignment>
   <Assignment><TaskUID>11</TaskUID><ResourceUID>72</ResourceUID><Work>PT6H</Work></Assignment>
   <Assignment><TaskUID>17</TaskUID><ResourceUID>404</ResourceUID></Assignment>
  </Assignments></Project>`);
  const result=await page.evaluate(async data=>{
    const book=await CWSImportExchange.read(new File([data],'resources.xml'));
    const M=CWSSmartImportModel,sheet=book.sheets[0],opts={target:'hierarchy',hierarchyConfirmed:true};
    const rows=M.records(sheet,M.recognize(sheet),opts).records;
    const state={projects:{order:[],byId:{}},ganttV2:{byProject:{}}};
    const saved=M.apply(state,M.buildPlan(state,rows,opts));
    return {notices:book.notices,rows:Object.values(saved.ganttV2.byProject)[0].rows,bookings:saved.planningAssignments||[]};
  },xml);
  expect(result.notices.join(' ')).toContain('geen capaciteit geboekt');
  expect(result.notices.join(' ')).toContain('Niet alle resourcetoewijzingen');
  expect(result.rows[1].notes).toContain('Ploeg West (8.5 h)');
  expect(result.rows[1].notes).toContain('Profielen (Work=PT6H)');
  expect(result.rows[1].manualHours).toBe(8.5);
  expect(result.rows[1].employeeIds).toBeUndefined();
  expect(result.rows[2].notes).toContain('ResourceUID=404');
  expect(result.bookings).toHaveLength(0);
});
