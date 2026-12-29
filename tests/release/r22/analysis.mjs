// node --test tests/release/r22/analysis.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { bounds, betweenAxes, profile, selectIds, compareModels } from '../../../js/4d/analysis.js';

const mesh=(p,t=[0,1,2])=>({positions:new Float32Array(p),indices:new Uint32Array(t)});
const part=(id,props={})=>({id,mark:'K1',phase:'02',material:'S355',name:'Kolom',
  meshes:[mesh([0,0,0,2,0,0,0,1,3])],...props});
const axis=(...points)=>({points});
const ids=(...values)=>new Set(values);

test('Wereldgrenzen omvatten alle volumes van alle objecten, ook onder peil',()=>{
  const a=part('a'),b=part('b');
  b.meshes.push(mesh([-3,5,0,-1,8,-2,4,0,0]));
  assert.deepEqual(bounds([a,b]),[-3,0,-2,4,8,3]);
  assert.deepEqual(bounds([]),[0,0,0,0,0,0]);
});

test('Gedraaide assen gebruiken het midden van de wereld-AABB, inclusief de grenzen',()=>{
  const a=axis([5,5,2],[6,6,2],[10,10,2]),b=axis([9,13,2],[3,7,2]);
  const centered=(id,x,y)=>part(id,{meshes:[mesh([x-3,y-1,0,x+3,y-1,0,x-3,y+1,12])]});
  const all=[centered('a',1,1),centered('b',3,7),centered('in',6,9),centered('out',7,6),centered('out2',5,10),part('empty',{meshes:[]})];
  assert.deepEqual(betweenAxes(all,a,b),ids('a','b','in'));
  assert.deepEqual(betweenAxes(all,b,a),ids('a','b','in'));
  const two=part('two',{meshes:[mesh([-2,-1,0,-1,-1,0,-1,1,1]),mesh([5,1,0,6,2,1,6,1,1])]});
  assert.deepEqual(betweenAxes([two],axis([1,0],[1,1]),axis([3,0],[3,1])),ids('two'));
});

test('Samenvallende, kruisende, gebogen of ongeldige assen worden geweigerd',()=>{
  const a=axis([0,0,0],[4,0,0]);
  for(const b of [null,a,axis([0,0,0],[0,0,5]),axis([0,2],[1,3],[2,2]),axis([2,0],[2,4]),axis([0,NaN],[5,4])]){
    assert.throws(()=>betweenAxes([],a,b),Error);
  }
});

test('Expliciet profiel wint, gangbare profielen worden herkend zonder merk of materiaal te raden',()=>{
  assert.equal(profile({profile:'CWS-100',name:'IPE 200'}),'CWS-100');
  assert.equal(profile({name:'Kolom HE 240 B'}),'HEB240');
  assert.equal(profile({type:'RHS 100 × 60 x 4,5'}),'RHS100x60x4.5');
  assert.equal(profile({objectType:'Ligger: IPE-330 (S355)'}),'IPE330');
  assert.equal(profile({profile:'NotDefined',name:'hoek L80*80*8'}),'L80x80x8');
  assert.equal(profile({name:'K101 staalkwaliteit S235JR',material:'S235JR'}),'');
});

test('Filters combineren selectie, tekst en exacte profiel-, materiaal- en fasewaarden',()=>{
  const all=[part('a',{name:'Kolom HEB200'}),part('b',{name:'Kolom HEB200',phase:'03'}),part('c',{name:'Kolom HEB200',material:'S235'}),part('d',{name:'Kolom HEB180'})];
  assert.deepEqual(selectIds(all,{profile:'HEB200',material:'s355',phase:['02','01'],query:'kolom k1'}),ids('a'));
  assert.deepEqual(selectIds(all,{ids:ids('b','c'),material:'S235'}),ids('c'));
  assert.deepEqual(selectIds(all,{}),ids('a','b','c','d'));
});

