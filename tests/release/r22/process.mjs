// node --test tests/release/r22/process.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {steps, stageOf, setupData, processLinks, setTask, progressState, parts, entityType, midpoint, colorFor} from '../../../js/4d/process.js';
import {match, totals} from '../../../js/4d/planning.js';
import {framePlan, csvParts} from '../../../js/4d/records.js';

const part=(id,extra={})=>({id,mark:'K101',phase:'02',grid:'A/1',kind:'IfcColumn',name:'Kolom',material:'S355',...extra});
const task=(id,name,extra={})=>({id,name,mark:'K101',phase:'02',start:'2028-03-01',end:'2028-03-02',...extra});
const rows=[task('p','Productie'),task('c','Conservering'),task('t','Transport'),task('m','Montage')];

test('Initialisatie behoudt opgeslagen werk en scheidt projecten en bewerkingen',()=>{
  const manual=new Map([['a','m']]),production=new Map([['a','p']]),documents=[{phase:'02'}];
  const data=setupData({manual,stages:{production},documents});
  assert.equal(setupData(data),data);
  assert.equal(data.manual,manual);
  assert.equal(data.documents,documents);
  assert.equal(data.stages.production,production);
  assert.deepEqual(steps,['production','coating','transport','assembly']);
  assert.equal(new Set(steps.map(k=>data.stages[k])).size,4);
  assert.notEqual(setupData({}).stages.production,production);
  assert.ok(data.proposals instanceof Map&&data.history instanceof Map&&Array.isArray(data.bookmarks));
});

test('Taaknaam gaat voor pad en afdeling. Gemengde bewerkingen blijven onbeslist',()=>{
  for(const [name,stage] of [['Lassen','production'],['Fabrication','production'],['Verzinken','coating'],
    ['Beschichtung','coating'],['Shipping','transport'],['Anlieferung','transport'],['Erection','assembly'],['Einbau','assembly']]){
    assert.equal(stageOf({name,path:'Montage',department:'Transport'}),stage,name);
  }
  assert.equal(stageOf({name:'K101',path:'Hal / Productie',department:'Montage'}),'production');
  assert.equal(stageOf({name:'K101',department:'Expeditie'}),'transport');
  assert.equal(stageOf({name:'Productie en montage',path:'Transport'}),'');
  assert.equal(stageOf({name:'K101',path:'Coating / levering',department:'Productie'}),'');
  assert.equal(stageOf({name:'Welding'}),'production');
  for(const name of ['Monteren','Assemblage'])assert.equal(stageOf({name}),'assembly');
  assert.equal(stageOf({name:'Werkoverleg'}),'');
});

test('Eén merk krijgt vier zelfstandige proceskoppelingen naast de reguliere bouwstand',()=>{
  const data=setupData({objects:[part('a'),part('b',{phase:'03'})]});
  const regular=match(data.objects,rows);
  const links=processLinks(data,rows,regular);
  assert.equal(links('schedule'),regular);
  assert.equal(links('material'),regular);
  assert.equal(regular.get('a').row.id,'m');
  steps.forEach((stage,i)=>{
    const map=links(stage);
    assert.equal(map,links(stage));
    assert.equal(map.get('a').row,rows[i]);
    assert.equal(map.get('a').reason,'phaseMark');
    assert.equal(map.get('b').reason,'missing');
  });
});

test('Gelijke kandidaten blijven ambigu, mijlpalen, samenvattingen en verkeerde stramienen vallen af',()=>{
  const data=setupData({objects:[part('a')]});
  const alternatives=[task('x','Productie'),task('y','Productie'),task('s','Productie',{type:'summary',grid:'A/1'}),
    task('ms','Productie',{type:'milestone',grid:'A/1'}),task('flag','Productie',{milestone:true,grid:'A/1'}),
    task('bad','Productie',{grid:'B/1'}),task('mixed','Montage en productie',{grid:'A/1'})];
  for(const order of [alternatives,[...alternatives].reverse()]){
    const get=processLinks(data,order,new Map());
    assert.deepEqual(get('production').get('a'),{reason:'ambiguous',row:undefined});
    assert.equal(get('assembly').get('a').reason,'missing');
  }
  const exact=task('ok','Productie',{grid:'A/1'});
  assert.equal(processLinks(data,[...alternatives,exact],new Map())('production').get('a').row,exact);
});

