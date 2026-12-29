// node --test tests/release/r22/planning.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { match, groupKey, organize, effort, totals, phaseAt, days, plus, csv, gridLevels } from '../../../js/4d/planning.js';

test('Herhaalde rasters zijn per hoogte kiesbaar met behoud van alle XYZ-punten',()=>{
  const axis=(label,x,z)=>({label,points:[[x,0,z],[x,20,z]]});
  const axes=[axis('A',1,5),axis('B',4,5),axis('B',4,0),axis('A',1,0)];
  const {levels,repeat}=gridLevels(axes);
  assert.equal(repeat,true);
  assert.deepEqual(levels.map(([z])=>z),[0,5]);
  assert.equal(levels[0][0],0);
  assert.equal(levels[1][1][0],axes[0]);
  axes[3].points[0][0]+=.001;
  assert.equal(gridLevels(axes).repeat,false);
  axes[3]=axis('C',1,0);
  assert.equal(gridLevels(axes).repeat,false);
  axes[3].points[0][2]=.2;
  assert.deepEqual(gridLevels(axes),{levels:[],repeat:false});
});

const column = (id = 'obj-1', props = {}) => ({
  id, kind: 'IfcColumn', name: 'Kolom', phase: '02', mark: 'K101', grid: 'C',
  activity: '', material: 'S355', kg: null, hours: null, ...props
});
const task = (id, name, props = {}) => ({ id, name, ...props });
const link = (o, rows) => match([o], rows).get(String(o.id));

test('Tekla fase + merk kiest de specifiekste taak, ook met niet-unieke taaknamen', () => {
  const rows = [
    task('phase', 'Montage kolommen fase 2'),
    task('old', 'Montage', {customFields: {Fase: 1, ASSEMBLY_POS: 'K101'}}),
    task('new', 'Montage', {customFields: {Fase: 2, ASSEMBLY_POS: 'K101'}})
  ];
  for (const order of [rows, rows.toReversed()]) {
    const found = link(column('id', {phase: 'Fase 002'}), order);
    assert.equal(found.row?.id, 'new');
    assert.equal(found.reason, 'phaseMark');
  }
});

test('Taakpad en merk uit taaktekst werken zonder eigen Gantt-kolommen', () => {
  const found = link(column(), [task('id', 'Montage merk K101', {path: 'Bedrijfshal / Fase 02'})]);
  assert.equal(found.row?.id, 'id');
  assert.equal(found.reason, 'phaseMark');
});

test('Montagefase en type onderscheiden kolom en ligger in dezelfde fase', () => {
  const a = column('a', {mark: ''});
  const b = column('b', {mark: '', kind: 'IfcBeam', name: 'HEA 300'});
  const refs = match([a, b], [
    task('tr', 'Montage Träger', {fields: {Bauphase: '2'}}),
    task('co', 'Install columns', {fields: {Phase: '02'}}),
    task('wrong', 'Montage kolommen fase 20')
  ]);
  assert.equal(refs.get('a').row?.id, 'co');
  assert.equal(refs.get('b').row?.id, 'tr');
});

test('Zelfde merk in twee fases koppelt nooit automatisch op alleen het merk', () => {
  const objects = [column('p1', {phase: '1'}), column('p2')];
  const mark = task('all', 'Montage merk K101');
  const links = match(objects, [mark]);
  for (const result of links.values()) assert.equal(result.row, undefined);
  const known = match(objects, [mark, task('first', 'Montage fase 1 merk K101'), task('second', 'Montage fase 2 merk K101')]);
  assert.equal(known.get('p1').row?.id, 'first');
  assert.equal(known.get('p2').row?.id, 'second');
});

test('Afzonderlijke exemplaren met hetzelfde merk en fase houden hun eigen stramien', () => {
  const a = column('a'), b = column('b', {grid: 'D'});
  const links = match([a, b], [
    task('t1', 'Montage', {fields: {Merknummer: 'K101', Stramien:'C'}}),
    task('t2', 'Montage', {fields: {Merknummer: 'K101', Stramien:'D'}})
  ]);
  assert.equal(links.size, 2);
  assert.equal(links.get('a').row?.id, 't1');
  assert.equal(links.get('b').row?.id, 't2');
});

test('Gelijke beste kandidaten vragen beoordeling, los van rijvolgorde', () => {
  const rows = [task('c1', 'Montage kolommen fase 2'), task('c2', 'Montage kolommen fase 2')];
  for (const order of [rows, rows.toReversed()]) {
    const result = link(column(), order);
    assert.equal(result.row, undefined);
    assert.equal(result.reason, 'ambiguous');
  }
});

test('Handmatige keuze, uitsluiting en verdwenen taak blijven op objectniveau', () => {
  const rows = [task('auto', 'Montage fase 2 merk K101'), task('other', 'Speciale bewerking')];
  const manual = new Map([['a','other'], ['b',''], ['c','removed-id']]);
  const objects = ['a', 'b', 'c', 'd'].map(id => column(id));
  const links = match(objects, rows, manual);
  assert.deepEqual([...links.values()].map(l => [l.reason,l.row?.id]), [
    ['manual','other'], ['excluded',undefined], ['removed',undefined], ['phaseMark','auto']
  ]);
});