test('Stabiele ID gaat voor, daarna GlobalId over exporttypen heen en ten slotte uniek merk + fase',()=>{
  const old=[part('fixed'),part('ifcGuid',{mark:'K2'}),part('before',{mark:'K3'}),part('gone',{mark:'K4'})];
  const next=[part('after',{mark:'K3'}),part('revitId',{globalId:'ifcGuid',mark:'K2'}),part('fixed',{phase:'03'}),part('extra',{mark:'K5'})];
  const result=compareModels(old,next);
  assert.deepEqual(result.same,ids('after','revitId'));
  assert.deepEqual(result.changed,ids('fixed'));
  assert.deepEqual(result.removed,ids('gone'));
  assert.deepEqual(result.added,ids('extra'));
  assert.deepEqual(result.ambiguous,ids());
  assert.deepEqual(result.oldByNew,new Map([['after','before'],['revitId','ifcGuid'],['fixed','fixed']]));
});

test('Herhaalde sleutels blijven ter controle, ontbrekende merken of fasen vormen geen koppeling',()=>{
  const old=[part('a'),part('b'),part('c',{mark:'X'}),part('d',{phase:''}),part('e',{mark:''})];
  const next=[part('1'),part('2',{mark:'X'}),part('3',{mark:'X'}),part('4',{phase:''}),part('5',{mark:''})];
  const result=compareModels(old,next);
  assert.deepEqual(result.ambiguous,ids('1','2','3'));
  assert.deepEqual(result.oldByNew,new Map());
  assert.deepEqual(result.removed,ids('d','e'));
  assert.deepEqual(result.added,ids('4','5'));
  const both=compareModels([part('old',{guid:'g'})],[part('q',{globalId:'g'}),part('r',{globalId:'g'})]);
  assert.deepEqual(both.ambiguous,ids('q','r'));
  assert.deepEqual(both.removed,ids());
});

test('Verplaatsing, vorm, verbindingen, profiel, aantallen en metadata tellen mee',()=>{
  const a=part('id'),p=[0,0,0,2,0,0,0,1,3,2,1,3];
  for(const change of [{material:'S235'},{hours:0},{kg:42},{profile:'HEB200'},{grid:'A/2'},{activity:'Montage'},
    {meshes:[mesh([0,0,0,2,0,0,0.5,1,3])]},{meshes:[mesh([5,0,0,7,0,0,5,1,3])]}, {meshes:[...a.meshes,...a.meshes]}]){
    assert.deepEqual(compareModels([a],[part('id',change)]).changed,ids('id'));
  }
  const first=part('id',{meshes:[mesh(p,[0,1,2,1,2,3])]});
  const other=part('id',{meshes:[mesh(p,[0,1,3,0,2,3])]});
  assert.deepEqual(compareModels([first],[other]).changed,ids('id'));
  const split=part('id',{meshes:[mesh([2,1,3,0,1,3,2,0,0]),mesh([0,1,3,2,0,0,0,0,.000001])]});
  assert.deepEqual(compareModels([first],[split]).same,ids('id'));
  first.meshes[0].member={id:'a',profile:'HEA200'};
  for(const m of split.meshes)m.member={id:'a',profile:'HEA200'};
  assert.deepEqual(compareModels([first],[split]).same,ids('id'));
  first.meshes[0].member.profile='HEB200';
  assert.deepEqual(compareModels([first],[split]).changed,ids('id'));
});