test('Handmatig toewijzen, uitsluiten en terug naar automatisch raken alleen de gekozen bewerking',()=>{
  const data=setupData({objects:[part('a'),part('b')]});
  const regular=match(data.objects,rows);
  const pick=()=>processLinks(data,[...rows,task('custom','Extern werk'),task('s','Verzinken',{type:'summary'})],regular);
  const changes=data.stages.coating;
  setTask(changes,new Set(['a','b','unknown']),'custom');
  const manual=pick();
  assert.equal(manual('coating').size,2);
  assert.equal(manual('coating').get('a').row.id,'custom');
  assert.equal(manual('coating').get('b').reason,'manual');
  assert.equal(manual('assembly').get('a').row.id,'m');
  assert.equal(regular.get('a').row.id,'m');
  setTask(changes,['a'],'');
  setTask(changes,['b'],'removed');
  const revised=pick()('coating');
  assert.deepEqual(revised.get('a'),{row:undefined,reason:'excluded'});
  assert.deepEqual(revised.get('b'),{row:undefined,reason:'removed'});
  setTask(changes,['b'],'s');
  assert.equal(pick()('coating').get('b').reason,'removed');
  setTask(changes,['a','b'],null);
  assert.equal(pick()('coating').get('a').row.id,'c');
  assert.equal(data.manual.size,0);
});

test('De tijdbalk onderscheidt zeven kalenderdagen, inclusieve start en einde en ongeplande taken',()=>{
  for(const n of [undefined,NaN,2.1])assert.throws(()=>framePlan('2028-02-22','2028-03-03',n));
  const dates=framePlan('2028-02-22','2028-03-03',100);
  assert.deepEqual(dates.map(date=>progressState(rows[0],date,false)),
    ['future',...Array(7).fill('soon'),'active','active','built']);
  assert.equal(progressState(null,'2028-03-01',false),'review');
  assert.equal(progressState({...rows[0],unscheduled:true},'2028-03-01',false),'review');
});

test('Gerapporteerde voortgang bepaalt gereed of te laat, los van de geplande stand',()=>{
  const state=(props,date='2028-03-03')=>progressState({...rows[0],...props},date,true);
  assert.equal(state({progress:40}),'late');
  assert.equal(state({progress:40},'2028-03-02'),'active');
  assert.equal(state({progress:100}),'built');
  assert.equal(state({status:'Gereed'}),'built');
  assert.equal(state({progress:0},'2028-02-29'),'soon');
  assert.equal(state({status:'In uitvoering'},'2028-02-29'),'active');
  assert.equal(progressState(null,'2028-03-03',true),'review');
});

test('Videoframes respecteren limiet, kalender en eerste en laatste opnamedatum',()=>{
  assert.deepEqual(framePlan('2028-02-29','2028-02-29',24),['2028-02-29']);
  assert.deepEqual(framePlan('2028-02-28','2028-03-01',24),['2028-02-28','2028-02-29','2028-03-01']);
  const frames=framePlan('2027-11-02','2029-01-08',72);
  assert.equal(frames.length,72);
  assert.equal(frames[0],'2027-11-02');
  assert.equal(frames.at(-1),'2029-01-08');
  assert.ok(frames.every((v,i)=>!i||v>frames[i-1]));
  for(const args of [['2028-01-02','2028-01-01',20],['','2028-01-01',20],['1900-01-01','2028-01-01',20],['2028-01-01','2028-01-02',1]])
    assert.throws(()=>framePlan(...args));
});

test('Onderdelen met meerdere meshes tellen eenmaal en houden hun eigen materiaal en ouder-ID',()=>{
  const bolt={id:'bolt',kind:'IfcMechanicalFastener',kg:1,material:'8.8'};
  const plate={id:'plate',kind:'IfcPlate',kg:3,material:'S235'};
  const model=part('assembly',{kg:4,meshes:[{member:bolt},{member:{...bolt}},{member:plate}]});
  const grouped=parts(model);
  assert.deepEqual(grouped.map(o=>[o.parentId,o.id,o.meshes.length,entityType(o)]),
    [['assembly','bolt',2,'bolt'],['assembly','plate',1,'plate']]);
  assert.equal(totals(grouped).kg,4);
  assert.equal(grouped[1].material,'S235');
  assert.equal(model.meshes.length,3);
  assert.equal(parts(part('single',{meshes:[{},{}]}))[0].id,'single');
  assert.deepEqual(midpoint([-3,1,-1,5,7,5]),[1,4,2]);
  assert.notEqual(colorFor('S235'),colorFor('S355'));
  assert.ok(Number.isInteger(colorFor(''))&&colorFor('')>=0&&colorFor('')<=0xffffff);
});

test('CSV volgt de gekozen processtap en onderscheidt gemeten en geraamde uren',async()=>{
  const data=setupData({objects:[part('a',{name:'=Onveilig',hours:0}),part('b',{kg:500})],rate:8,unit:'ton'});
  const coating=processLinks(data,rows,new Map())('coating');
  const file=csvParts(data.objects,data,coating);
  const [header,a,b]=(await file.text()).split('\r\n');
  assert.match(header,/Bron uren/);
  assert.ok(a.includes('"\'=Onveilig"'));
  assert.ok(a.endsWith('"0";"model";"Conservering";"2028-03-01";"2028-03-02"'));
  assert.ok(b.endsWith('"4";"estimate";"Conservering";"2028-03-01";"2028-03-02"'));
});
