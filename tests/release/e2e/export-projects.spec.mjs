import {test,expect} from '@playwright/test';
import {fileURLToPath} from 'node:url';
const sample={project:{id:'PRJ01',name:'Hal & Köln <noord>',nr:'007',start:'2027-01-04',end:'2027-01-11'},tasks:[
  {id:'1',name:'Staalbouw',type:'phase'},
  {id:'2',sourceId:'A010',name:'Montage € & <p>é',parentId:'1',start:'2027-01-04',end:'2027-01-05',hours:12.5,duration:2,progress:25,notes:'Veilig & <stutten>\n2e verdieping'},
  {id:'3',sourceId:'A020',name:'Keuring',parentId:'1',start:'2027-01-07',end:'2027-01-07',milestone:true,hours:0,duration:0,progress:0,links:[{id:'2',type:'FS',lag:1}]},
  {id:'4',sourceId:'A100',name:'Oplevering',start:'2027-01-08',end:'2027-01-11',hours:8,progress:0,links:[{id:'3',type:'SS',lag:1}]}
],lang:'nl',warnings:[]};
test.beforeEach(async({page})=>{
  for(const name of ['gantt-r02-engine','smart-import-derived','smart-import-model','smart-import-primavera','smart-import-exchange','smart-import-asta','smart-import-formats','planning-export-keys','planning-export-projects']){
    await page.addScriptTag({path:fileURLToPath(new URL('../../../js/core/'+name+'.js',import.meta.url))});
  }
});
for(const format of ['mspdi','xer','pmxml','gan']){
  test(format+' preserves phase, dates, milestone, notes and dependencies when re-imported',async({page})=>{
    const r=await page.evaluate(async({data,format})=>{
      const blob=await CWSExportProjects.write(format,data);
      const file=new File([blob],'project.'+(format==='mspdi'?'xml':format));
      const b=await CWSImportFormats.read(file);
      const M=CWSSmartImportModel,s=b.sheets[0];
      const opts={target:'hierarchy',mode:'both',hierarchyConfirmed:true,hoursMeaning:'total',derivedConfirmed:true};
      const state={settings:{calendar:{workweek:{1:true,2:true,3:true,4:true,5:true,6:false,7:false}}},projects:{order:[],byId:{}},ganttV2:{byProject:{}}};
      const rows=M.records(s,M.recognize(s,{headerRow:1}),opts).records;
      const plan=M.buildPlan(state,rows,opts);
      if(!plan.ok)return {issues:plan.errors,source:s.rows.map(r=>r.values)};
      const next=M.apply(state,plan),gantt=Object.values(next.ganttV2.byProject)[0];
      const again=M.buildPlan(next,rows,opts);
      return {title:Object.values(next.projects.byId)[0].name,issues:[],tasks:gantt.rows,sched:gantt.sched,counts:again.counts,warnings:data.warnings};
    },{data:sample,format});
    expect(r.issues,JSON.stringify(r.source)).toEqual([]);
    expect(r.title).toEqual(sample.project.name);
    expect(r.tasks).toHaveLength(4);
    const [phase,work,check,final]=sample.tasks.map(t=>r.tasks.find(row=>row.name===t.name));
    expect(phase.type).toBe('summary');
    expect(work.parentId).toBe(phase.id);
    expect(work.progress).toBe(25);expect(work.notes).toContain(sample.tasks[1].notes);
    if(format==='gan')expect(work.notes).toContain('12.5');else expect(work.hours).toBe(12.5);
    expect(check.milestone).toBe(true);
    expect(check.predecessor).toBe(work.id+'FS+1');
    expect(final.predecessor).toBe(check.id+'SS+1');
    expect(r.sched[final.id]).toMatchObject({start:'2027-01-08',end:'2027-01-11'});
    expect(r.counts.add).toBe(0);
    expect(r.warnings.length).toBeGreaterThan(0);
  });
}
test('missing references, empty calendars and invalid dates cannot create misleading export files',async({page})=>{
  const result=await page.evaluate(async data=>{
    const bad=async(value,format='mspdi')=>{
      try{await CWSExportProjects.write(format,value);return '';}catch(e){return e.message;}
    };
    data.lang='en';
    const task=data.tasks[3];
    return Promise.all([
      bad({...data,tasks:[task]}),
      bad({...data,workweek:Array(7).fill(false)}),
      bad({...data,tasks:[{...task,start:'2027-02-29',end:'2027-03-05',links:[]}]}),
      bad({...data,tasks:[{...task,start:'',end:'',links:[]}]},'gan'),
      bad({...data,tasks:[{...task,type:'phase'}]},'xer')
    ]);
  },sample);
  for(const error of result)expect(error).toMatch(/Check task|GanttProject/);
});
test('all four project files represent the selected six-day workweek',async({page})=>{
  const files=await page.evaluate(async data=>{
    data.workweek=[true,true,true,true,true,true,false];
    return Promise.all(['mspdi','xer','pmxml','gan'].map(async format=>(await CWSExportProjects.write(format,data)).text()));
  },sample);
  expect(files[0]).toContain('<MinutesPerWeek>2880</MinutesPerWeek>');
  expect(files[1]).toContain('\t8\t48\t192\t2304\t');
  expect(files[2]).toContain('<DayOfWeek>Saturday</DayOfWeek><WorkTime>');
  expect(files[3]).toContain('sat="0"');
});