test('IFC-samenstelling behoudt een afzonderlijk onderdeelmerk, profiel, lengte en stukgewicht',async()=>{
  const {readFile}=await import('node:fs/promises');
  const {runInNewContext}=await import('node:vm');
  const WebIFC=await import('web-ifc');
  const api=new WebIFC.IfcAPI();
  await api.Init();
  api.SetLogLevel(WebIFC.LogLevel.LOG_LEVEL_OFF);
  const self={location:{origin:'https://test.invalid'},postMessage(){}};
  const source=await readFile(new URL('../../../js/4d/reader-worker.js',import.meta.url),'utf8');
  const parse=runInNewContext(source+';readIFC',{self,WebIFC,URL});
  const base=await readFile(new URL('reader-grid.ifc',import.meta.url),'utf8');
  const data=base.replace('IFCRECTANGLEPROFILEDEF(.AREA.,$',"IFCRECTANGLEPROFILEDEF(.AREA.,'HEB220'")
    .replace('#54,#55','#54,#55,#98,#99,#100')
    .replace(/ENDSEC;\r?\nEND-ISO/,`#97=IFCELEMENTASSEMBLY('3WCLg5j2nN4P8IHa9Zs9oz',$,'Merk',$,$,#38,$,'K123',.FACTORY.,.NOTDEFINED.);
#96=IFCRELAGGREGATES('3WCLg5j2nN4P8IHa9Zs9oY',$,$,$,#97,(#45));
#98=IFCPROPERTYSINGLEVALUE('Length',$,IFCLENGTHMEASURE(4500.),$);
#99=IFCPROPERTYSINGLEVALUE('Part position number',$,IFCLABEL('A47'),$);
#100=IFCPROPERTYSINGLEVALUE('Assembly/Cast unit weight',$,IFCMASSMEASURE(200.),$);
ENDSEC;
END-ISO`);
  const model=api.OpenModel(new TextEncoder().encode(data));
  try{
    const {objects}=parse(api,model);
    assert.equal(objects.length,1);
    assert.equal(objects[0].kg,200);
    const part=objects[0].meshes[0].member;
    for(const [k,v] of Object.entries({mark:'A47',position:'A47',grid:'A/1',kind:'IfcColumn',profile:'HEB220',material:'S355',length:4.5,kg:123.4}))assert.equal(part[k],v,k);
  }finally{api.CloseModel(model);}
});

test('Offline HTML werkt zonder netwerk, bewaart PDF en onderdelen en ontsnapt modeltekst',{skip:!process.env.CHROMIUM_BIN},async t=>{
  const {readFile,writeFile,mkdtemp,rm}=await import('node:fs/promises');
  const {tmpdir}=await import('node:os');
  const {join}=await import('node:path');
  const {pathToFileURL}=await import('node:url');
  const {chromium}=await import('playwright');
  const {offline}=await import('../../../js/4d/offline.js');
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN});
  const folder=await mkdtemp(join(tmpdir(),'cws-model-'));
  t.after(async()=>{await browser.close();await rm(folder,{recursive:true,force:true});});
  t.mock.method(globalThis,'fetch',async url=>{
    assert.equal(url.href,new URL('../../../js/4d/viewer.js',import.meta.url).href);
    return new Response(await readFile(url));
  });
  const hostile='</script><img src="https://placeholder.invalid" onerror="globalThis.injected=true">';
  const pdf='%PDF-1.6\n%'+hostile+'\n%%EOF';
  const column=part('a',{name:hostile,hours:29,account:'SecretAccount'});
  column.meshes[0].member={id:'M34',mark:'M34',kg:20,material:'S355',length:1.75,hours:11};
  const blob=await offline({filename:hostile,objects:[column,part('b',{phase:'03'})],
    documents:[{file:new File([pdf],'Tekening.pdf'),ids:['a'],phase:'02'}],settings:{stage:'schedule'}});
  const html=await blob.text();
  assert.ok(!html.includes(hostile)&&!html.includes('"hours"')&&!html.includes('SecretAccount'));
  const src=join(folder,'model.html');
  await writeFile(src,html);
  const page=await browser.newPage({viewport:{width:375,height:720}});
  const failures=[];
  page.on('pageerror',err=>failures.push(err.message));
  page.on('request',req=>{if(/^https?:/.test(req.url()))failures.push('Netwerkverzoek');});
  page.setDefaultTimeout(5000);
  await page.goto(pathToFileURL(src).href);
  await page.locator('#loading').waitFor({state:'hidden'});
  assert.equal(await page.title(),hostile);
  assert.equal(await page.evaluate(()=>globalThis.injected),undefined);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=375));
  await page.locator('#phase').selectOption({value:'02'});
  assert.equal(await page.locator('#list button').count(),1);
  await page.locator('#list button').click();
  await page.locator('#detail summary').click();
  await page.locator('#detail details button').click();
  assert.match(await page.locator('#detail').textContent(),/1,75 m/);
  const download=page.waitForEvent('download');
  await page.locator('#docs a').click();
  assert.equal(await readFile(await (await download).path(),'utf8'),pdf);
  assert.deepEqual(failures,[]);
});
