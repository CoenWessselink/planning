import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {sectors,sectorTitle,detectSector,norms,makePackages} from '../../../js/4d/packages.js';

const en=(_,english)=>english, de=(_,__,german)=>german;
const field = packages=>packages.filter(p=>p.stage==='assembly');
const column = (id,props={})=>({id,kind:'IfcColumn',mark:'K1',phase:'1',material:'S355',...props});

function checkPlan(packages,objects,sector) {
  const keys=new Set(),rules=new Map(norms(sector).map(n=>[n.key,n.unit]));
  for (const p of packages) {
    assert.ok(p.name&&p.key.length<=150&&!keys.has(p.key));
    assert.ok(p.depends.every(k=>keys.has(k)));
    assert.equal(new Set(p.depends).size,p.depends.length);
    assert.deepEqual(p.unit,rules.get(p.normKey));
    assert.ok(Number.isFinite(p.hours)&&p.hours>=0&&p.rate>0&&p.qty>0);
    keys.add(p.key);
  }
  assert.deepEqual(field(packages).flatMap(p=>p.objects.map(o=>o.id)).sort(),objects.map(o=>o.id).sort());
}

test('Six sector profiles with editable independent rates and localized names',()=>{
  assert.deepEqual(sectors,['steel','housing','utility','concrete','timber','mep']);
  assert.deepEqual(makePackages([]),[]);
  assert.equal(detectSector([]),'utility');
  const examples={
    steel:{kind:'IfcBeam',material:'S355',activity:'Productie'},
    housing:{kind:'IfcWall',zone:'Woning 4',area:70},
    utility:{kind:'IfcWindow',building:'Kantoor'},
    concrete:{kind:'IfcFooting',material:'C30/37',volume:12},
    timber:{kind:'IfcWall',material:'CLT',area:15},
    mep:{kind:'IfcDuctSegment',length:12}
  };
  for (const sector of sectors) {
    const objects=[{...examples[sector],id:sector}];
    assert.equal(detectSector(objects),sector);
    assert.ok(sectorTitle(sector,en)&&sectorTitle(sector,de));
    const rules=norms(sector,en);
    assert.equal(rules.length,new Set(rules.map(n=>n.key)).size);
    assert.ok(rules.every(n=>n.label&&n.rate>0));
    rules[0].rate=0;
    assert.ok(norms(sector)[0].rate>0);
    const plan=makePackages(objects,{sector,full:true},de);
    checkPlan(plan,objects,sector);
    assert.equal(plan[0].stage,'engineering');
    assert.equal(plan[1].stage,'procurement');
    assert.equal(plan.at(-1).stage,'inspection');
    assert.ok(field(plan).every(p=>p.warnings.some(w=>w.includes('Zuordnung'))));
  }
});

test('Model hours apply once to installation. Production uses tonnes, with one crew per operation',()=>{
  const objects=[column('a',{kg:1000,hours:0}),column('b',{kg:3000,hours:3}),column('c',{kg:4000})];
  const options={sector:'steel',crew:4,dayHours:6,full:true,rates:{column:8,production:4}};
  const plan=makePackages(objects,options);
  checkPlan(plan,objects,'steel');
  assert.deepEqual(plan.map(p=>p.stage),['engineering','procurement','production','coating','transport','assembly','inspection']);
  const assembly=field(plan)[0], production=plan[2];
  assert.equal(production.qty,8);
  assert.equal(production.unit,'tonne');
  assert.equal(production.hours,64);
  assert.equal(assembly.hours,3+32/8);
  assert.equal(assembly.qty,3);
  assert.ok(assembly.warnings.some(w=>w.includes('Modeluren')));
  assert.equal(field(makePackages(objects,{...options,useHours:false}))[0].hours,12);
  assert.equal(makePackages(objects,{sector:'steel',production:true})[0].stage,'production');
  assert.ok(!makePackages(objects,{...options,production:false,engineering:false})
    .some(p=>['production','coating','engineering'].includes(p.stage)));
});

test('Equal marks are separate occurrences. Assembly members, repeated meshes and duplicate IDs count once',()=>{
  const child=column('child',{hours:99}),a=column('a',{hours:3,meshes:[{member:child},{member:child}]}),b=column('b',{hours:4});
  const objects=[child,a,b,{...b},column('c',{parentId:'b'})];
  const before=structuredClone(objects);
  const plan=makePackages(objects,{sector:'steel',detail:'mark'});
  assert.equal(plan.length,1);
  assert.deepEqual(plan[0].objects,[a,b]);
  assert.equal(plan[0].hours,7);
  assert.ok(plan[0].warnings.length);
  assert.deepEqual(objects,before);
});

test('Amounts in m², m³ and metres. A partial measure cannot be added to a count',()=>{
  for (const [sector,kind,amount,unit,key] of [
    ['housing','IfcWall',{area:90},'m2','walls'],
    ['concrete','IfcWall',{volume:45},'m3','walls'],
    ['mep','IfcPipeSegment',{length:75},'m','pipe']
  ]) {
    const measured={id:'a',kind,phase:'1',...amount};
    const options={sector,rates:{[key]:15,fallback:4},crew:3};
    const [p]=makePackages([measured],options);
    assert.equal(p.unit,unit);
    assert.equal(p.hours,Object.values(amount)[0]/15*24);
    const [mixed]=makePackages([measured,{id:'b',kind,phase:'1'}],options,en);
    assert.equal(mixed.qty,2);
    assert.equal(mixed.unit,'piece');
    assert.equal(mixed.hours,12);
    assert.equal(mixed.normKey,'fallback');
    assert.match(mixed.warnings[0],/Incomplete quantities/);
  }
});

