// Node web-ifc + the same reader as the browser worker. No separate parser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import * as WebIFC from 'web-ifc';

const script=await readFile(new URL('../../../js/4d/reader-worker.js',import.meta.url),'utf8');
const grid=await readFile(new URL('reader-grid.ifc',import.meta.url),'utf8');
const api=new WebIFC.IfcAPI();
await api.Init();
api.SetLogLevel(WebIFC.LogLevel.LOG_LEVEL_OFF);
function inspect(extra,source=grid,csv=''){
  const bytes=new TextEncoder().encode(source.replace('#86=',extra+'\n#86='));
  const self={location:{origin:'https://test.invalid'},postMessage(){},crypto};
  const worker=runInNewContext(script+'\n;({readIFC,joinCSV,warnings});',{WebIFC,URL,self,TextDecoder});
  const handle=api.OpenModel(bytes);
  try{
    const {objects}=worker.readIFC(api,handle);
    if(csv)worker.joinCSV(objects,new TextEncoder().encode(csv));
    return structuredClone({objects,warnings:[...worker.warnings]});
  }finally{api.CloseModel(handle);}
}
const quantities=`
#110=IFCQUANTITYLENGTH('Length',$,$,7500.,$);
#111=IFCQUANTITYAREA('NetSideArea',$,$,20.,$);
#112=IFCQUANTITYVOLUME('NetVolume',$,$,1.2,$);
#113=IFCQUANTITYAREA('GrossSideArea',$,$,22.,$);
#114=IFCELEMENTQUANTITY('106bUz7PqrGTcAly6OAqQw',$,'Qto_BaseQuantities',$,$,(#110,#113,#111,#112));
#115=IFCRELDEFINESBYPROPERTIES('206bUz7PqrGTcAly6OAqQw',$,$,$,(#45),#114);
#116=IFCZONE('306bUz7PqrGTcAly6OAqQw',$,'Vak West',$,$,$);
#117=IFCRELASSIGNSTOGROUP('006bUz7PqrGTcAly6OAqQw',$,$,$,(#45),$,#116);
`;
test('IFC uses project units per dimension, net quantities and spatial relations',()=>{
  const {objects:[o],warnings}=inspect(quantities);
  assert.deepEqual(warnings,[]);
  assert.deepEqual([o.length,o.area,o.volume,o.storey,o.building,o.zone],[7.5,20,1.2,'Vloer','Hal','Vak West']);
});
test('IFC explicit area and volume units supersede project units',()=>{
  const extra=quantities.replace("'NetSideArea',$,$,20.","'NetSideArea',$,#130,24000000.")
    .replace("'NetVolume',$,$,1.2","'NetVolume',$,#131,500000000.")+`
#130=IFCSIUNIT(*,.AREAUNIT.,.MILLI.,.SQUARE_METRE.);
#131=IFCSIUNIT(*,.VOLUMEUNIT.,.MILLI.,.CUBIC_METRE.);`;
  const {objects:[o]}=inspect(extra);
  assert.equal(o.area,24);
  assert.ok(Math.abs(o.volume-.5)<1e-10);
});
test('IFC property sets, unit suffixes and CSV override',()=>{
  const extra=`
#201=IFCPROPERTYSINGLEVALUE('Area',$,IFCAREAMEASURE(16.5),$);
#202=IFCPROPERTYSINGLEVALUE('Volume (m3)',$,IFCREAL(0.7),$);
#203=IFCPROPERTYSINGLEVALUE('Montagevak',$,IFCLABEL('West'),$);
#204=IFCPROPERTYSET('25BeW4BCW0x8hOaZp2Y3mH',$,'Pset_Planning',$,(#201,#202,#203));
#205=IFCRELDEFINESBYPROPERTIES('39ACT9Bz5yNlyvK3BcyEgh',$,$,$,(#45),#204);`;
  const {objects:[o]}=inspect(extra);
  assert.deepEqual([o.area,o.volume,o.zone],[16.5,.7,'West']);
  const {objects:[updated]}=inspect(extra,grid,'Merknummer;Oppervlakte (m²);Inhoud;Lengte (mm)\nK123;1,5;12 m³;1200');
  assert.deepEqual([updated.area,updated.volume,updated.length],[1.5,12,1.2]);
});
test('Assembly quantity overrides children. Missing measurements stay unknown',()=>{
  const assembly=`
#91=IFCELEMENTASSEMBLY('1MEL1sJYfJXR3oz065Np0e',$,'Samenstelling',$,$,#38,$,$,.FACTORY.,.USERDEFINED.);
#92=IFCCOLUMN('3NKpNTuSvLmgMOwxFYo4wr',$,'Kolom',$,$,#38,#44,$,.COLUMN.);
#93=IFCRELAGGREGATES('0b5Qo3yCDNKQSqE2rdsDVe',$,$,$,#91,(#45,#92));`;
  const source=grid.replace('(#45,#35)','(#91,#35)');
  const read=items=>inspect(assembly+quantities.replace('(#45),#114',items+',#114'),source).objects;
  assert.equal(read('(#45)')[0].area,null);
  assert.equal(read('(#45,#92)')[0].area,40);
  const own=read('(#45,#92,#91)');
  assert.equal(own.length,1);
  assert.deepEqual([own[0].area,own[0].volume,own[0].storey],[20,1.2,'Vloer']);
});
test('Explicit IFC task relationships deduplicate and preserve calendar dates without adding work hours',()=>{
  const extra=`
#301=IFCTASKTIME($,$,$,.WORKTIME.,'P2D','2027-02-01T00:00:00+01:00','2027-02-02T18:00:00+01:00',$,$,$,$,$,$,$,$,$,$,$,$,$);
#302=IFCTASK('0N5lo3yCDNKQSqE2rdsDVe',$,'Montage A',$,$,'T1',$,$,$,.F.,$,#301,.CONSTRUCTION.);
#303=IFCRELASSIGNSTOPROCESS('1N5lo3yCDNKQSqE2rdsDVe',$,$,$,(#45),$,#302,$);
#304=IFCRELASSIGNSTOPRODUCT('2N5lo3yCDNKQSqE2rdsDVe',$,$,$,(#302),$,#45);`;
  const {objects:[o]}=inspect(extra,grid.replace('#53,#54,#55','#53'));
  assert.equal(o.hours,null);
  assert.equal(o.activity,'Montage A');
  assert.deepEqual(o.ifcTasks,[{name:'Montage A',id:'0N5lo3yCDNKQSqE2rdsDVe',start:'2027-02-01',end:'2027-02-02'}]);
});
test('Invalid units, typed measures and conflicting values do not produce guessed quantities',()=>{
  const conflict=quantities.replace("'GrossSideArea'","'NetSideArea'")
    .replace("'NetVolume',$,$,1.2","'NetVolume',$,#3,1.2")
    .replace("IFCQUANTITYLENGTH('Length'","IFCQUANTITYAREA('Length'");
  const {objects:[o],warnings}=inspect(conflict);
  assert.deepEqual([o.length,o.area,o.volume],[null,null,null]);
  assert.equal(warnings.length,3);
});
test('Explicit time measures on labour fields use the project time unit',()=>{
  const input=grid.replace("'Uren',$,IFCLABEL('2,5')","'Arbeidsuren',$,IFCTIMEMEASURE(3600.)");
  const {objects:[o]}=inspect('',input);
  assert.equal(o.hours,1);
});
test('Conversion-based units use the IFC factor and base unit',()=>{
  const extra=quantities.replace("'Length',$,$,7500.","'Length',$,#134,10.")+`
#131=IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.);
#132=IFCDIMENSIONALEXPONENTS(1,0,0,0,0,0,0);
#133=IFCMEASUREWITHUNIT(IFCLENGTHMEASURE(0.3048),#131);
#134=IFCCONVERSIONBASEDUNIT(#132,.LENGTHUNIT.,'Foot',#133);`;
  const {objects:[o]}=inspect(extra);
  assert.equal(o.length,3.048);
});
test('Space group zone and container hierarchy are inherited by the product',()=>{
  const extra=quantities.replace('(#45),$,#116','(#211),$,#116')+`
#211=IFCSPACE('306bUz7PqrGTcAly6OAqQz',$,'Hal 1',$,$,#17,$,$,.ELEMENT.,.INTERNAL.,$);
#212=IFCRELAGGREGATES('0b5Qo3yCDNKQSqE2rdsDUx',$,$,$,#18,(#211));`;
  const source=grid.replace('(#45,#35),#18','(#45,#35),#211');
  const {objects:[o]}=inspect(extra,source);
  assert.deepEqual([o.storey,o.building,o.zone],['Vloer','Hal','Vak West']);
});
test('CWS example hall retains 74 objects and 118.5 hours after spatial enrichment',async()=>{
  const source=await readFile(new URL('../../../assets/4d/Bedrijfshal.ifc',import.meta.url),'utf8');
  const {objects}=inspect('',source);
  assert.equal(objects.length,74);
  assert.equal(objects.reduce((sum,o)=>sum+o.hours,0),118.5);
  assert.ok(objects.every(o=>o.building==='Bedrijfshal'&&o.storey==='Begane grond'));
});