test('Productie, transport en engineering worden geen montage zonder overeenkomstige activiteit', () => {
  const rows = ['Productie', 'Transport', 'Engineering', 'Conserveren'].map((name, i) => task('pre'+i, name+' fase 2 merk K101'));
  assert.equal(link(column(), rows).row, undefined);
  assert.equal(link(column('id', {activity:'Transport'}), rows).row?.id, 'pre1');
  assert.equal(link(column(), [...rows, task('mount','Montage fase 2')]).row?.id, 'mount');
});

test('Geen koppeling zonder bewijs en geen deelmatch op een langer merk', () => {
  assert.equal(link(column(), [task('x','Bouwplaats inrichten')]).row, undefined);
  assert.equal(link(column(), [task('x','Montage merk K1010')]).row, undefined);
  assert.equal(link(column('id', {mark:''}), [task('x','Montage fase 2 merk K101')]).row, undefined);
  assert.equal(link(column(), [task('x','Montage fase 20 merk K101')]).row, undefined);
});

const rejected = [
  ['samenvatting', task('s','Montage K101',{type:'summary'})],
  ['mijlpaal via vlag', task('m','Montage K101',{milestone:true})],
  ['mijlpaal via taaktype', task('m','Montage K101',{type:'milestone'})],
  ['ander expliciet merk ondanks titel', task('m','Montage K101',{customFields:{Merk:'K202'}})],
  ['ander expliciet stramien ondanks titel', task('g','Montage stramien C',{fields:{Stramien:'A'}})],
  ['ander stramien in taaknaam', task('g','Montage kolommen fase 2 stramien A')],
  ['bekend afwijkend objecttype', task('t','Montage liggers fase 2 merk K101')],
  ['afwijkende merkcode in taaknaam', task('m','Montage kolommen fase 2 K999')],
  ['asnummer is geen fase', task('a','Montage as 2'), {grid:''}]
];
for (const [label, row, props] of rejected) {
  test('Geen automatische koppeling bij ' + label, () => {
    assert.equal(link(column('O1',props), [row]).row, undefined);
  });
}

test('Expliciet merk K-101 in taaktekst en modelmerk K101 komen overeen', () => {
  assert.equal(link(column(), [task('same','Montage fase 2 merk K-101')]).row?.id, 'same');
});

test('Groeperen houdt elke instantie, onderscheidt activiteiten en sorteert fasen numeriek', () => {
  const objects = [column('a', {phase:'10'}), column('b'), column('c'), column('d',{activity:'Productie'})];
  const groups = organize(objects);
  assert.equal(groups.length, 3);
  assert.equal(groups.at(-1).phase, '10');
  assert.deepEqual(groups.find(g=>g.id === groupKey(objects[1])).objects.map(o=>o.id), ['b','c']);
  assert.deepEqual(groups.flatMap(g=>g.objects.map(o=>o.id)).sort(), ['a','b','c','d']);
  assert.deepEqual(objects.map(o=>o.id), ['a','b','c','d']);
});

test('Modeluren, inclusief nul, gaan voor een raming per stuk of ton', () => {
  assert.deepEqual(effort({hours: 0, kg: 55}, 10, 'piece'), {hours:0,source:'model'});
  assert.deepEqual(effort({hours: 1.25, kg: 500}, 10, 'ton'), {hours:1.25,source:'model'});
  assert.deepEqual(effort({hours:null}, 2, 'piece'), {hours:2,source:'estimate'});
  assert.deepEqual(effort({kg: 1250}, 4, 'ton'), {hours:5,source:'estimate'});
  for (const [obj, rate] of [[{},4], [{kg:0},4], [{kg:100},0], [{kg:500},-1], [{hours:-3},Infinity]]) {
    assert.deepEqual(effort(obj, rate, 'ton'), {hours:null,source:'unknown'});
  }
});

test('Totalen houden onbekende waarden apart en tellen een dubbel merk twee keer', () => {
  const objects = [
    column('1',{kg: 750,hours: 0}),
    column('2',{kg: 500}),
    column('3',{material:'S235',hours: 1.5}),
    column('4',{material:'S235'})
  ];
  assert.deepEqual(totals(objects, 4, 'ton'), {
    kg:1250,weighed:2,hours:3.5,estimates:1,unknown:1,materials:new Map([['S355',2],['S235',2]])
  });
});

test('Geplande bouwstand gebruikt inclusieve start- en einddatum en negeert werkelijke voortgang', () => {
  const t = {start:'2027-02-24', end:'2027-02-26', progress:100};
  assert.deepEqual(['23','24','25','26','27'].map(day=>phaseAt(t,'2027-02-'+day)), ['future','active','active','active','built']);
  for (const r of [null, {}, {start:t.start}, {...t,unscheduled:true}]) assert.equal(phaseAt(r,t.start),'review');
});