test('Grid bands span both letter axes, keep explicit zones, detect crossing ranges and reverse in natural order',()=>{
  const objects=['A/1','B/2','C/3','D/2-3','A/11'].map((grid,i)=>column(String(i),{grid}));
  const opts={sector:'steel',detail:'zone',zoneSize:2};
  const plan=makePackages(objects,opts);
  assert.deepEqual(plan.map(p=>p.objects.length),[2,2,1]);
  assert.match(plan[0].name,/1–2/);
  assert.match(plan[1].warnings[0],/meerdere zones/);
  assert.match(plan[2].name,/11–12/);
  const reversed=makePackages(objects,{...opts,direction:'desc'});
  assert.deepEqual(reversed.map(p=>p.key),plan.map(p=>p.key).reverse());
  assert.match(makePackages([column(1,{grid:'A/1',zone:'B'})],opts)[0].name,/Zone B/);
});

test('Keys follow the original group across localized names, revisions and different array order',()=>{
  const a=column('a',{building:'A',storey:'2'}),b=column('b',{building:'B',storey:'2'}),
    c=column('c',{building:'A',storey:'10'}),d=column('d',{building:'A',storey:'1'});
  const opts={sector:'steel',detail:'storey',full:true};
  const original=makePackages([a,b,c],opts), changed=makePackages([c,d,a],{...opts,direction:'desc',crew:6},de);
  checkPlan(original,[a,b,c],'steel');
  assert.deepEqual(field(original).map(p=>p.objects[0].id),['a','c','b']);
  for (const o of [a,c]) {
    const keys=plan=>plan.filter(p=>p.objects.includes(o)).map(p=>p.key);
    assert.deepEqual(keys(original),keys(changed));
  }
});

test('Bedrijfshal fixture has 74 occurrences and 118.5 installation hours, including missing phases',async()=>{
  // This checks the actual sample properties. reader.mjs tests the IFC parser independently.
  const text=await readFile(new URL('../../../assets/4d/Bedrijfshal.ifc',import.meta.url),'utf8');
  const objects=[];
  for (const line of text.split('\n')) {
    const record=line.match(/^#\d+=(IFC\w+)\('([^']+)'.*?,'([^']*)',.*\);/);
    if (record&&/^(IFCFOOTING|IFCBEAM|IFCROOF|IFCCOLUMN|IFCELEMENTASSEMBLY|IFCDOOR|IFCWINDOW|IFCSLAB|IFCWALL)$/.test(record[1])) {
      objects.push({kind:record[1],id:record[2],name:record[3],building:'Bedrijfshal',storey:'Begane grond'});
    }
    const match=line.match(/IFCPROPERTYSINGLEVALUE\('([^']+)',.*,IFCLABEL\('([^']+)'\)/);
    if (!match||!objects.length) continue;
    const field={Fase:'phase',Merknummer:'mark',Stramien:'grid',Materiaal:'material',Arbeidsuren:'hours',Activiteit:'activity'}[match[1]];
    if (field) objects.at(-1)[field]=field==='hours'?Number(match[2]):match[2];
  }
  assert.equal(objects.length,74);
  assert.equal(detectSector(objects),'steel');
  for (const detail of ['phase','zone','mark','storey']) {
    const plan=makePackages(objects,{detail,zoneSize:2,full:true});
    checkPlan(plan,objects,'steel');
    assert.equal(field(plan).reduce((sum,p)=>sum+p.hours,0),118.5);
    assert.equal(plan.filter(p=>p.stage==='coating').flatMap(p=>p.objects).length,27);
    if (detail==='phase') assert.ok(field(plan).some(p=>p.warnings.some(w=>w.includes('Indeling'))));
  }
});

test('Descending travel never reverses prerequisites like foundations and the envelope',()=>{
  const plan=makePackages([
    {id:'roof',kind:'IfcRoof',phase:'3',area:40},
    column('A',{phase:'1'}),column('B',{phase:'2'}),column('missing',{phase:''}),
    {id:'footing',kind:'IfcFooting',phase:'0'},{id:'door',kind:'IfcDoor',phase:'4'}
  ],{sector:'steel',direction:'desc'});
  assert.deepEqual(plan.map(p=>p.objects[0].id),['footing','missing','B','A','roof','door']);
  assert.ok(plan[1].warnings.length>0);
  assert.deepEqual(plan.slice(1).map(p=>p.depends),plan.slice(0,-1).map(p=>[p.key]));
});

test('Steel workflow excludes concrete and timber columns from coating while retaining all installation links',()=>{
  const mixed=[column('s'),column('c',{material:'C30/37'}),column('t',{material:'GL24h'})];
  const plan=makePackages(mixed,{sector:'steel',full:true});
  checkPlan(plan,mixed,'steel');
  const coat=plan.find(p=>p.stage==='coating');
  assert.deepEqual(coat.objects,[mixed[0]]);
  assert.ok(!coat.name.includes('plaatsen'));
  assert.ok(field(plan)[0].warnings.some(w=>w.includes('materiaal')));
});
