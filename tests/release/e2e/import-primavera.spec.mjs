import {test,expect} from '@playwright/test';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';

const sample=ext=>readFileSync(new URL('../fixtures/primavera/bouw.'+ext,import.meta.url),'utf8');
const xer=sample('xer'),xml=sample('pmxml');
test.beforeEach(async({page})=>{
  for(const name of ['gantt-r02-engine','smart-import-derived','smart-import-model','smart-import-primavera','smart-import-formats'])
    await page.addScriptTag({path:fileURLToPath(new URL('../../../js/core/'+name+'.js',import.meta.url))});
});

test('P6 revisions use logical activity IDs across XER and PMXML, with different database IDs',async({page})=>{
  const result=await page.evaluate(async files=>{
    const M=CWSSmartImportModel,opts={target:'hierarchy',hierarchyConfirmed:true,mode:'both'};
    let state={projects:{order:[],byId:{}},ganttV2:{byProject:{}}};
    const output=[];
    for(const [text,filename] of files){
      const book=await CWSImportFormats.read(new File([text],filename));
      const sheet=book.sheets[0],rows=M.records(sheet,M.recognize(sheet),opts).records;
      const plan=M.buildPlan(state,rows,opts);
      if(!plan.ok)return {errors:plan.errors};
      state=M.apply(state,plan);
      output.push({key:sheet.sourceProjectKey,logical:rows.map(r=>r.key),notices:book.notices,counts:plan.counts,models:Object.values(state.ganttV2.byProject)});
    }
    return {output,errors:[],bookings:state.planningAssignments||[]};
  },[[xer,'planning.xer'],[xml.replace('Kolommen','Kolommen hal B'),'nieuwe-naam.xml']]);
  expect(result.errors).toEqual([]);
  const [first,second]=result.output;
  expect(first.key).toBe('p6:HAL-030');
  expect(second.key).toEqual(first.key);expect(second.logical).toEqual(first.logical);
  expect(first.counts.add).toBe(4);expect(second.counts.add).toBe(0);
  expect(second.models).toHaveLength(1);
  expect(second.models[0].rows).toHaveLength(3);
  const [phase,task,check]=second.models[0].rows;
  expect(phase).toMatchObject({name:'Staalbouw',type:'summary'});
  expect(task).toMatchObject({name:'Kolommen hal B',parent:phase.id,hours:22.5,progress:25,importSource:{taskId:'A010'}});
  expect(task.id).toBe(first.models[0].rows[1].id);
  expect(task.notes).toContain('Ploeg Zuid (22.5 h)');
  expect(check).toMatchObject({milestone:true,duration:0,predecessor:task.id+'FS+1'});
  expect(second.models[0].sched[check.id]).toMatchObject({start:'2027-01-07',end:'2027-01-07'});
  expect(result.bookings).toHaveLength(0);
});

test('P6 unresolved or partial-day links are retained in review notes, never rounded',async({page})=>{
  const result=await page.evaluate(async xml=>{
    window.CWSLocale={get:()=> 'de'};
    const book=await CWSImportFormats.read(new File([xml],'P6.pmxml'));
    const M=CWSSmartImportModel,s=book.sheets[0];
    return {notices:book.notices,values:M.records(s,M.recognize(s),{target:'hierarchy'}).records.at(-1).values};
  },xml.replace('<Lag>8','<Lag>4'));
  expect(result.notices.join(' ')).toContain('Zeitabstände');
  expect(result.values.predecessor).toBe('');
  expect(result.values.notes).toContain('A010 · Finish to Start · 4 h');
});

test('P6 flat XML separates project scopes and warns when no project key is available',async({page})=>{
  const flat=`<APIBusinessObjects>
   <Project><ObjectId>22</ObjectId><Id>STL</Id><Name>Staalbouw</Name></Project>
   <Project><ObjectId>23</ObjectId><Name>Afwerking</Name></Project>
   <Activity><ProjectObjectId>22</ProjectObjectId><ObjectId>555</ObjectId><Id>ST01</Id><Name>Lassen</Name></Activity>
   <Activity><ProjectObjectId>23</ProjectObjectId><ObjectId>556</ObjectId><Id>ST01</Id><Name>Coaten</Name></Activity>
  </APIBusinessObjects>`;
  const book=await page.evaluate(async text=>{
    window.CWSLocale={get:()=> 'en'};
    return CWSImportPrimavera.read(new File([text],'multi.xml'));
  },flat);
  expect(book.sheets.map(s=>s.rows[2].values[5])).toEqual(['Lassen','Coaten']);
  expect(book.sheets[0].sourceProjectKey).toBe('p6:STL');
  expect(book.sheets[1].sourceProjectKey).toBeUndefined();
  expect(book.notices.join(' ')).toContain('No stable P6 project ID');
});

test('P6 rejects malformed, duplicate, cyclic, truncated and oversized sources',async({page})=>{
  const result=await page.evaluate(async sources=>{
    const files=sources.map(([content,name])=>new File([content],name));
    files.push({size:11*1024*1024});
    return Promise.all(files.map(async file=>{
      try{await CWSImportPrimavera.read(file);return 'accepted';}catch(error){return error.message;}
    }));
  },[['<!DOCTYPE APIBusinessObjects>'+xml,'bad.xml'],[xml.replace('A020','A010'),'duplicate.xml'],
     [xml.replace('<Code>ST','<ParentObjectId>507</ParentObjectId><Code>ST'),'cycle.xml'],[xer.replace('%E',''),'cut.xer']]);
  expect(result).not.toContain('accepted');
  expect(result.at(-1)).toBe('SOURCE_LIMIT');
});

test('P6 cycles remain blocked by the real dependency engine before import',async({page})=>{
  const xmlWithCycle=xml.replace('</Project>',`<Relationship>
    <PredecessorActivityObjectId>7072</PredecessorActivityObjectId>
    <SuccessorActivityObjectId>7071</SuccessorActivityObjectId>
    <Type>Start to Start</Type><Lag>0</Lag></Relationship></Project>`);
  const result=await page.evaluate(async data=>{
    const book=await CWSImportFormats.read(new File([data],'cycle.xml'));
    const M=CWSSmartImportModel,sheet=book.sheets[0],opts={target:'hierarchy',hierarchyConfirmed:true};
    const state={projects:{order:[],byId:{}},ganttV2:{byProject:{}}};
    const plan=M.buildPlan(state,M.records(sheet,M.recognize(sheet),opts).records,opts);
    return {ok:plan.ok,errors:plan.errors.map(e=>e.code),projects:state.projects.order};
  },xmlWithCycle);
  expect(result.ok).toBe(false);
  expect(result.errors).toContain('DEPENDENCY_CYCLE');
  expect(result.projects).toEqual([]);
});
