import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {encode,verify} from '../../../assets/export-mpp/0.4.3/encode.js';
import {readCfb,writeCfb,PROJECT_CLSID,parseProps,buildProps,encodeUnicode} from '../../../assets/export-mpp/0.4.3/index.js';
import {records} from '../../../assets/export-mpp/0.4.3/records.js';
import {read} from '../../../assets/import-mpp/0.2.0/dist/mpp.js';

const title='Hal A – Düsseldorf 🏗';
const first='2027-01-04';
const week=[true,true,true,true,true,false,false];
const metadata=['\x01CompObj','Props14','\x05SummaryInformation','\x05DocumentSummaryInformation'];
const prototype=()=>readCfb(Uint8Array.from(Buffer.from(records,'base64')));
const decode=bytes=>{
  const result=read(bytes,{preserveUnknownFields:false,includeCustomFlags:false,documentMetadata:true});
  assert.deepEqual(result.diagnostics,[]);
  return result.project;
};
const simple=()=>({
  title,first,week,links:[],
  rows:[{n:1,name:'Opbouw & montage',level:1,parent:0,group:false,start:first,end:first,days:1,hours:6.5,pct:25,milestone:false}]
});

test('MPP prototypes rebuild exactly from synthetic records without writing to the working tree',()=>{
  const generator=new URL('../../../scripts/build-mpp-prototypes.mjs',import.meta.url);
  const source='import {seed} from '+JSON.stringify(generator.href)+'; process.stdout.write(seed);';
  const rebuilt=execFileSync(process.execPath,['--input-type=module','-e',source,'--','--check'],{encoding:'utf8'});
  assert.equal(rebuilt,records);
  assert.equal(createHash('sha256').update(Buffer.from(records,'base64')).digest('hex'),
    'dcbdaad38c663c9824d10caba21213a9f82505e8143b5cd483c19b224f4f6fe1');
  const doc=prototype();
  assert.equal(doc.paths().length,41);
  assert.deepEqual(parseProps(doc.get('Props14')).order,[]);
  for(const name of metadata.slice(2)){
    const section=Buffer.from(doc.get(name));
    assert.equal(section.length,72);
    assert.equal(section.readUInt32LE(52),1);
    assert.equal(section.readUInt32LE(56),1);
    assert.equal(section.readUInt16LE(68),1252);
  }
});

test('MPP preserves hierarchy, dates, Unicode, milestone, progress, labour hours and a six-day week',()=>{
  const {bytes,review}=encode({
    title,first,week:[true,true,true,true,true,true,false],
    rows:[
      {n:1,name:'Bouw',level:1,parent:0,group:true,start:first,end:'2027-01-07',days:4,hours:13,pct:0,milestone:false},
      {n:2,name:'Köln & montage',level:2,parent:1,group:false,start:first,end:'2027-01-05',days:2,hours:13,pct:25,milestone:false,
        notes:'HIDDEN-NOTE-919',sourceId:'HIDDEN-ID-076',department:'HIDDEN-TEAM-078'},
      {n:3,name:'Controle',level:2,parent:1,group:false,start:'2027-01-07',end:'2027-01-07',days:0,hours:0,pct:0,milestone:true}
    ],
    links:[{from:2,to:3,kind:'FS',lag:1}]
  });
  assert.equal(review,false);
  assert.deepEqual(Array.from(bytes.slice(0,8)),[208,207,17,224,161,177,26,225]);
  const p=decode(bytes);
  assert.equal(p.properties.title,title);
  assert.equal(p.properties.minutes_per_week,2880);
  assert.equal(p.calendars[0].week[6].working,true);
  assert.equal(p.calendars[0].week[0].working,false);
  assert.deepEqual(p.tasks.map(t=>t.name),[title,'Bouw','Köln & montage','Controle']);
  const [,group,task,milestone]=p.tasks;
  assert.equal(group.summary,true);
  assert.equal(group.work.hours,13);
  assert.equal(task.parent,1);
  assert.equal(task.outline_level,2);
  assert.equal(task.start,'2027-01-04T08:00:00');
  assert.equal(task.finish,'2027-01-05T17:00:00');
  assert.equal(task.percent_complete.raw,25);
  assert.equal(task.work.hours,13);
  assert.equal(task.duration.minutes,960);
  assert.equal(milestone.milestone,true);
  assert.equal(milestone.start,milestone.finish);
  assert.deepEqual(p.relations.map(l=>[l.from,l.to,l.type,l.lag.minutes]),[[2,3,'finish_to_start',480]]);
  assert.equal(p.resources.length+p.assignments.length,0);
  const doc=readCfb(bytes),base=prototype();
  assert.deepEqual(doc.paths().sort(),base.paths().sort());
  for(const path of metadata) assert.deepEqual(doc.get(path),base.get(path));
  const keys=tree=>parseProps(tree.get('   114/Props')).order;
  assert.deepEqual(keys(doc),keys(base));
  for(const encoding of ['utf8','utf16le']) assert.equal(Buffer.from(bytes).includes(Buffer.from('HIDDEN-',encoding)),false);
});