test('Werkelijke voortgang toont te late taken en respecteert gereedmeldingen', () => {
  const state = props => phaseAt({start:'2027-02-24', end:'2027-02-26', ...props},'2027-02-27',true);
  assert.equal(phaseAt(null,'2027-02-27',true),'review');
  assert.equal(state({progress:50}),'late');
  assert.equal(state({progress:100}),'built');
  for (const status of ['done','gereed']) assert.equal(state({status}),'built');
  assert.equal(state({progress:0,end:'2027-02-28'}),'future');
  assert.equal(state({progress:40,end:'2027-02-27'}),'active');
});

test('Dagberekening blijft gelijk rond zomer- en wintertijd en schrikkeldag', () => {
  for (const [a,b] of [['2027-03-27','2027-03-29'],['2027-10-30','2027-11-01'],['2028-02-28','2028-03-01']]) {
    assert.equal(days(a,b),2);
    assert.equal(plus(a,2),b);
    assert.equal(plus(b,-2),a);
  }
});

test('CSV voor Nederlandse Excel bewaart nul, Unicode, puntkomma, aanhalingstekens en regeleinden', () => {
  const body = csv([['Merk','Materiaal','Uren','Notitie'],['K;01','Staal “é”',0,'a"b\nc'],['',null,undefined,'']]);
  assert.equal(body, '\uFEFF"Merk";"Materiaal";"Uren";"Notitie"\r\n"K;01";"Staal “é”";"0";"a""b\nc"\r\n"";"";"";""');
});

test('CSV neutraliseert formuletekens, ook na witruimte of een stuurteken', () => {
  for (const value of ['=1+1','+1','-2','@A1','  =1','\t=3','\r\n+2','\u0001@A2']) {
    assert.equal(csv([[value]]), '\uFEFF"\''+value+'"');
  }
});

test('Alphanumeric phases and axes never become implicit marks',()=>{
  assert.equal(link(column('a',{phase:'A01'}),[task('a','Montage fase A01')]).reason,'phase');
  assert.equal(link(column('b',{grid:'C12'}),[task('b','Montage stramien C12')]).reason,'grid');
  assert.equal(link(column('c',{mark:'41'}),[task('c','Montage week 41')]).row,undefined);
});
test('Source activity outranks generic installation',()=>{
  assert.equal(link(column('t',{activity:'Transport'}),[task('m','Montage fase 2 merk K101'),task('t','Transport fase 2 merk K101')]).row?.id,'t');
});

test('Een expliciet merk behoudt achtervoegsels en meerdere delen',()=>{
  for(const mark of ['K123-A','K123.A','K123_A','K123/A','K-123-A','K123-B.2']){
    const item=task('t','Montage fase 2 merk '+mark);
    assert.equal(link(column('juist',{mark}),[item]).reason,'phaseMark',mark);
    assert.equal(link(column('ander',{mark:'K123'}),[item]).row,undefined,mark);
  }
  assert.equal(link(column(),[task('t','Montage fase 2 merk K 101')]).reason,'phaseMark');
});

test('Ook zonder het woord merk sluit een afwijkend merk een fasematch uit',()=>{
  for(const mark of ['K-111','K123-A','K9']){
    const item=task('t','Montage fase 2 '+mark);
    assert.equal(link(column('juist',{mark}),[item]).reason,'phaseMark');
    assert.equal(link(column('ander',{mark:'K123'}),[item]).row,undefined);
  }
  const axis=task('as','Montage fase 2 stramien C-12');
  assert.equal(link(column('obj',{grid:'C-12'}),[axis]).reason,'grid');
});

test('Fase komt uit het veld, dan uit de taak en dan uit de dichtstbijzijnde bovenliggende fase',()=>{
  const a=task('eigen','Montage fase 2 merk K101',{path:'Hal / Fase 1'});
  const b=task('pad','Montage merk K101',{path:'Fase 1 / Fase 02 / Staal'});
  const c=task('veld','Montage fase 3 merk K101',{path:'Fase 1',customFields:{Fase:'02'}});
  for(const row of [a,b,c]){
    assert.equal(link(column(),[row]).reason,'phaseMark',row.id);
    assert.equal(link(column('ander',{phase:'1'}),[row]).row,undefined,row.id);
  }
});

test('Geregistreerd gebruikt de CWS-status ook wanneer het percentage nog nul is',()=>{
  const row={progress:0,start:'2026-12-01',end:'2026-12-04'};
  assert.equal(phaseAt({...row,status:'Gereed'},'2026-12-05',true),'built');
  assert.equal(phaseAt({...row,status:'In uitvoering'},'2026-12-04',true),'active');
  assert.equal(phaseAt({...row,status:'In uitvoering'},'2026-12-05',true),'late');
  assert.equal(phaseAt({...row,status:'Gereed'},'2026-12-02',false),'active');
});