test('circles are refused and original project rows retain their values',async({page})=>{
  const result=await page.evaluate(async data=>{
    data.tasks[1].links=[{id:'4',type:'FF',lag:-1}];
    const before=JSON.stringify(data.tasks),errors=[];
    for(const format of ['mspdi','xer','pmxml','gan']){
      try{await CWSExportProjects.write(format,data);}catch(e){errors.push(e.message);}
    }
    return {errors,intact:JSON.stringify(data.tasks)===before};
  },sample);
  expect(result.intact).toBe(true);
  expect(result.errors).toHaveLength(4);
  for(const error of result.errors)expect(error).toContain('cirkel');
});
for(const format of ['gan','mspdi','xer','pmxml']){
  test(format+' retains local and external task identities, project number, and links over two imports',async({page})=>{
    const report=await page.evaluate(async({data,format})=>{
      const output=[];
      for(const nr of ['007','']){
        data.project.nr=nr;
        data.tasks=data.tasks.filter(t=>t.type!=='phase').map(t=>({...t,parentId:'',phase:''}));
        data.tasks[0].sourceId='P-T1';data.tasks[1].sourceId='A010';data.tasks[2].sourceId='90';
        const blob=await CWSExportProjects.write(format,data);
        const file=new File([blob],'planning.'+(format==='mspdi'?'xml':format));
        const M=CWSSmartImportModel,opts={target:'hierarchy',mode:'both',hierarchyConfirmed:true,hoursMeaning:'total',derivedConfirmed:true};
        const model={rows:[
          {id:'P-T1',name:'Montage oud',type:'task'},
          {id:'ext1',name:'Keuring oud',type:'task',importSource:{taskId:'A010'}},
          {id:'ext2',name:'Oplevering oud',type:'task',importSource:{taskId:'90'}}
        ],sched:{},revisions:[]};
        let state={projects:{order:['P'],byId:{P:{id:'P',name:nr?'Earlier project':data.project.name,nr}}},settings:{calendar:{workweek:{1:true,2:true,3:true,4:true,5:true,6:false,7:false}}},ganttV2:{byProject:{P:model}}};
        const reader=format==='gan'?CWSImportAsta:format==='mspdi'?CWSImportExchange:CWSImportPrimavera;
        const book=await CWSExportKeys.restore(await reader.read(file),file);
        const sheet=book.sheets[0],rows=M.records(sheet,M.recognize(sheet,{headerRow:1}),opts).records;
        for(let i=0;i<2;i++){
          const plan=M.buildPlan(state,rows,opts);
          if(!plan.ok||plan.counts.add>0)return {errors:plan.errors,counts:plan.counts,source:sheet.rows.map(r=>r.values)};
          state=M.apply(state,plan);
        }
        const tasks=state.ganttV2.byProject.P.rows;
        output.push({nr:state.projects.byId.P.nr,ids:tasks.map(t=>t.id),names:tasks.map(t=>t.name),links:tasks.slice(1).map(t=>t.predecessor)});
      }
      return {output};
    },{data:sample,format});
    expect(report.errors,JSON.stringify(report)).toBeUndefined();
    for(const [i,r] of report.output.entries()){
      expect(r.nr).toBe(i===0?'007':'');expect(r.ids).toEqual(['P-T1','ext1','ext2']);
      expect(r.names).toEqual(sample.tasks.slice(1).map(t=>t.name));
      expect(r.links).toEqual(['P-T1FS+1','ext1SS+1']);
    }
  });
}
test('CWS identity comments are bounded, contain no company state and cannot partially remap malformed IDs',async({page})=>{
  const result=await page.evaluate(async data=>{
    data.privateText='SECRET';data.project.id='TENANT_PRIVATE';data.tasks[1].notes='NOTES_PRIVATE';
    const file=new File([await CWSExportProjects.write('mspdi',data)],'keys.xml');
    const source=await file.text(),book=await CWSImportExchange.read(file),before=JSON.stringify(book);
    const token=source.match(/<!--CWS-PROJECT-KEYS-1:([a-zA-Z0-9+/=]+)-->/)[1];
    const raw=atob(token),bad=['!',btoa('null'),btoa('{"__proto__":{}}'),btoa('["P",[["2","constructor"]]]'),
      btoa('["P",[["2","x"],["3","x"],["4","z"]]]'),btoa('["P",[["2","X;new"],["3","Y"],["4","Z"]]]'),
      btoa('["P",[["1","X"],["3","Y"],["4","Z"]]]'),'A'.repeat(2097156)];
    let refused=0;
    for(const wrong of bad){
      try{await CWSExportKeys.restore(book,source.replace(token,wrong));}catch{refused++;}
    }
    const without=source.replace(/<!--CWS-PROJECT-KEYS-1:.*?-->/,'');
    return {raw,refused,unchanged:JSON.stringify(book)===before,foreign:await CWSExportKeys.restore(book,without)===book};
  },sample);
  expect(result.refused).toBe(8);expect(result.raw).not.toMatch(/PRIVATE|SECRET/);
  expect(result.unchanged).toBe(true);expect(result.foreign).toBe(true);
});