test('MPP round-trips 1,000 tasks and 999 dependencies across all four kinds and signed lags',()=>{
  const kinds=['FS','SS','FF','SF'];
  const names=['finish_to_start','start_to_start','finish_to_finish','start_to_finish'];
  const rows=Array.from({length:1000},(_,i)=>{
    const day=new Date(Date.UTC(2027,0,4+Math.floor(i/5)*7+i%5)).toISOString().slice(0,10);
    return {n:i+1,name:'Werk '+(i+1),level:1,parent:0,group:false,start:day,end:day,days:1,hours:i%11+0.5,pct:i%101,milestone:false};
  });
  const links=rows.slice(1).map((row,i)=>({from:i+1,to:row.n,kind:kinds[i%4],lag:[-1,0,1][i%3]}));
  const {bytes,review}=encode({title,first,week,rows,links});
  assert.equal(review,true); // Some positive lags require later successor dates.
  const p=decode(bytes);
  assert.equal(p.tasks.length,1001);
  assert.equal(p.relations.length,999);
  for(const r of rows){
    const t=p.tasks[r.n];
    assert.deepEqual([t.id,t.name,t.start,t.finish,t.work.hours,t.percent_complete.raw],
      [r.n,r.name,r.start+'T08:00:00',r.end+'T17:00:00',r.hours,r.pct]);
  }
  assert.deepEqual(p.relations.map(l=>[l.from,l.to,l.type,l.lag.minutes]),
    links.map(l=>[l.from,l.to,names[kinds.indexOf(l.kind)],l.lag*480]));
});

test('MPP validation rejects modified metadata and extra streams, including replacements at the same stream count',()=>{
  const input=simple();
  const {bytes}=encode(input);
  const plan={title,relations:[],tasks:[{
    uid:1,name:input.rows[0].name,outlineLevel:1,parentUid:0,summary:false,durationDays:1,
    start:new Date(first+'T08:00:00Z'),finish:new Date(first+'T17:00:00Z'),percentComplete:25,workHours:6.5
  }]};
  assert.doesNotThrow(()=>verify(bytes,plan));
  const reject=change=>{
    const doc=readCfb(bytes.slice());
    change(doc);
    const changed=writeCfb(doc,PROJECT_CLSID);
    assert.throws(()=>verify(changed,plan),/MPP_VALIDATE/);
  };
  for(const path of metadata) reject(doc=>{doc.get(path)[0]^=1;});
  reject(doc=>{
    const path='   114/Props';
    const {header,values,order}=parseProps(doc.get(path));
    const author=37748748;
    assert.equal(values.has(author),false);
    values.set(author,encodeUnicode('HIDDEN-TEST-AUTHOR'));
    doc.set(path,buildProps(header,values,[...order,author]));
  });
  reject(doc=>doc.set('VBA/Module1',new Uint8Array([1])));
  reject(doc=>{
    doc.storage('   114/TBkndOutlCode').children.delete('Var2Data');
    doc.set('Private/Hidden',new Uint8Array([1]));
    assert.equal(doc.paths().length,41);
  });
});

test('MPP rejects empty or oversized schedules, too many links and unusable workweeks before writing',()=>{
  const valid=simple();
  for(const delta of [
    {rows:[]},{rows:Array(5000).fill(valid.rows[0])},{links:Array(30001).fill({from:1,to:2,kind:'FS',lag:0})},
    {week:week.slice(1)},{week:[...week,false]},{week:Array(7).fill(false)}
  ]) assert.throws(()=>encode({...valid,...delta}),/MPP_VALIDATE/);
});

test('MPP rolls a completed zero-duration milestone up to the phase and the project',()=>{
  const {bytes}=encode({
    title,first,week,links:[],
    rows:[
      {n:1,name:'Oplevering',level:1,parent:0,group:true,start:first,end:first,days:0,hours:0,pct:100,milestone:false},
      {n:2,name:'Gereed',level:2,parent:1,group:false,start:first,end:first,days:0,hours:0,pct:100,milestone:true}
    ]
  });
  const {tasks}=decode(bytes);
  assert.deepEqual(tasks.map(t=>t.name),[title,'Oplevering','Gereed']);
  assert.deepEqual(tasks.map(t=>t.percent_complete.raw),[100,100,100]);
  assert.equal(tasks[1].summary,true);
  assert.equal(tasks[2].milestone,true);
  assert.equal(tasks[2].duration.minutes,0);
  assert.equal(tasks[2].start,tasks[2].finish);
});
